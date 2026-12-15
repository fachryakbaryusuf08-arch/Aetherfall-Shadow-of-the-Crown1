import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Settings,
  Crosshair,
  LogOut,
  Heart,
  CloudCheck,
  CloudUpload,
  Zap,
  Flame,
  Snowflake,
  Coins,
  Ticket,
  Gem,
} from 'lucide-react';
import {
  CLASS_DEFINITIONS,
  DASH_COOLDOWN,
  ELEMENT_META,
  MAP_DEFINITIONS,
  ULTIMATE_SKILLS,
  computePlayerCombatStats,
  expForNextLevel,
} from '../data/gameData';
import { soundEngine } from '../audio/soundEngine';
import {
  JOYSTICK_MIN_TOP_Y,
  clampJoystickOrigin,
  isValidJoystickStart,
} from '../game/combatMath';
import type { EngineHudSnapshot } from '../game/AetherfallEngine';
import type {
  CloudSyncStatus,
  Difficulty,
  GameSettings,
  PlayerProfile,
  QuickChatMessage,
  RoomPlayerState,
} from '../types/game';
import {
  ClassEmblem,
  DashRollEmblem,
  PotionVialEmblem,
  SkillEmblem,
  SwordEmblem,
  UltimateEmblem,
} from './FantasyIcons';
import { MinimapRadar } from './MinimapRadar';
import { QuickChatWidget } from './QuickChatWidget';

interface BattleHudProps {
  profile: PlayerProfile;
  settings: GameSettings;
  mapId: number;
  difficulty: Difficulty;
  hud: EngineHudSnapshot;
  roomPlayers: RoomPlayerState[];
  cloudStatus: CloudSyncStatus;
  isFullscreen: boolean;
  quickChatMessages: QuickChatMessage[];
  onSendQuickChat: (text: string) => void;
  onToggleFullscreen: () => void;
  onOpenSettings: () => void;
  onExitToLobby: () => void;
  onJoystickMove: (x: number, y: number) => void;
  onAttack: () => void;
  onDash: () => void;
  onSkill: (k: 'Q' | 'E' | 'R') => void;
  onUltimate: () => void;
  onPotion: () => void;
  onToggleLock: () => void;
  onRevive: () => void;
}

const JOYSTICK_MAX_RADIUS = 60;

export function BattleHud({
  profile,
  settings,
  mapId,
  difficulty,
  hud,
  roomPlayers,
  cloudStatus,
  isFullscreen,
  quickChatMessages,
  onSendQuickChat,
  onToggleFullscreen,
  onOpenSettings,
  onExitToLobby,
  onJoystickMove,
  onAttack,
  onDash,
  onSkill,
  onUltimate,
  onPotion,
  onToggleLock,
  onRevive,
}: BattleHudProps) {
  const cls = CLASS_DEFINITIONS[profile.active_class];
  const ultDef = ULTIMATE_SKILLS[profile.active_class];
  const stats = computePlayerCombatStats(profile);
  const mapDef = MAP_DEFINITIONS.find((m) => m.id === mapId) || MAP_DEFINITIONS[0];

  const btnScale = Math.max(0.8, Math.min(1.5, settings.buttonScale ?? 1.2));
  const btnOpacity = Math.max(0.4, Math.min(1.0, settings.buttonOpacity ?? 0.95));
  const edgePad = Math.max(8, Math.min(40, settings.edgePadding ?? 16));

  const attackSize = Math.round(74 * btnScale);
  const skillSize = Math.round(48 * btnScale);
  const ultSize = Math.round(52 * btnScale);
  const dashSize = Math.round(48 * btnScale);
  const utilitySize = Math.round(42 * btnScale);
  const joySize = Math.round(108 * btnScale);
  const joyKnobSize = Math.round(42 * btnScale);
  const comboSvgSize = attackSize + 10;
  const comboRadius = attackSize / 2 + 1;

  const ultSvgSize = ultSize + 8;
  const ultRadius = ultSize / 2 + 1;
  const ultCircumference = 2 * Math.PI * ultRadius;
  const ultPct = Math.max(0, Math.min(100, Math.round(hud.ultimateCharge ?? 0)));
  const ultDashOffset = ultCircumference * (1 - ultPct / 100);
  const ultReady = ultPct >= 100;

  // Multi-touch Left-45% Analog Virtual Joystick State (strictly isolated by pointerId)
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyOriginClient = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onJoystickMoveRef = useRef(onJoystickMove);
  onJoystickMoveRef.current = onJoystickMove;
  const [joyActiveAnchor, setJoyActiveAnchor] = useState<{ left: number; top: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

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
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (joyPointerId.current !== null) return;
    const zone = joyZoneRef.current;
    if (!zone) return;

    if (!isValidJoystickStart(e.clientX, e.clientY, window.innerWidth, JOYSTICK_MIN_TOP_Y)) {
      return;
    }

    joyPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Window listeners handle fallback.
    }

    const rect = zone.getBoundingClientRect();
    const clamped = clampJoystickOrigin(
      e.clientX,
      e.clientY,
      window.innerWidth,
      window.innerHeight,
      JOYSTICK_MIN_TOP_Y,
      Math.max(24, edgePad + 12)
    );

    joyOriginClient.current = clamped;
    setJoyActiveAnchor({ left: clamped.x - rect.left, top: clamped.y - rect.top });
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

  const fireAction = (e: React.PointerEvent, action: () => void, playClick = true) => {
    e.stopPropagation();
    e.preventDefault();
    if (playClick) soundEngine.playSfx('click');
    action();
  };

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hud.mp / Math.max(1, hud.maxMp)) * 100));
  const nextExp = expForNextLevel(profile.level);
  const expPct = Math.max(0, Math.min(100, (profile.exp / Math.max(1, nextExp)) * 100));
  const isLowHp = !hud.isDowned && hud.hp > 0 && hpPct < 30;

  const bossHpPct = hud.bossInfo
    ? Math.max(0, Math.min(100, Math.round((hud.bossInfo.hp / Math.max(1, hud.bossInfo.maxHp)) * 100)))
    : 0;
  const bossStunPct = hud.bossInfo
    ? Math.max(0, Math.min(100, (hud.bossInfo.stunGauge / Math.max(1, hud.bossInfo.maxStunGauge)) * 100))
    : 0;

  const comboCircumference = 2 * Math.PI * comboRadius;
  const comboDashOffset = comboCircumference * (1 - hud.comboStep / 3);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-3">
      {/* Ultimate Cinematic Radial Vignette & Flash */}
      {hud.cinematicActive && (
        <div
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(circle at center, transparent 42%, rgba(217, 160, 68, 0.34) 82%, rgba(12, 8, 4, 0.86) 100%)',
          }}
          className="pointer-events-none fixed inset-0 z-10 flex items-start justify-center pt-20"
        >
          <div className="df-frame-gold rounded-sm px-6 py-1.5 font-display text-sm sm:text-base font-black tracking-[0.22em] text-[#fef3c7] uppercase shadow-2xl">
            ULTIMATE · {ultDef.name}
          </div>
        </div>
      )}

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

      {/* Rich Floating Damage Numbers */}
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
            {fd.kind === 'burn' && (
              <span className="text-[9px] font-black tracking-widest text-orange-300 uppercase drop-shadow">
                BURN
              </span>
            )}
            <div
              className={`font-mono-num font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap flex items-center gap-0.5 ${
                fd.kind === 'crit'
                  ? 'text-2xl text-amber-300 animate-float-crit drop-shadow-[0_0_12px_rgba(251,191,36,0.9)]'
                  : fd.kind === 'heal'
                  ? 'text-base text-emerald-300 animate-float-damage drop-shadow-[0_0_8px_rgba(52,211,153,0.75)]'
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

      {/* Top Row: Ornate Hero Card & Party (Left) · Horned Boss Bar (Center) · Vertical Resources + Square Radar (Right) */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 lg:gap-3">
        {/* Top-Left: Diamond-Beveled Portrait + Crimson HP / Blue MP / Gold EXP + Squadmate Cards */}
        <div className="space-y-1.5 shrink-0">
          <div className="df-frame rounded-sm px-2.5 lg:px-3 py-1.5 lg:py-2 flex items-center gap-2.5 min-w-[215px] lg:min-w-[270px]">
            {/* Beveled Square Avatar + Circular Lv Badge */}
            <div className="relative shrink-0">
              <div className="h-10 w-10 lg:h-12 lg:w-12 overflow-hidden rounded-sm border-2 border-[#C8A96E] bg-stone-950 shadow-[0_0_12px_rgba(0,0,0,0.85)]">
                <img
                  src={profile.avatar_url}
                  alt={profile.display_name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="font-mono-num absolute -bottom-1.5 -left-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border border-[#f0d48f] bg-[#141720] px-1 text-[9px] font-extrabold text-[#f5e3b3] shadow">
                Lv.{profile.level}
              </span>
            </div>

            <div className="flex-1 min-w-[145px] lg:min-w-[180px]">
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <span className="font-display font-bold text-stone-100 truncate max-w-[140px]">
                  {profile.display_name}{' '}
                  <span className="text-[#C8A96E] font-sans font-semibold">· {profile.active_class}</span>
                </span>
                <span className="font-mono-num text-[11px] font-extrabold text-[#e5c98b] shrink-0">
                  GS {stats.gearScore.toLocaleString()}
                </span>
              </div>

              {/* Crimson HP Bar */}
              <div className="relative mb-1 h-3.5 w-full overflow-hidden rounded-[2px] border border-[#C8A96E]/45 bg-stone-950/95">
                <div
                  className="h-full bg-gradient-to-r from-red-800 via-rose-600 to-red-400 transition-all"
                  style={{ width: `${hpPct}%` }}
                />
                <span className="font-mono-num absolute inset-0 flex items-center justify-center text-[9px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {hud.hp.toLocaleString()} / {hud.maxHp.toLocaleString()}
                </span>
              </div>

              {/* Blue MP Bar */}
              <div className="relative mb-1 h-2.5 w-full overflow-hidden rounded-[2px] border border-sky-900/90 bg-stone-950/95">
                <div
                  className="h-full bg-gradient-to-r from-blue-800 via-sky-500 to-cyan-400 transition-all"
                  style={{ width: `${mpPct}%` }}
                />
                <span className="font-mono-num absolute inset-0 flex items-center justify-center text-[8px] font-bold text-sky-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {hud.mp} / {hud.maxMp}
                </span>
              </div>

              {/* EXP Thin Gold Bar */}
              <div className="flex items-center gap-1.5">
                <span className="font-mono-num text-[8px] font-bold text-[#C8A96E]">EXP</span>
                <div className="h-1 flex-1 overflow-hidden rounded-[1px] bg-stone-900">
                  <div
                    className="h-full bg-gradient-to-r from-amber-600 to-yellow-300 transition-all"
                    style={{ width: `${expPct}%` }}
                  />
                </div>
              </div>

              {(hud.shieldRemaining > 0 || hud.buffRemaining > 0) && (
                <div className="mt-1 flex gap-2 text-[9px] font-bold uppercase tracking-wide">
                  {hud.shieldRemaining > 0 && (
                    <span className="text-sky-300">Tameng {hud.shieldRemaining.toFixed(0)}s</span>
                  )}
                  {hud.buffRemaining > 0 && (
                    <span className="text-amber-300">Buff +35% {hud.buffRemaining.toFixed(0)}s</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Squadmate Status Mini-List (Portrait + HP/MP Bars matching Reference 2 & 3) */}
          {roomPlayers.length > 1 && (
            <div className="space-y-1">
              {roomPlayers
                .filter((p) => p.username !== profile.username)
                .map((rp) => {
                  const pct = Math.max(0, Math.min(100, (rp.current_hp / Math.max(1, rp.max_hp)) * 100));
                  return (
                    <div
                      key={rp.username}
                      className="df-frame rounded-sm px-2 py-1 text-[11px] w-[195px] flex items-center gap-2"
                    >
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-[#C8A96E]/55 bg-[#0e1118]">
                        <ClassEmblem classType={rp.active_class} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1 leading-none">
                          <span className="font-semibold text-stone-100 truncate text-[10px]">
                            {rp.display_name}
                          </span>
                          {rp.is_downed && (
                            <span className="text-rose-400 font-bold text-[9px]">DOWN</span>
                          )}
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-[1px] bg-stone-900">
                          <div
                            className={`h-full ${rp.is_downed ? 'bg-rose-600' : 'bg-gradient-to-r from-red-600 to-emerald-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-0.5 h-1 overflow-hidden rounded-[1px] bg-stone-900">
                          <div className="h-full w-full bg-sky-500/80" />
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Top-Center: Ornate Horned Boss Health Frame + Debuffs + Mode/Stage Sub-Header */}
        <div className="flex flex-col items-center gap-1.5 min-w-0 justify-self-center w-full max-w-[490px]">
          {hud.bossInfo && (
            <div className="relative w-full">
              {/* Ornate Dragon Horns / Wing Flourishes flanking Boss Frame */}
              <svg
                viewBox="0 0 40 28"
                className="pointer-events-none hidden sm:block absolute -left-6 top-2 h-7 w-10 text-[#C8A96E]/80 drop-shadow"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M38 14C28 14 22 6 8 3C13 9 12 13 4 15C14 17 19 20 26 24L38 19V14Z"
                  fill="#1f1818"
                  stroke="#C8A96E"
                  strokeWidth="1.4"
                />
              </svg>
              <svg
                viewBox="0 0 40 28"
                className="pointer-events-none hidden sm:block absolute -right-6 top-2 h-7 w-10 text-[#C8A96E]/80 drop-shadow -scale-x-100"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M38 14C28 14 22 6 8 3C13 9 12 13 4 15C14 17 19 20 26 24L38 19V14Z"
                  fill="#1f1818"
                  stroke="#C8A96E"
                  strokeWidth="1.4"
                />
              </svg>

              <div
                className={`df-boss-bar-ornate w-full rounded-sm px-3 lg:px-4 py-1.5 lg:py-2 transition ${
                  hud.bossInfo.enraged ? 'border-red-400 shadow-[0_0_28px_rgba(220,38,38,0.55)]' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] lg:text-xs mb-1">
                  <span className="font-display font-extrabold tracking-wider text-amber-100 leading-tight">
                    {hud.bossInfo.name.toUpperCase()}
                    {hud.bossInfo.enraged ? (
                      <span className="text-rose-300"> [FASE 2 - ENRAGED]</span>
                    ) : null}
                  </span>
                </div>

                {/* Boss Crimson-Flame HP Bar with centered exact HP & % */}
                <div className="relative h-4 w-full overflow-hidden rounded-[2px] border border-[#C8A96E]/60 bg-stone-950">
                  <div
                    className={`h-full transition-all ${
                      hud.bossInfo.enraged
                        ? 'bg-gradient-to-r from-red-800 via-orange-500 to-amber-300'
                        : 'bg-gradient-to-r from-rose-900 via-red-600 to-amber-500'
                    }`}
                    style={{ width: `${bossHpPct}%` }}
                  />
                  <span className="font-mono-num absolute inset-0 flex items-center justify-center text-[10px] font-extrabold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                    {hud.bossInfo.hp.toLocaleString()} / {hud.bossInfo.maxHp.toLocaleString()} HP ({bossHpPct}%)
                  </span>
                </div>

                {/* Thin Yellow Stun Gauge directly beneath Boss HP */}
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-[1px] bg-stone-950">
                    <div
                      className="h-full bg-gradient-to-r from-yellow-600 to-amber-300 transition-all"
                      style={{ width: `${bossStunPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[9px] font-bold text-amber-300 shrink-0">
                    STUN {Math.round(bossStunPct)}%
                  </span>
                </div>

                {/* Boss Debuffs & Elemental Vulnerability Badges */}
                <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                  {hud.bossInfo.weaknessElement && (
                    <span
                      className={`rounded-sm border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide whitespace-nowrap ${
                        ELEMENT_META[hud.bossInfo.weaknessElement].border
                      } ${ELEMENT_META[hud.bossInfo.weaknessElement].bg} ${
                        ELEMENT_META[hud.bossInfo.weaknessElement].text
                      }`}
                    >
                      {hud.bossInfo.weaknessElement} Vulnerability
                    </span>
                  )}
                  {hud.bossInfo.burnActive && (
                    <span className="flex items-center gap-0.5 rounded-sm border border-orange-500/60 bg-orange-950/80 px-1.5 py-0.5 text-[9px] font-bold text-orange-300">
                      <Flame className="h-2.5 w-2.5" /> Burn
                    </span>
                  )}
                  {hud.bossInfo.chillActive && (
                    <span className="flex items-center gap-0.5 rounded-sm border border-sky-500/60 bg-sky-950/80 px-1.5 py-0.5 text-[9px] font-bold text-sky-300">
                      <Snowflake className="h-2.5 w-2.5" /> Chill
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Sub-Header Bar: Map · Difficulty | Stage / Wave */}
          <div className="df-frame rounded-sm px-3 lg:px-4 py-1 text-center">
            <div className="font-display text-[10px] lg:text-[11px] font-bold tracking-wider text-[#e5c98b] uppercase whitespace-nowrap">
              {hud.gameMode === 'ranked'
                ? `RANKED MODE · ${difficulty}`
                : `${mapDef.name} · ${difficulty}`}{' '}
              <span className="text-stone-500">|</span>{' '}
              <span className="text-stone-100">{hud.waveText}</span>
              <span className="text-stone-400 font-sans font-medium"> · Musuh: {hud.monstersAlive}</span>
            </div>
          </div>

          {!hud.bossInfo && hud.lockedTarget && (
            <div className="df-frame w-[270px] rounded-sm px-3 py-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-amber-200 truncate">{hud.lockedTarget.name}</span>
                  {hud.lockedTarget.burnActive && (
                    <span className="rounded-sm bg-orange-950/90 border border-orange-500/50 px-1 text-[9px] font-bold text-orange-300">
                      Burn
                    </span>
                  )}
                  {hud.lockedTarget.chillActive && (
                    <span className="rounded-sm bg-sky-950/90 border border-sky-500/50 px-1 text-[9px] font-bold text-sky-300">
                      Chill
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-stone-300 shrink-0">
                  {hud.lockedTarget.hp.toLocaleString()}/{hud.lockedTarget.maxHp.toLocaleString()}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-[1px] bg-stone-900">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${(hud.lockedTarget.hp / Math.max(1, hud.lockedTarget.maxHp)) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Vertical Resource Stack + Square Minimap Radar + Controls (NO Lock Kamera!) */}
        <div
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={stopBubble}
          className="pointer-events-auto flex items-start gap-2 shrink-0 justify-self-end touch-none"
        >
          {/* Vertical Resource Stack matching Reference 2 */}
          <div className="hidden lg:flex flex-col items-end gap-1 font-mono-num text-[11px]">
            <div className="df-frame flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-amber-300 font-bold">
              <Coins className="h-3.5 w-3.5 text-[#f0d48f]" />
              <span>{profile.gold.toLocaleString()} GOLD</span>
            </div>
            <div className="df-frame flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-stone-200 font-bold">
              <Ticket className="h-3.5 w-3.5 text-purple-400" />
              <span>{profile.summon_tickets} TIKET</span>
            </div>
            <div className="df-frame flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-cyan-300 font-bold">
              <Gem className="h-3.5 w-3.5 text-cyan-400" />
              <span>{profile.meta.crystals} KRISTAL</span>
            </div>
            <div className="flex items-center gap-1 px-1 font-sans text-[10px] font-semibold text-emerald-400">
              {cloudStatus === 'syncing' ? (
                <CloudUpload className="h-3 w-3 text-amber-300" />
              ) : (
                <CloudCheck className="h-3 w-3 text-emerald-400" />
              )}
              <span>{cloudStatus === 'syncing' ? 'Syncing' : 'Cloud Synced'}</span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-start gap-1.5">
              <MinimapRadar
                arenaRadius={hud.radarData.arenaRadius}
                player={hud.radarData.player}
                allies={hud.radarData.allies}
                enemies={hud.radarData.enemies}
                size={84}
                shape="square"
              />
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onPointerDown={(e) => fireAction(e, onOpenSettings)}
                  onMouseDown={stopBubble}
                  onClick={stopBubble}
                  className="df-frame flex h-7 w-7 items-center justify-center rounded-sm text-stone-200 hover:text-[#e5c98b] touch-none"
                  aria-label="Pengaturan"
                  title="Pengaturan"
                >
                  <Settings className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => fireAction(e, onToggleFullscreen)}
                  onMouseDown={stopBubble}
                  onClick={stopBubble}
                  className="df-frame flex h-7 w-7 items-center justify-center rounded-sm text-stone-200 hover:text-[#e5c98b] touch-none"
                  aria-label="Layar Penuh"
                  title="Layar Penuh"
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => fireAction(e, onExitToLobby)}
                  onMouseDown={stopBubble}
                  onClick={stopBubble}
                  className="flex h-7 w-7 items-center justify-center rounded-sm border border-rose-500/60 bg-rose-950/85 text-rose-200 hover:bg-rose-900/90 touch-none"
                  aria-label="Keluar ke Lobi"
                  title="Kembali ke Lobi"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Center Notices: Downed / Revive Prompt */}
      {hud.isDowned && (
        <div className="pointer-events-none self-center df-boss-bar-ornate rounded-sm px-6 py-3 text-center">
          <div className="font-display text-base font-bold text-rose-200">Karakter Tumbang!</div>
          <div className="text-xs text-rose-300 mt-0.5">
            {roomPlayers.length > 1
              ? `Menunggu rekan squad melakukan Revive (${hud.downedTimer.toFixed(0)}d)`
              : `Pertempuran berakhir dalam ${hud.downedTimer.toFixed(1)}d`}
          </div>
        </div>
      )}

      {!hud.isDowned && hud.nearbyDownedUser && (
        <div
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={stopBubble}
          className="pointer-events-auto self-center z-30 touch-none"
        >
          <button
            type="button"
            onPointerDown={(e) => fireAction(e, onRevive)}
            className="flex items-center gap-2 rounded-sm border border-emerald-400 bg-emerald-700/90 px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-emerald-600 touch-none"
          >
            <Heart className="h-4 w-4" />
            Revive {hud.nearbyDownedUser} <span className="desktop-keybind">(F)</span>
          </button>
        </div>
      )}

      {/* Left 45% Below-HUD Dynamic Floating Joystick Zone */}
      <div
        ref={joyZoneRef}
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        style={{ top: JOYSTICK_MIN_TOP_Y }}
        className="pointer-events-auto fixed left-0 bottom-0 w-[45vw] touch-none select-none z-10"
      >
        <div
          data-testid="battle-joystick-ring"
          style={
            joyActiveAnchor
              ? {
                  left: joyActiveAnchor.left,
                  top: joyActiveAnchor.top,
                  transform: 'translate(-50%, -50%)',
                  width: joySize,
                  height: joySize,
                  opacity: btnOpacity,
                }
              : {
                  left: Math.max(24, edgePad + 46),
                  bottom: Math.max(58, edgePad + 44),
                  width: joySize,
                  height: joySize,
                  opacity: Math.min(0.42, btnOpacity * 0.42),
                }
          }
          className={`pointer-events-none absolute flex items-center justify-center rounded-full border-2 transition-opacity duration-150 ${
            joyActiveAnchor
              ? 'border-[#f4e4bc]/90 bg-[#0b0e17]/70 shadow-[0_0_26px_rgba(200,169,110,0.3)]'
              : 'border-[#C8A96E]/35 bg-[#0b0e17]/20'
          }`}
        >
          <div
            style={{
              width: joyKnobSize,
              height: joyKnobSize,
              transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
            }}
            className="rounded-full border border-[#fef3c7]/90 bg-gradient-to-br from-[#e5c98b]/75 to-[#8a6a32]/85 shadow-lg"
          />
        </div>
      </div>

      {/* Bottom Controls: Slim Quick Chat (Left) + Desktop Hint + Curved Ergonomic Action & Ultimate Cluster (Right) */}
      <div className="flex items-end justify-between gap-3 z-20">
        <QuickChatWidget messages={quickChatMessages} onSendMessage={onSendQuickChat} />

        {/* Desktop-only subtle hint */}
        <div className="desktop-keybind hidden xl:block df-frame rounded-sm px-3 py-1 text-[10px] text-stone-300">
          WASD Gerak · Geser Layar Kamera · Space Dash · Q/E/R Skill · C Ultimate · J/Klik Serang · 1 Potion
        </div>

        {/* Right Ergonomic Curved Action Cluster with Ultimate Skill */}
        <div
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={stopBubble}
          style={{
            opacity: btnOpacity,
            paddingRight: Math.max(0, edgePad - 8),
            paddingBottom: Math.max(0, edgePad - 8),
          }}
          className="pointer-events-auto relative flex items-end gap-2.5 sm:gap-3 touch-none"
        >
          {/* Lock-On & Health Potion (outer-left arc) */}
          <div className="flex flex-col items-center gap-2 pb-1">
            <button
              type="button"
              onPointerDown={(e) => fireAction(e, onToggleLock)}
              onMouseDown={stopBubble}
              onClick={stopBubble}
              style={{ width: utilitySize, height: utilitySize }}
              className={`flex items-center justify-center rounded-full border transition touch-none ${
                hud.lockedTarget
                  ? 'border-rose-400 bg-rose-700/90 text-white shadow-[0_0_16px_rgba(239,68,68,0.6)]'
                  : 'df-frame text-stone-200 hover:border-[#e5c98b]'
              }`}
              title="Lock-On Target"
              aria-label="Lock-On Target"
            >
              <Crosshair style={{ width: Math.round(utilitySize * 0.42), height: Math.round(utilitySize * 0.42) }} />
            </button>
            <div className="relative">
              <button
                type="button"
                onPointerDown={(e) => fireAction(e, onPotion, false)}
                onMouseDown={stopBubble}
                onClick={stopBubble}
                style={{ width: utilitySize, height: utilitySize }}
                className="df-frame relative flex flex-col items-center justify-center rounded-full border-rose-500/60 bg-rose-950/80 text-rose-100 hover:border-rose-400 touch-none"
                title="Health Potion"
                aria-label="Health Potion"
              >
                <PotionVialEmblem style={{ width: Math.round(utilitySize * 0.44), height: Math.round(utilitySize * 0.44) }} />
                <span className="absolute -bottom-1 right-0 rounded-sm border border-[#C8A96E]/70 bg-[#0b0d14] px-1 font-mono-num text-[9px] font-bold text-amber-200">
                  {profile.meta.healthPotions}
                </span>
              </button>
              <span className="desktop-keybind pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-sm border border-[#C8A96E]/50 bg-[#090b12] px-1 font-mono-num text-[8px] font-bold text-[#e5c98b]">
                1
              </span>
            </div>
          </div>

          {/* 3 Class Skills in Curved Thumb Arc */}
          <div className="flex items-end gap-2 sm:gap-2.5 pb-1.5">
            {cls.skills.map((sk, idx) => {
              const cd = hud.skillCooldowns[sk.key];
              const pct = Math.max(0, Math.min(1, cd / Math.max(0.1, sk.cooldown)));
              const disabled = cd > 0 || hud.mp < sk.mpCost;
              const isFlashingReady = readyFlash[sk.key];
              const arcLift = idx === 0 ? 'translate-y-0' : idx === 1 ? '-translate-y-3' : '-translate-y-6';
              return (
                <div key={sk.key} className={`flex flex-col items-center gap-1 ${arcLift}`}>
                  <div className="relative">
                    <button
                      type="button"
                      disabled={disabled}
                      onPointerDown={(e) => {
                        if (disabled) return;
                        fireAction(e, () => onSkill(sk.key), false);
                      }}
                      onMouseDown={stopBubble}
                      onClick={stopBubble}
                      style={{ width: skillSize, height: skillSize }}
                      className={`df-frame relative flex flex-col items-center justify-center overflow-hidden rounded-full text-stone-100 hover:border-[#f2d492] disabled:opacity-65 transition touch-none ${
                        isFlashingReady ? 'animate-skill-ready border-amber-300' : ''
                      }`}
                      title={`${sk.name} (${sk.mpCost} MP)`}
                      aria-label={`Skill ${sk.key}: ${sk.name}`}
                    >
                      <SkillEmblem
                        slot={sk.key}
                        element={sk.element}
                        style={{ width: Math.round(skillSize * 0.42), height: Math.round(skillSize * 0.42) }}
                      />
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
                    <span className="desktop-keybind pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-sm border border-[#C8A96E]/55 bg-[#090b12] px-1 font-mono-num text-[8px] font-bold text-[#e5c98b]">
                      {sk.key}
                    </span>
                  </div>
                  <span className="max-w-[84px] truncate rounded-sm bg-[#090b12]/80 px-1 text-center text-[9px] font-semibold text-stone-200 leading-tight">
                    {isFlashingReady ? 'Ready!' : sk.name}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Ultimate Skill (0–100% progress ring) + Dash stacked cleanly */}
          <div className="flex flex-col items-center gap-2 pb-1">
            {/* Ultimate Skill Button */}
            <div className="flex flex-col items-center gap-0.5">
              <div className="relative flex items-center justify-center" style={{ width: ultSize, height: ultSize }}>
                <svg
                  width={ultSvgSize}
                  height={ultSvgSize}
                  viewBox={`0 0 ${ultSvgSize} ${ultSvgSize}`}
                  className="pointer-events-none absolute -rotate-90"
                  style={{ left: -4, top: -4 }}
                  aria-hidden="true"
                >
                  <circle
                    cx={ultSvgSize / 2}
                    cy={ultSvgSize / 2}
                    r={ultRadius}
                    fill="none"
                    stroke="rgba(200, 169, 110, 0.22)"
                    strokeWidth="3"
                  />
                  <circle
                    cx={ultSvgSize / 2}
                    cy={ultSvgSize / 2}
                    r={ultRadius}
                    fill="none"
                    stroke={ultReady ? '#fde047' : ultDef.primaryColor}
                    strokeWidth="3.5"
                    strokeDasharray={ultCircumference}
                    strokeDashoffset={ultDashOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <button
                  type="button"
                  disabled={!ultReady}
                  onPointerDown={(e) => {
                    if (!ultReady) return;
                    fireAction(e, onUltimate, false);
                  }}
                  onMouseDown={stopBubble}
                  onClick={stopBubble}
                  style={{ width: ultSize, height: ultSize }}
                  className={`relative flex flex-col items-center justify-center rounded-full border-2 transition touch-none ${
                    ultReady
                      ? 'animate-ult-ready border-[#fef08a] bg-gradient-to-b from-[#d9a441] via-[#9c6b1c] to-[#52340b] text-[#fef9c3] cursor-pointer'
                      : 'df-frame border-[#C8A96E]/45 text-stone-300 opacity-80'
                  }`}
                  title={`Ultimate: ${ultDef.name} (${ultPct}%)`}
                  aria-label={`Ultimate ${ultDef.name}`}
                >
                  <UltimateEmblem
                    classType={profile.active_class}
                    style={{ width: Math.round(ultSize * 0.42), height: Math.round(ultSize * 0.42) }}
                  />
                  <span className="font-mono-num text-[9px] font-black leading-none">
                    {ultReady ? 'ULT!' : `${ultPct}%`}
                  </span>
                </button>
                <span className="desktop-keybind pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-sm border border-[#C8A96E]/60 bg-[#090b12] px-1 font-mono-num text-[8px] font-bold text-[#fde047]">
                  C
                </span>
              </div>
              <span className="max-w-[74px] truncate rounded-sm bg-[#090b12]/80 px-1 text-[8px] font-bold text-amber-200 uppercase">
                {ultReady ? 'SIAP!' : 'ULTIMATE'}
              </span>
            </div>

            {/* Dash / Dodge Roll */}
            {(() => {
              const dashCd = hud.skillCooldowns.dash;
              const dashPct = Math.max(0, Math.min(1, dashCd / DASH_COOLDOWN));
              return (
                <div className="relative">
                  <button
                    type="button"
                    disabled={dashCd > 0}
                    onPointerDown={(e) => {
                      if (dashCd > 0) return;
                      fireAction(e, onDash, false);
                    }}
                    onMouseDown={stopBubble}
                    onClick={stopBubble}
                    style={{ width: dashSize, height: dashSize }}
                    className={`df-frame relative flex items-center justify-center overflow-hidden rounded-full border-sky-400/65 bg-sky-950/75 text-sky-100 hover:border-sky-300 disabled:opacity-65 transition touch-none ${
                      readyFlash.dash ? 'animate-skill-ready border-sky-300' : ''
                    }`}
                    title="Dash / Dodge Roll"
                    aria-label="Dash"
                  >
                    <DashRollEmblem style={{ width: Math.round(dashSize * 0.42), height: Math.round(dashSize * 0.42) }} />
                    {dashCd > 0 && (
                      <span
                        style={{
                          background: `conic-gradient(from 0deg, rgba(6, 9, 16, 0.88) ${dashPct * 360}deg, rgba(6, 9, 16, 0.16) ${dashPct * 360}deg)`,
                        }}
                        className="absolute inset-0 flex items-center justify-center rounded-full font-mono-num text-[11px] font-extrabold text-sky-200"
                      >
                        {dashCd.toFixed(1)}s
                      </span>
                    )}
                  </button>
                  <span className="desktop-keybind pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-sm border border-sky-400/50 bg-[#090b12] px-1 font-mono-num text-[8px] font-bold text-sky-200">
                    Space
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Primary SERANG + 3x Combo Progress Ring */}
          <div className="relative flex items-center justify-center" style={{ width: attackSize, height: attackSize }}>
            <svg
              width={comboSvgSize}
              height={comboSvgSize}
              viewBox={`0 0 ${comboSvgSize} ${comboSvgSize}`}
              className="pointer-events-none absolute -rotate-90"
              style={{ left: -5, top: -5 }}
              aria-hidden="true"
            >
              <circle
                cx={comboSvgSize / 2}
                cy={comboSvgSize / 2}
                r={comboRadius}
                fill="none"
                stroke="rgba(200, 169, 110, 0.25)"
                strokeWidth="3.5"
              />
              <circle
                cx={comboSvgSize / 2}
                cy={comboSvgSize / 2}
                r={comboRadius}
                fill="none"
                stroke={ELEMENT_META[hud.activeWeaponElement].cssHex}
                strokeWidth="4"
                strokeDasharray={comboCircumference}
                strokeDashoffset={comboDashOffset}
                strokeLinecap="round"
              />
            </svg>

            <button
              type="button"
              onPointerDown={(e) => fireAction(e, onAttack, false)}
              onMouseDown={stopBubble}
              onClick={stopBubble}
              style={{
                width: attackSize,
                height: attackSize,
                borderColor: ELEMENT_META[hud.activeWeaponElement].cssHex,
              }}
              aria-label="SERANG"
              className="relative flex flex-col items-center justify-center rounded-full border-2 bg-gradient-to-b from-[#e5c98b] via-[#c89d4c] to-[#8a6121] text-stone-950 shadow-[0_0_24px_rgba(200,169,110,0.45)] active:scale-95 touch-none"
            >
              <SwordEmblem style={{ width: Math.round(attackSize * 0.34), height: Math.round(attackSize * 0.34) }} />
              <span className="font-display text-[11px] font-extrabold tracking-wider leading-none">
                SERANG
              </span>
              <span className="font-mono-num text-[9px] font-black text-stone-950/90 mt-0.5">
                3x COMBO {hud.comboStep}/3
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
