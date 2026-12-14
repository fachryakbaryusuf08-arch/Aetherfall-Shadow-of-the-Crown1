import {
  Settings,
  Maximize2,
  Minimize2,
  Hammer,
  Sparkles,
  Swords,
  CloudCheck,
  CloudUpload,
  ChevronDown,
  ChevronUp,
  ScrollText,
  Crosshair,
  RotateCcw,
  Zap,
  Target,
  Coins,
  Ticket,
  Gem,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  CLASS_DEFINITIONS,
  DAILY_QUEST_DEFINITIONS,
  DASH_COOLDOWN,
  ELEMENT_META,
  computePlayerCombatStats,
  expForNextLevel,
} from '../data/gameData';
import type { EngineHudSnapshot } from '../game/AetherfallEngine';
import { normalizeDailyQuests } from '../services/playerService';
import type { ClassType, CloudSyncStatus, PlayerProfile, RoomData, RoomPlayerState } from '../types/game';
import {
  ClassEmblem,
  DashRollEmblem,
  SkillEmblem,
  SwordEmblem,
} from './FantasyIcons';
import { MinimapRadar } from './MinimapRadar';

interface LobbyHudProps {
  profile: PlayerProfile;
  hud: EngineHudSnapshot;
  cloudStatus: CloudSyncStatus;
  isFullscreen: boolean;
  currentRoom: RoomData | null;
  roomPlayers: RoomPlayerState[];
  onToggleFullscreen: () => void;
  onSelectClass: (cls: ClassType) => void;
  onOpenProfile: () => void;
  onOpenShop: () => void;
  onOpenGacha: () => void;
  onOpenDailyQuests: () => void;
  onOpenRoom: () => void;
  onOpenSettings: () => void;
  onAttack: () => void;
  onDash: () => void;
  onSkill: (k: 'Q' | 'E' | 'R') => void;
  onToggleLock: () => void;
  onResetDps: () => void;
  onJoystickMove: (x: number, y: number) => void;
}

const JOYSTICK_MAX_RADIUS = 56;

export function LobbyHud({
  profile,
  hud,
  cloudStatus,
  isFullscreen,
  currentRoom,
  roomPlayers,
  onToggleFullscreen,
  onSelectClass,
  onOpenProfile,
  onOpenShop,
  onOpenGacha,
  onOpenDailyQuests,
  onOpenRoom,
  onOpenSettings,
  onAttack,
  onDash,
  onSkill,
  onToggleLock,
  onResetDps,
  onJoystickMove,
}: LobbyHudProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyOriginClient = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onJoystickMoveRef = useRef(onJoystickMove);
  onJoystickMoveRef.current = onJoystickMove;
  const [joyActiveAnchor, setJoyActiveAnchor] = useState<{ left: number; top: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  const updateJoystick = (cx: number, cy: number) => {
    let dx = cx - joyOriginClient.current.x;
    let dy = cy - joyOriginClient.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_MAX_RADIUS) {
      dx = (dx / dist) * JOYSTICK_MAX_RADIUS;
      dy = (dy / dist) * JOYSTICK_MAX_RADIUS;
    }
    setJoyKnob({ x: dx, y: dy });
    onJoystickMoveRef.current(dx / JOYSTICK_MAX_RADIUS, dy / JOYSTICK_MAX_RADIUS);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setJoyActiveAnchor(null);
    setJoyKnob({ x: 0, y: 0 });
    onJoystickMoveRef.current(0, 0);
  };

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (joyPointerId.current !== e.pointerId) return;
      updateJoystick(e.clientX, e.clientY);
    };
    const onWinUp = (e: PointerEvent) => {
      if (joyPointerId.current !== e.pointerId) return;
      resetJoystick();
    };
    const onBlur = () => {
      if (joyPointerId.current !== null) resetJoystick();
    };
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    const zone = joyZoneRef.current;
    if (!zone) return;
    joyPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Fallback handled by window listeners
    }
    const rect = zone.getBoundingClientRect();
    joyOriginClient.current = { x: e.clientX, y: e.clientY };
    setJoyActiveAnchor({ left: e.clientX - rect.left, top: e.clientY - rect.top });
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    resetJoystick();
  };

  const stats = computePlayerCombatStats(profile);
  const cls = CLASS_DEFINITIONS[profile.active_class];
  const nextExp = expForNextLevel(profile.level);
  const expPct = Math.max(0, Math.min(100, Math.round((profile.exp / Math.max(1, nextExp)) * 100)));
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hud.mp / Math.max(1, hud.maxMp)) * 100));

  const daily = normalizeDailyQuests(profile.meta.dailyQuests);
  const hasClaimableDaily = DAILY_QUEST_DEFINITIONS.some(
    (q) => daily[q.key] >= q.target && !daily.claimed[q.key]
  );
  const activeElem = ELEMENT_META[hud.activeWeaponElement];

  const comboCircumference = 2 * Math.PI * 30;
  const comboDashOffset = comboCircumference * (1 - hud.comboStep / 3);

  const fireAction = (e: React.PointerEvent, action: () => void, playClick = true) => {
    e.stopPropagation();
    e.preventDefault();
    if (playClick) soundEngine.playSfx('click');
    action();
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3">
      {/* Floating Damage Numbers (active when hitting Lobby Training Dummies) */}
      {hud.floatingDamages.length > 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-10">
          {hud.floatingDamages.map((fd) => (
            <div
              key={fd.id}
              style={{ left: fd.screenX, top: fd.screenY }}
              className="absolute -translate-x-1/2 flex flex-col items-center pointer-events-none"
            >
              {fd.kind === 'crit' && (
                <div className="mb-0.5 flex items-center gap-1 whitespace-nowrap">
                  <span className="rounded-sm bg-amber-950/92 border border-[#C8A96E] px-1.5 py-0.5 text-[9px] font-black tracking-widest text-amber-200 uppercase shadow">
                    CRITICAL!
                  </span>
                  {fd.element && (
                    <span
                      className={`rounded-sm border px-1 py-0.5 text-[9px] font-black uppercase ${
                        ELEMENT_META[fd.element].border
                      } ${ELEMENT_META[fd.element].bg} ${ELEMENT_META[fd.element].text}`}
                    >
                      [{fd.element.toUpperCase()}]
                    </span>
                  )}
                </div>
              )}
              {fd.kind !== 'crit' && fd.isWeakness && (
                <span className="mb-0.5 rounded-sm bg-amber-950/90 border border-[#C8A96E]/80 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-amber-200 uppercase whitespace-nowrap">
                  WEAKNESS{fd.element ? ` · ${fd.element.toUpperCase()}` : ''}
                </span>
              )}
              <div
                className={`font-mono-num font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap flex items-center gap-0.5 ${
                  fd.kind === 'crit'
                    ? 'text-2xl text-amber-300 animate-float-crit drop-shadow-[0_0_10px_rgba(251,146,60,0.85)]'
                    : fd.kind === 'heal'
                    ? 'text-base text-emerald-300 animate-float-damage'
                    : fd.kind === 'burn'
                    ? 'text-sm text-orange-400 animate-float-damage'
                    : fd.kind === 'spark'
                    ? 'text-sm text-purple-300 animate-float-damage'
                    : 'text-base text-white animate-float-damage'
                }`}
              >
                {fd.kind === 'crit' && <Zap className="h-4 w-4 text-orange-400 fill-amber-300 shrink-0" />}
                <span>{fd.text}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Top Row: Octagonal Profile Card + DPS Meter (Left), Safe Zone Banner (Center), Resources + Radar (Right) */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2 shrink-0">
          <button
            type="button"
            onClick={() => { soundEngine.playSfx('click'); onOpenProfile(); }}
            className="pointer-events-auto df-glass rounded-sm px-3 py-2 flex items-center gap-2.5 text-left transition hover:border-[#f2d492] min-w-[265px]"
            aria-label={`Buka profil ${profile.display_name}`}
          >
            {/* Octagonal Gold-Framed Portrait + Level Badge */}
            <div className="relative shrink-0">
              <div className="df-octa-frame bg-gradient-to-br from-[#f2d492] via-[#C8A96E] to-[#7c5c28] p-[2px]">
                <img
                  src={profile.avatar_url}
                  alt={profile.display_name}
                  referrerPolicy="no-referrer"
                  className="df-octa-frame h-12 w-12 object-cover bg-stone-950"
                />
              </div>
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-sm border border-[#C8A96E] bg-[#0b0d14] px-1.5 py-[1px] font-mono-num text-[9px] font-extrabold text-[#f2d492] shadow">
                Lv.{profile.level}
              </span>
            </div>

            <div className="flex-1 min-w-[175px]">
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <span className="font-bold text-stone-100 truncate max-w-[140px]">
                  {profile.display_name} <span className="text-[#C8A96E]">· {profile.active_class}</span>
                </span>
                <span className="font-mono-num text-[11px] font-bold text-[#e5c98b]">
                  GS {stats.gearScore}
                </span>
              </div>

              {/* HP Bar */}
              <div className="mb-1">
                <div className="flex justify-between text-[10px] font-mono-num text-stone-200 leading-none mb-0.5">
                  <span className="text-rose-300 font-bold">HP</span>
                  <span>
                    {hud.hp.toLocaleString()} / {hud.maxHp.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-[2px] border border-rose-950/90 bg-stone-950/90">
                  <div
                    className="h-full bg-gradient-to-r from-red-700 via-rose-500 to-red-400 transition-all"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>

              {/* MP Bar */}
              <div className="mb-1">
                <div className="flex justify-between text-[10px] font-mono-num text-stone-200 leading-none mb-0.5">
                  <span className="text-sky-300 font-bold">MP</span>
                  <span>
                    {hud.mp} / {hud.maxMp}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-[2px] border border-sky-950/90 bg-stone-950/90">
                  <div
                    className="h-full bg-gradient-to-r from-blue-700 via-sky-500 to-cyan-400 transition-all"
                    style={{ width: `${mpPct}%` }}
                  />
                </div>
              </div>

              {/* EXP Thin Gold Bar */}
              <div className="flex items-center gap-1.5">
                <span className="font-mono-num text-[9px] font-bold text-[#C8A96E]">EXP</span>
                <div className="h-1 flex-1 overflow-hidden rounded-[1px] bg-stone-900">
                  <div
                    className="h-full bg-gradient-to-r from-amber-600 to-yellow-300 transition-all"
                    style={{ width: `${expPct}%` }}
                  />
                </div>
              </div>
            </div>
          </button>

          {/* Squad List in Lobby Room (if teammates joined) */}
          {roomPlayers.length > 1 && (
            <div className="space-y-1">
              {roomPlayers
                .filter((p) => p.username !== profile.username)
                .map((rp) => (
                  <div
                    key={rp.username}
                    className="df-glass rounded-sm px-2.5 py-1.5 text-[11px] w-[210px] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ClassEmblem classType={rp.active_class} className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-semibold text-stone-100 truncate">{rp.display_name}</span>
                    </div>
                    <span className="text-[10px] font-semibold text-[#C8A96E] shrink-0">
                      {rp.is_ready ? 'Siap' : rp.active_class}
                    </span>
                  </div>
                ))}
            </div>
          )}

          {/* Contextual Training Dummy DPS Meter (appears when near Dummies in courtyard) */}
          {hud.nearTrainingDummy && (
            <div className="pointer-events-auto df-glass w-[275px] rounded-sm p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-[#e5c98b]" />
                  <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[#e5c98b]">
                    DPS Meter · Latihan
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => { soundEngine.playSfx('click'); onResetDps(); }}
                  className="flex items-center gap-1 rounded-sm border border-[#C8A96E]/40 bg-stone-900/90 px-2 py-0.5 text-[10px] font-semibold text-stone-200 hover:border-[#C8A96E] hover:text-[#f2d492]"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset
                </button>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono-num">
                <div className="rounded-sm border border-[#C8A96E]/25 bg-[#080b12]/90 px-1.5 py-1.5">
                  <div className="text-[9px] font-sans uppercase text-stone-400">DPS</div>
                  <div className="text-sm font-extrabold text-[#f2d492]">
                    {hud.trainingDps.dps.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-sm border border-[#C8A96E]/25 bg-[#080b12]/90 px-1.5 py-1.5">
                  <div className="text-[9px] font-sans uppercase text-stone-400">Total DMG</div>
                  <div className="text-xs font-bold text-stone-100 mt-0.5">
                    {hud.trainingDps.totalDamage.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-sm border border-[#C8A96E]/25 bg-[#080b12]/90 px-1.5 py-1.5">
                  <div className="text-[9px] font-sans uppercase text-stone-400">Max Hit</div>
                  <div className="text-xs font-bold text-rose-300 mt-0.5">
                    {hud.trainingDps.maxHit.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between text-[10px]">
                <span className="text-stone-400">
                  Elemen Aktif:{' '}
                  <span className={`font-bold ${activeElem.text}`}>{activeElem.label}</span>
                </span>
                <span className="font-mono-num text-stone-400">
                  {hud.trainingDps.activeSeconds.toFixed(1)}s
                </span>
              </div>

              {hud.lockedTarget && (
                <div className="mt-1.5 border-t border-[#C8A96E]/25 pt-1.5 text-[10px] text-stone-300 flex items-center justify-between">
                  <span className="truncate font-semibold text-amber-200">{hud.lockedTarget.name}</span>
                  {hud.lockedTarget.weaknessElement && (
                    <span className={ELEMENT_META[hud.lockedTarget.weaknessElement].text}>
                      Lemah: {hud.lockedTarget.weaknessElement}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Center: Safe Zone Location Tag */}
        <div className="hidden lg:flex flex-col items-center">
          <div className="df-glass rounded-sm px-4 py-1 text-center">
            <div className="font-display text-[11px] font-bold tracking-widest text-[#e5c98b] uppercase">
              Bastion of Aetherfall <span className="text-stone-500">|</span>{' '}
              <span className="text-stone-200">Safe Zone</span>
            </div>
          </div>
        </div>

        {/* Top-Right: Resources, Static Cloud Sync, Settings, Fullscreen + Circular Minimap Radar */}
        <div className="pointer-events-auto flex items-start gap-2.5 shrink-0">
          <div className="flex flex-col items-end gap-1.5">
            <div className="hidden lg:flex items-center gap-2.5 df-glass rounded-sm px-3 py-1.5 text-xs font-mono-num">
              <span className="flex items-center gap-1 text-amber-300 font-bold">
                <Coins className="h-3.5 w-3.5 text-[#C8A96E]" />
                {profile.gold.toLocaleString()}
              </span>
              <span className="text-stone-600">·</span>
              <span className="flex items-center gap-1 text-purple-300 font-bold">
                <Ticket className="h-3.5 w-3.5 text-purple-400" />
                {profile.summon_tickets}
              </span>
              <span className="text-stone-600">·</span>
              <span className="flex items-center gap-1 text-cyan-300 font-bold">
                <Gem className="h-3.5 w-3.5 text-cyan-400" />
                {profile.meta.crystals}
              </span>
              <span className="text-stone-600">·</span>
              <span
                className="flex items-center gap-1 font-sans text-[11px] font-semibold text-emerald-400"
                title="Sinkronisasi otomatis ke Cloud"
              >
                {cloudStatus === 'syncing' ? (
                  <CloudUpload className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <CloudCheck className="h-3.5 w-3.5 text-emerald-400" />
                )}
                <span className="hidden xl:inline whitespace-nowrap">
                  {cloudStatus === 'syncing' ? 'Syncing' : 'Cloud Synced'}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => { soundEngine.playSfx('click'); onOpenSettings(); }}
                className="df-glass flex h-8 w-8 items-center justify-center rounded-sm text-stone-200 hover:border-[#f2d492] hover:text-[#e5c98b]"
                title="Pengaturan Sistem & Kode Redeem"
                aria-label="Pengaturan"
              >
                <Settings className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => { soundEngine.playSfx('click'); onToggleFullscreen(); }}
                className="df-glass flex h-8 w-8 items-center justify-center rounded-sm text-stone-200 hover:border-[#f2d492] hover:text-[#e5c98b]"
                title="Layar Penuh"
                aria-label="Layar Penuh"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <MinimapRadar
            arenaRadius={hud.radarData.arenaRadius}
            player={hud.radarData.player}
            allies={hud.radarData.allies}
            enemies={hud.radarData.enemies}
            size={86}
          />
        </div>
      </div>

      {/* Left Floating Movement Zone in Lobby (for walking to Training Dummies on touch/mobile) */}
      <div
        ref={joyZoneRef}
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        className="pointer-events-auto fixed left-0 top-28 bottom-20 w-[34vw] touch-none select-none z-10"
      >
        <div
          style={
            joyActiveAnchor
              ? { left: joyActiveAnchor.left, top: joyActiveAnchor.top, transform: 'translate(-50%, -50%)' }
              : { left: 64, bottom: 20 }
          }
          className={`pointer-events-none absolute flex h-28 w-28 items-center justify-center rounded-full border-2 transition-opacity duration-150 ${
            joyActiveAnchor
              ? 'border-[#f4e4bc]/85 bg-[#0b0e17]/70 opacity-100 shadow-[0_0_24px_rgba(200,169,110,0.3)]'
              : 'border-[#C8A96E]/30 bg-[#0b0e17]/20 opacity-25'
          }`}
        >
          <div
            style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            className="h-10 w-10 rounded-full border border-[#fef3c7]/90 bg-gradient-to-br from-[#e5c98b]/75 to-[#8a6a32]/85 shadow-lg"
          />
        </div>
      </div>

      {/* Bottom Row: Dark-Fantasy Lobby Dock + Contextual Training Combat Buttons */}
      <div className="relative flex items-end justify-between gap-4 z-20">
        <div
          className={`flex flex-col ${
            hud.nearTrainingDummy ? 'items-start' : 'mx-auto items-center'
          }`}
        >
          <button
            type="button"
            onClick={() => { soundEngine.playSfx('click'); setDockCollapsed(!dockCollapsed); }}
            className="pointer-events-auto df-glass mb-1 flex items-center gap-1 rounded-t-sm border-b-0 px-3 py-1 text-[11px] font-medium text-stone-300 hover:text-[#f2d492]"
          >
            {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {dockCollapsed ? 'Tampilkan Menu Lobi' : 'Sembunyikan Menu'}
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto df-glass flex flex-wrap items-center justify-center gap-2 rounded-sm px-3 py-2 max-w-[94vw]">
              {/* 4 Class Selector */}
              <div className="flex items-center gap-1 rounded-sm border border-[#C8A96E]/25 bg-[#090b10]/90 p-1">
                {(Object.keys(CLASS_DEFINITIONS) as ClassType[]).map((c) => {
                  const active = profile.active_class === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onSelectClass(c)}
                      className={`flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-b from-[#e5c98b] to-[#b5873a] text-stone-950 font-bold shadow'
                          : 'text-stone-300 hover:text-[#f2d492]'
                      }`}
                    >
                      <ClassEmblem classType={c} className="h-3.5 w-3.5" />
                      <span>{c}</span>
                    </button>
                  );
                })}
              </div>

              <div className="h-6 w-px bg-[#C8A96E]/25 hidden md:block" />

              {/* Interactive Stations */}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => { soundEngine.playSfx('click'); onOpenShop(); }}
                  className="flex items-center gap-1.5 rounded-sm border border-[#C8A96E]/40 bg-[#141822]/90 px-3 py-2 text-xs font-semibold text-stone-100 hover:border-[#f2d492] hover:text-[#f2d492] whitespace-nowrap"
                >
                  <Hammer className="h-4 w-4 text-[#C8A96E]" />
                  Blacksmith &amp; Tas
                </button>

                <button
                  type="button"
                  onClick={() => { soundEngine.playSfx('click'); onOpenGacha(); }}
                  className="flex items-center gap-1.5 rounded-sm border border-purple-400/50 bg-purple-950/65 px-3 py-2 text-xs font-semibold text-purple-100 hover:border-purple-300 hover:bg-purple-900/75 whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4 text-purple-300" />
                  Altar Gacha
                </button>

                <button
                  type="button"
                  onClick={() => { soundEngine.playSfx('click'); onOpenDailyQuests(); }}
                  className="relative flex items-center gap-1.5 rounded-sm border border-[#C8A96E]/45 bg-[#17140d]/95 px-3 py-2 text-xs font-semibold text-amber-100 hover:border-[#f2d492] whitespace-nowrap"
                >
                  <ScrollText className="h-4 w-4 text-[#e5c98b]" />
                  Misi Harian
                  {hasClaimableDaily && (
                    <span
                      aria-label="Hadiah Misi Harian siap diklaim"
                      className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-sm border border-rose-300/70 bg-rose-600 px-1 font-mono-num text-[9px] font-black text-white"
                    >
                      !
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => { soundEngine.playSfx('click'); onOpenRoom(); }}
                  className="flex items-center gap-1.5 rounded-sm border border-[#f2d492]/75 bg-gradient-to-b from-[#e5c98b] via-[#c89d4c] to-[#8a6121] px-3.5 py-2 text-xs font-extrabold text-stone-950 shadow-[0_0_18px_rgba(200,169,110,0.35)] hover:brightness-110 whitespace-nowrap"
                >
                  <Swords className="h-4 w-4" />
                  {currentRoom
                    ? `Room ${currentRoom.room_code} (${roomPlayers.length}/${currentRoom.max_players})`
                    : 'Berangkat / Room Mabar'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Contextual Practice Combat Controls (only visible near Training Dummies) */}
        {hud.nearTrainingDummy && (
          <div className="pointer-events-auto flex items-end gap-2 touch-none shrink-0">
            <button
              type="button"
              onPointerDown={(e) => fireAction(e, onToggleLock)}
              className={`flex h-10 w-10 items-center justify-center rounded-full border text-xs font-bold transition ${
                hud.lockedTarget
                  ? 'border-rose-400 bg-rose-700/90 text-white shadow-[0_0_14px_rgba(239,68,68,0.5)]'
                  : 'df-glass text-stone-200 hover:border-[#e5c98b]'
              }`}
              title="Lock-On Target (Tab)"
              aria-label="Lock-On Target"
            >
              <Crosshair className="h-4 w-4" />
            </button>

            <div className="flex items-end gap-1.5 pb-1">
              {cls.skills.map((sk) => {
                const cd = hud.skillCooldowns[sk.key];
                const pct = Math.max(0, Math.min(1, cd / Math.max(0.1, sk.cooldown)));
                const disabled = cd > 0 || hud.mp < sk.mpCost;
                return (
                  <div key={sk.key} className="flex flex-col items-center gap-0.5">
                    <button
                      type="button"
                      disabled={disabled}
                      onPointerDown={(e) => {
                        if (disabled) return;
                        fireAction(e, () => onSkill(sk.key), false);
                      }}
                      className="df-glass relative flex h-12 w-12 flex-col items-center justify-center overflow-hidden rounded-full text-stone-100 hover:border-[#f2d492] disabled:opacity-60 transition"
                      title={`${sk.name} (${sk.element})`}
                    >
                      <SkillEmblem slot={sk.key} element={sk.element} className="h-4 w-4" />
                      <span className="font-mono-num text-[9px] font-bold text-[#e5c98b]">{sk.key}</span>
                      {cd > 0 && (
                        <span
                          style={{
                            background: `conic-gradient(from 0deg, rgba(6, 9, 16, 0.88) ${pct * 360}deg, rgba(6, 9, 16, 0.16) ${pct * 360}deg)`,
                          }}
                          className="absolute inset-0 flex items-center justify-center rounded-full font-mono-num text-[10px] font-extrabold text-amber-200"
                        >
                          {cd.toFixed(1)}s
                        </span>
                      )}
                    </button>
                    <span className="max-w-[54px] truncate rounded-sm bg-[#090b12]/80 px-1 text-[9px] font-semibold text-stone-200">
                      {sk.name}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col items-center gap-1.5">
              {(() => {
                const dashCd = hud.skillCooldowns.dash;
                const dashPct = Math.max(0, Math.min(1, dashCd / DASH_COOLDOWN));
                return (
                  <button
                    type="button"
                    disabled={dashCd > 0}
                    onPointerDown={(e) => {
                      if (dashCd > 0) return;
                      fireAction(e, onDash, false);
                    }}
                    className="df-glass relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-sky-400/65 bg-sky-950/75 text-sky-100 hover:border-sky-300 disabled:opacity-60"
                    title="Dash (Space)"
                    aria-label="Dash"
                  >
                    <DashRollEmblem className="h-5 w-5" />
                    {dashCd > 0 && (
                      <span
                        style={{
                          background: `conic-gradient(from 0deg, rgba(6, 9, 16, 0.88) ${dashPct * 360}deg, rgba(6, 9, 16, 0.16) ${dashPct * 360}deg)`,
                        }}
                        className="absolute inset-0 flex items-center justify-center rounded-full font-mono-num text-[10px] font-extrabold text-sky-200"
                      >
                        {dashCd.toFixed(1)}s
                      </span>
                    )}
                  </button>
                );
              })()}

              <div className="relative flex items-center justify-center">
                <svg
                  width="68"
                  height="68"
                  viewBox="0 0 68 68"
                  className="pointer-events-none absolute -inset-1 -rotate-90"
                  aria-hidden="true"
                >
                  <circle cx="34" cy="34" r="30" fill="none" stroke="rgba(200, 169, 110, 0.25)" strokeWidth="2.5" />
                  <circle
                    cx="34"
                    cy="34"
                    r="30"
                    fill="none"
                    stroke={activeElem.cssHex}
                    strokeWidth="3"
                    strokeDasharray={comboCircumference}
                    strokeDashoffset={comboDashOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <button
                  type="button"
                  onPointerDown={(e) => fireAction(e, onAttack, false)}
                  style={{ borderColor: activeElem.cssHex }}
                  className="relative flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full border-2 bg-gradient-to-b from-[#e5c98b] via-[#c89d4c] to-[#8a6121] text-stone-950 shadow-xl active:scale-95"
                >
                  <SwordEmblem className="h-5 w-5" />
                  <span className="font-display text-[9px] font-extrabold leading-none">SERANG</span>
                  <span className="font-mono-num text-[8px] font-black text-stone-950/90 mt-0.5">
                    {hud.comboStep}/3
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
