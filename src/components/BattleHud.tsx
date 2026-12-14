import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Settings,
  Crosshair,
  Shield,
  Sparkles,
  LogOut,
  Heart,
  CloudCheck,
  CloudUpload,
  Zap,
} from 'lucide-react';
import {
  CLASS_DEFINITIONS,
  DASH_COOLDOWN,
  ELEMENT_META,
  MAP_DEFINITIONS,
  computePlayerCombatStats,
} from '../data/gameData';
import { soundEngine } from '../audio/soundEngine';
import type { EngineHudSnapshot } from '../game/AetherfallEngine';
import type { CloudSyncStatus, Difficulty, PlayerProfile, RoomPlayerState } from '../types/game';

interface BattleHudProps {
  profile: PlayerProfile;
  mapId: number;
  difficulty: Difficulty;
  hud: EngineHudSnapshot;
  roomPlayers: RoomPlayerState[];
  cloudStatus: CloudSyncStatus;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenSettings: () => void;
  onExitToLobby: () => void;
  onJoystickMove: (x: number, y: number) => void;
  onAttack: () => void;
  onDash: () => void;
  onSkill: (k: 'Q' | 'E' | 'R') => void;
  onPotion: () => void;
  onToggleLock: () => void;
  onRevive: () => void;
  onLockPointer: () => void;
}

const JOYSTICK_MAX_RADIUS = 60;

export function BattleHud({
  profile,
  mapId,
  difficulty,
  hud,
  roomPlayers,
  cloudStatus,
  isFullscreen,
  onToggleFullscreen,
  onOpenSettings,
  onExitToLobby,
  onJoystickMove,
  onAttack,
  onDash,
  onSkill,
  onPotion,
  onToggleLock,
  onRevive,
  onLockPointer,
}: BattleHudProps) {
  const cls = CLASS_DEFINITIONS[profile.active_class];
  const stats = computePlayerCombatStats(profile);
  const mapDef = MAP_DEFINITIONS.find((m) => m.id === mapId) || MAP_DEFINITIONS[0];

  // Multi-touch Left-45% Analog Virtual Joystick State (strictly isolated by pointerId)
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyOriginClient = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onJoystickMoveRef = useRef(onJoystickMove);
  onJoystickMoveRef.current = onJoystickMove;
  const [joyActiveAnchor, setJoyActiveAnchor] = useState<{ left: number; top: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  // Track cooldown completion to fire ready-pulse glow & scale bounce
  const prevCooldownsRef = useRef<{ Q: number; E: number; R: number; dash: number }>({
    Q: 0,
    E: 0,
    R: 0,
    dash: 0,
  });
  const [readyFlash, setReadyFlash] = useState<{ Q: boolean; E: boolean; R: boolean; dash: boolean }>({
    Q: false,
    E: false,
    R: false,
    dash: false,
  });

  useEffect(() => {
    const keys = ['Q', 'E', 'R', 'dash'] as const;
    const newlyReady: ('Q' | 'E' | 'R' | 'dash')[] = [];
    for (const k of keys) {
      if (prevCooldownsRef.current[k] > 0 && hud.skillCooldowns[k] <= 0) {
        newlyReady.push(k);
      }
      prevCooldownsRef.current[k] = hud.skillCooldowns[k];
    }
    if (newlyReady.length === 0) return;

    setReadyFlash((prev) => {
      const next = { ...prev };
      for (const k of newlyReady) next[k] = true;
      return next;
    });

    const t = window.setTimeout(() => {
      setReadyFlash((prev) => {
        const next = { ...prev };
        for (const k of newlyReady) next[k] = false;
        return next;
      });
    }, 660);
    return () => window.clearTimeout(t);
  }, [hud.skillCooldowns]);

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
      if (joyPointerId.current !== null) {
        resetJoystick();
      }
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
      // Synthetic or inactive pointerId may reject setPointerCapture; window listeners handle fallback.
    }

    // Dynamic Floating Joystick spawns outer ring directly at exact finger coordinates (startX, startY)
    const rect = zone.getBoundingClientRect();
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;

    joyOriginClient.current = { x: e.clientX, y: e.clientY };
    setJoyActiveAnchor({ left: startX, top: startY });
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
      // Ignore if capture was never active or already released.
    }
    resetJoystick();
  };

  const fireAction = (e: React.PointerEvent, action: () => void, playClick = true) => {
    e.stopPropagation();
    e.preventDefault();
    if (playClick) soundEngine.playSfx('click');
    action();
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hud.mp / Math.max(1, hud.maxMp)) * 100));
  const isLowHp = !hud.isDowned && hud.hp > 0 && hpPct < 30;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5">
      {/* Low-HP Pulsing Crimson Screen Vignette (<30% Max HP) */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(circle at center, transparent 46%, rgba(185, 28, 28, 0.48) 80%, rgba(127, 29, 29, 0.86) 100%)',
        }}
        className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ${
          isLowHp ? 'opacity-100 animate-low-hp-vignette' : 'opacity-0'
        }`}
      />

      {/* Floating Damage Numbers */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-10">
        {hud.floatingDamages.map((fd) => (
          <div
            key={fd.id}
            style={{ left: fd.screenX, top: fd.screenY }}
            className="absolute -translate-x-1/2 flex flex-col items-center pointer-events-none"
          >
            {fd.isWeakness && (
              <span className="mb-0.5 rounded bg-amber-950/90 border border-amber-400/70 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-amber-200 uppercase drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] whitespace-nowrap">
                WEAKNESS!
              </span>
            )}
            <div
              className={`font-mono-num font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap flex items-center gap-0.5 ${
                fd.kind === 'crit'
                  ? 'text-2xl text-amber-300 animate-float-crit drop-shadow-[0_0_10px_rgba(251,146,60,0.85)]'
                  : fd.kind === 'heal'
                  ? 'text-base text-emerald-300 animate-float-damage drop-shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                  : fd.kind === 'playerHit'
                  ? 'text-base text-rose-400 animate-float-damage'
                  : fd.kind === 'burn'
                  ? 'text-sm text-orange-400 animate-float-damage drop-shadow-[0_0_6px_rgba(249,115,22,0.8)]'
                  : fd.kind === 'spark'
                  ? 'text-sm text-purple-300 animate-float-damage drop-shadow-[0_0_6px_rgba(168,85,247,0.85)]'
                  : fd.kind === 'gold'
                  ? 'text-sm text-yellow-300 animate-float-damage'
                  : 'text-base text-white animate-float-damage'
              }`}
            >
              {fd.kind === 'crit' && <Zap className="h-4 w-4 text-orange-400 fill-amber-300 shrink-0" />}
              <span>{fd.text}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Top Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Player Bars + Squad */}
        <div className="space-y-2">
          <div className="rounded-xl border border-stone-700/80 bg-[#0b0e17]/90 px-3.5 py-2.5 min-w-[250px]">
            <div className="flex items-center justify-between gap-2 text-xs mb-1">
              <span className="font-bold text-stone-100">
                {profile.display_name} · <span className="text-amber-300">{profile.active_class}</span>
              </span>
              <span className="font-mono-num text-stone-300">
                Lv.{profile.level} · <span className="text-amber-200">GS {stats.gearScore}</span>
              </span>
            </div>

            <div className="space-y-1.5">
              <div>
                <div className="flex justify-between text-[10px] font-mono-num text-stone-300 mb-0.5">
                  <span>HP</span>
                  <span>{hud.hp} / {hud.maxHp}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-800">
                  <div className="h-full bg-rose-500 transition-all" style={{ width: `${hpPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10px] font-mono-num text-stone-300 mb-0.5">
                  <span>MP</span>
                  <span>{hud.mp} / {hud.maxMp}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-stone-800">
                  <div className="h-full bg-sky-500 transition-all" style={{ width: `${mpPct}%` }} />
                </div>
              </div>
            </div>

            {(hud.shieldRemaining > 0 || hud.buffRemaining > 0) && (
              <div className="mt-1.5 flex gap-2 text-[10px] font-semibold">
                {hud.shieldRemaining > 0 && (
                  <span className="text-sky-300">Tameng Aegis ({hud.shieldRemaining.toFixed(0)}s)</span>
                )}
                {hud.buffRemaining > 0 && (
                  <span className="text-amber-300">Buff Serangan +35% ({hud.buffRemaining.toFixed(0)}s)</span>
                )}
              </div>
            )}
          </div>

          {roomPlayers.length > 1 && (
            <div className="space-y-1">
              {roomPlayers
                .filter((p) => p.username !== profile.username)
                .map((rp) => {
                  const pct = Math.max(0, Math.min(100, (rp.current_hp / Math.max(1, rp.max_hp)) * 100));
                  return (
                    <div
                      key={rp.username}
                      className="rounded-lg border border-stone-800 bg-[#0b0e17]/88 px-2.5 py-1.5 text-[11px] w-[195px]"
                    >
                      <div className="flex justify-between">
                        <span className="font-semibold text-stone-200 truncate">{rp.display_name}</span>
                        <span className={rp.is_downed ? 'text-rose-400 font-bold' : 'text-stone-400'}>
                          {rp.is_downed ? 'DOWN' : rp.active_class}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-800">
                        <div
                          className={`h-full ${rp.is_downed ? 'bg-rose-600' : 'bg-emerald-500'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Top-Center: Map Wave & Boss / Locked Target Bar */}
        <div className="flex flex-col items-center gap-2">
          <div className="rounded-xl border border-stone-700/80 bg-[#0b0e17]/90 px-4 py-1.5 text-center">
            <div className="font-display text-xs font-bold text-amber-300">
              {mapDef.name} · {difficulty}
            </div>
            <div className="text-[11px] text-stone-300 font-mono-num">
              {hud.waveText} · Musuh Tersisa: {hud.monstersAlive}
            </div>
          </div>

          {hud.bossInfo && (
            <div
              className={`w-[360px] max-w-[44vw] rounded-xl border px-3.5 py-2 transition ${
                hud.bossInfo.enraged
                  ? 'border-red-500 bg-[#23090f]/95 shadow-[0_0_24px_rgba(239,68,68,0.45)]'
                  : 'border-rose-500/50 bg-[#120b12]/92'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-display font-bold text-rose-300 truncate">{hud.bossInfo.name}</span>
                  {hud.bossInfo.enraged && (
                    <span className="rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-white uppercase animate-pulse whitespace-nowrap">
                      ENRAGED
                    </span>
                  )}
                  {hud.bossInfo.weaknessElement && (
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap ${
                        ELEMENT_META[hud.bossInfo.weaknessElement].border
                      } ${ELEMENT_META[hud.bossInfo.weaknessElement].bg} ${
                        ELEMENT_META[hud.bossInfo.weaknessElement].text
                      }`}
                    >
                      Lemah: {hud.bossInfo.weaknessElement}
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-[11px] text-stone-300 shrink-0">
                  {hud.bossInfo.hp.toLocaleString()} / {hud.bossInfo.maxHp.toLocaleString()}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-900">
                <div
                  className={`h-full transition-all ${
                    hud.bossInfo.enraged
                      ? 'bg-gradient-to-r from-red-600 via-rose-500 to-amber-400'
                      : 'bg-gradient-to-r from-rose-700 to-amber-500'
                  }`}
                  style={{ width: `${(hud.bossInfo.hp / Math.max(1, hud.bossInfo.maxHp)) * 100}%` }}
                />
              </div>
            </div>
          )}

          {!hud.bossInfo && hud.lockedTarget && (
            <div className="w-[260px] rounded-lg border border-amber-500/40 bg-[#0b0e17]/90 px-3 py-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-amber-200 truncate">{hud.lockedTarget.name}</span>
                  {hud.lockedTarget.burnActive && (
                    <span className="rounded bg-orange-950/90 border border-orange-500/50 px-1 text-[9px] font-bold text-orange-300">
                      Burn
                    </span>
                  )}
                  {hud.lockedTarget.chillActive && (
                    <span className="rounded bg-sky-950/90 border border-sky-500/50 px-1 text-[9px] font-bold text-sky-300">
                      Chill
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-stone-300 shrink-0">
                  {hud.lockedTarget.hp}/{hud.lockedTarget.maxHp}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-stone-800">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${(hud.lockedTarget.hp / Math.max(1, hud.lockedTarget.maxHp)) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Gold, Tickets, Crystals, Cloud Sync, Lock Camera, Settings, Fullscreen, Exit */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hidden md:flex items-center gap-2.5 rounded-xl border border-stone-700 bg-[#0b0e17]/90 px-3 py-2 text-xs font-mono-num">
            <span className="text-amber-300 font-bold">{profile.gold.toLocaleString()} G</span>
            <span className="text-stone-600">·</span>
            <span className="text-purple-300 font-bold">{profile.summon_tickets} Tiket</span>
            <span className="text-stone-600">·</span>
            <span className="text-cyan-300 font-bold">{profile.meta.crystals} Kristal</span>
            <span className="text-stone-600">·</span>
            <span className="flex items-center gap-1 font-sans text-stone-300">
              {cloudStatus === 'syncing' ? (
                <CloudUpload className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <CloudCheck className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span className="hidden lg:inline">{cloudStatus === 'syncing' ? 'Syncing' : 'Cloud Synced'}</span>
            </span>
          </div>

          <button
            type="button"
            onPointerDown={(e) => fireAction(e, onLockPointer)}
            className="hidden md:flex items-center gap-1 rounded-xl border border-stone-700 bg-[#0b0e17]/90 px-2.5 py-2 text-[11px] font-semibold text-stone-200 hover:border-amber-400/60"
            title="Kunci Kursor untuk Kamera Bebas (ESC untuk melepas)"
          >
            Lock Kamera
          </button>

          <button
            type="button"
            onPointerDown={(e) => fireAction(e, onOpenSettings)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-700 bg-[#0b0e17]/90 text-stone-200 hover:text-amber-300"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            onPointerDown={(e) => fireAction(e, onToggleFullscreen)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-700 bg-[#0b0e17]/90 text-stone-200 hover:text-amber-300"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onPointerDown={(e) => fireAction(e, onExitToLobby)}
            className="flex h-9 items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/70 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-900/80"
          >
            <LogOut className="h-3.5 w-3.5" />
            Lobi
          </button>
        </div>
      </div>

      {/* Center Notices: Downed / Revive Prompt */}
      {hud.isDowned && (
        <div className="pointer-events-none self-center rounded-xl border border-rose-500/60 bg-rose-950/90 px-6 py-3 text-center">
          <div className="font-display text-base font-bold text-rose-200">Karakter Tumbang!</div>
          <div className="text-xs text-rose-300 mt-0.5">
            {roomPlayers.length > 1
              ? `Menunggu rekan squad melakukan Revive (${hud.downedTimer.toFixed(0)}d)`
              : `Pertempuran berakhir dalam ${hud.downedTimer.toFixed(1)}d`}
          </div>
        </div>
      )}

      {!hud.isDowned && hud.nearbyDownedUser && (
        <div className="pointer-events-auto self-center z-30">
          <button
            type="button"
            onPointerDown={(e) => fireAction(e, onRevive)}
            className="flex items-center gap-2 rounded-xl border border-emerald-400 bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-emerald-500"
          >
            <Heart className="h-4 w-4" />
            Revive {hud.nearbyDownedUser} (F)
          </button>
        </div>
      )}

      {/* Left 45% Full-Height Dynamic Floating Joystick Zone */}
      <div
        ref={joyZoneRef}
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        className="pointer-events-auto fixed left-0 top-24 bottom-0 w-[45vw] touch-none select-none z-10"
      >
        {/* Dynamic Floating Outer Ring (appears at exact touch startX, startY; fades smoothly when released) */}
        <div
          style={
            joyActiveAnchor
              ? { left: joyActiveAnchor.left, top: joyActiveAnchor.top, transform: 'translate(-50%, -50%)' }
              : { left: 76, bottom: 26 }
          }
          className={`pointer-events-none absolute flex h-32 w-32 items-center justify-center rounded-full border transition-opacity duration-150 ${
            joyActiveAnchor
              ? 'border-amber-400/85 bg-[#0b0e17]/75 opacity-100 shadow-[0_0_24px_rgba(245,158,11,0.22)]'
              : 'border-stone-500/35 bg-[#0b0e17]/20 opacity-25'
          }`}
        >
          <div
            style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            className="h-12 w-12 rounded-full border border-amber-300/90 bg-amber-500/55 shadow-lg"
          />
        </div>
      </div>

      {/* Bottom Controls: Desktop Hint + Right Curved Action Arc (Right 55% remains camera-draggable around buttons) */}
      <div className="flex items-end justify-end gap-4 z-20">
        {/* Center subtle desktop keybind hint */}
        <div className="hidden lg:block mr-auto ml-44 rounded-lg border border-stone-800 bg-[#0b0e17]/80 px-3 py-1 text-[11px] text-stone-400">
          WASD / Analog Kiri Gerak · Geser Kanan Putar Kamera · Space Dash · Q/E/R Skill · J/Klik Serang · Tab Lock · 1 Potion
        </div>

        {/* Right Curved Action Arc */}
        <div className="pointer-events-auto relative flex items-end gap-2.5 touch-none">
          {/* Potion & Lock-On */}
          <div className="flex flex-col gap-2 pb-1">
            <button
              type="button"
              onPointerDown={(e) => fireAction(e, onToggleLock)}
              className={`flex h-11 w-11 items-center justify-center rounded-full border text-xs font-bold transition ${
                hud.lockedTarget
                  ? 'border-rose-400 bg-rose-600 text-white shadow-[0_0_16px_rgba(239,68,68,0.55)]'
                  : 'border-stone-600 bg-[#0d121d]/90 text-stone-200'
              }`}
              title="Lock-On Target (Tab)"
            >
              <Crosshair className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => fireAction(e, onPotion, false)}
              className="relative flex h-11 w-11 flex-col items-center justify-center rounded-full border border-rose-500/60 bg-rose-950/85 text-rose-200 hover:bg-rose-900"
              title="Health Potion (Tombol 1)"
            >
              <Heart className="h-4 w-4" />
              <span className="font-mono-num text-[10px] leading-none">{profile.meta.healthPotions}</span>
            </button>
          </div>

          {/* 3 Skills Q / E / R in curved layout with smooth radial sweep + ready pulse */}
          <div className="flex items-end gap-2 pb-3">
            {cls.skills.map((sk) => {
              const cd = hud.skillCooldowns[sk.key];
              const pct = Math.max(0, Math.min(1, cd / Math.max(0.1, sk.cooldown)));
              const disabled = cd > 0 || hud.mp < sk.mpCost;
              const isFlashingReady = readyFlash[sk.key];
              return (
                <button
                  key={sk.key}
                  type="button"
                  disabled={disabled}
                  onPointerDown={(e) => {
                    if (disabled) return;
                    fireAction(e, () => onSkill(sk.key), false);
                  }}
                  className={`relative flex h-13 w-13 flex-col items-center justify-center overflow-hidden rounded-full border border-amber-400/65 bg-[#121726]/92 text-stone-100 hover:border-amber-300 disabled:opacity-65 transition ${
                    isFlashingReady ? 'animate-skill-ready border-amber-300' : ''
                  }`}
                  title={`${sk.name} (${sk.mpCost} MP)`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span className="font-mono-num text-[11px] font-bold">{sk.key}</span>
                  {cd > 0 && (
                    <span
                      style={{
                        background: `conic-gradient(from 0deg, rgba(6, 9, 16, 0.88) ${pct * 360}deg, rgba(6, 9, 16, 0.16) ${pct * 360}deg)`,
                      }}
                      className="absolute inset-0 flex items-center justify-center rounded-full font-mono-num text-[11px] font-extrabold text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                    >
                      {cd.toFixed(1)}s
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Dash & Primary Attack */}
          <div className="flex flex-col items-center gap-2">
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
                  className={`relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-sky-400/65 bg-sky-950/85 text-xs font-bold text-sky-200 hover:bg-sky-900 disabled:opacity-65 transition ${
                    readyFlash.dash ? 'animate-skill-ready border-sky-300' : ''
                  }`}
                  title="Dash / Dodge Roll (Space)"
                >
                  <Shield className="h-4 w-4" />
                  {dashCd > 0 && (
                    <span
                      style={{
                        background: `conic-gradient(from 0deg, rgba(6, 9, 16, 0.88) ${dashPct * 360}deg, rgba(6, 9, 16, 0.16) ${dashPct * 360}deg)`,
                      }}
                      className="absolute inset-0 flex items-center justify-center rounded-full font-mono-num text-[11px] font-extrabold text-sky-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                    >
                      {dashCd.toFixed(1)}s
                    </span>
                  )}
                </button>
              );
            })()}
            <button
              type="button"
              onPointerDown={(e) => fireAction(e, onAttack, false)}
              style={{ borderColor: ELEMENT_META[hud.activeWeaponElement].cssHex }}
              className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 bg-amber-500 text-xs font-extrabold text-stone-950 shadow-xl active:scale-95"
            >
              <span>SERANG</span>
              <span className="font-mono-num text-[9px] font-bold text-stone-900/80">
                Hit {hud.comboStep}/3
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
