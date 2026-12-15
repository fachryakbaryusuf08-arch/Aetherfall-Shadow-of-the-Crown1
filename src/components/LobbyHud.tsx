import {
  Settings,
  Maximize2,
  Minimize2,
  Hammer,
  Sparkles,
  Swords,
  CloudCheck,
  CloudUpload,
  ScrollText,
  Crosshair,
  RotateCcw,
  Zap,
  Target,
  Coins,
  Ticket,
  Gem,
  Trophy,
  Gift,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  CLASS_DEFINITIONS,
  DAILY_QUEST_DEFINITIONS,
  DASH_COOLDOWN,
  ELEMENT_META,
  computePlayerCombatStats,
  getRankTierMeta,
  getRecommendedGearScore,
} from '../data/gameData';
import {
  JOYSTICK_MIN_TOP_Y,
  clampJoystickOrigin,
  isValidJoystickStart,
} from '../game/combatMath';
import type { EngineHudSnapshot } from '../game/AetherfallEngine';
import { normalizeDailyQuests } from '../services/playerService';
import type {
  ClassType,
  CloudSyncStatus,
  GameSettings,
  PlayerProfile,
  RoomData,
  RoomPlayerState,
} from '../types/game';
import {
  ClassEmblem,
  DashRollEmblem,
  RankTierEmblem,
  SkillEmblem,
  SwordEmblem,
} from './FantasyIcons';

interface LobbyHudProps {
  profile: PlayerProfile;
  settings: GameSettings;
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
  onOpenRedeem: () => void;
  onOpenLeaderboard: () => void;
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
const ALL_CLASSES: ClassType[] = ['Paladin', 'Shadowblade', 'Arcanist', 'Cleric'];

export function LobbyHud({
  profile,
  settings,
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
  onOpenRedeem,
  onOpenLeaderboard,
  onOpenRoom,
  onOpenSettings,
  onAttack,
  onDash,
  onSkill,
  onToggleLock,
  onResetDps,
  onJoystickMove,
}: LobbyHudProps) {
  const [showClassBar, setShowClassBar] = useState(false);
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyOriginClient = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onJoystickMoveRef = useRef(onJoystickMove);
  onJoystickMoveRef.current = onJoystickMove;
  const [joyActiveAnchor, setJoyActiveAnchor] = useState<{ left: number; top: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  const btnScale = Math.max(0.8, Math.min(1.5, settings.buttonScale ?? 1.2));
  const btnOpacity = Math.max(0.4, Math.min(1.0, settings.buttonOpacity ?? 0.95));
  const edgePad = Math.max(8, Math.min(40, settings.edgePadding ?? 16));

  const attackSize = Math.round(68 * btnScale);
  const skillSize = Math.round(44 * btnScale);
  const dashSize = Math.round(44 * btnScale);
  const utilitySize = Math.round(38 * btnScale);
  const joySize = Math.round(104 * btnScale);
  const joyKnobSize = Math.round(40 * btnScale);
  const comboSvgSize = attackSize + 10;
  const comboRadius = attackSize / 2 + 1;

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
      // Fallback handled by window listeners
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

  const stats = computePlayerCombatStats(profile);
  const cls = CLASS_DEFINITIONS[profile.active_class];
  const rankTier = profile.meta.rankedTier || 'Bronze';
  const tierMeta = getRankTierMeta(rankTier);
  const daily = normalizeDailyQuests(profile.meta.dailyQuests);
  const hasClaimableDaily = DAILY_QUEST_DEFINITIONS.some(
    (q) => daily[q.key] >= q.target && !daily.claimed[q.key]
  );
  const activeElem = ELEMENT_META[hud.activeWeaponElement];
  const recGs = currentRoom
    ? getRecommendedGearScore(currentRoom.map_id, currentRoom.difficulty, 'normal')
    : getRecommendedGearScore(1, 'Normal', 'normal');

  const comboCircumference = 2 * Math.PI * comboRadius;
  const comboDashOffset = comboCircumference * (1 - hud.comboStep / 3);

  const fireAction = (e: React.PointerEvent, action: () => void, playClick = true) => {
    e.stopPropagation();
    e.preventDefault();
    if (playClick) soundEngine.playSfx('click');
    action();
  };

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  // Build 4-slot squad bar for bottom-center matching Reference 1
  const squadSlots: {
    key: string;
    name: string;
    classType: ClassType;
    hpPct: number;
    mpPct: number;
    isSelf: boolean;
  }[] = [
    {
      key: profile.username,
      name: profile.display_name,
      classType: profile.active_class,
      hpPct: Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100)),
      mpPct: Math.max(0, Math.min(100, (hud.mp / Math.max(1, hud.maxMp)) * 100)),
      isSelf: true,
    },
  ];

  const remoteTeammates = roomPlayers.filter((p) => p.username !== profile.username);
  for (const rp of remoteTeammates) {
    if (squadSlots.length >= 4) break;
    squadSlots.push({
      key: rp.username,
      name: rp.display_name,
      classType: rp.active_class,
      hpPct: Math.max(0, Math.min(100, (rp.current_hp / Math.max(1, rp.max_hp)) * 100)),
      mpPct: 100,
      isSelf: false,
    });
  }

  const companionAliases: Record<ClassType, string> = {
    Paladin: 'Vanguard_01',
    Shadowblade: 'Kael_Blade',
    Arcanist: 'Arkan_DPS',
    Cleric: 'Healer_99',
  };
  for (const fallbackCls of ALL_CLASSES) {
    if (squadSlots.length >= 4) break;
    if (fallbackCls === profile.active_class) continue;
    squadSlots.push({
      key: `ally_${fallbackCls}`,
      name: companionAliases[fallbackCls],
      classType: fallbackCls,
      hpPct: 100,
      mpPct: 100,
      isSelf: false,
    });
  }

  const bsAnchor = hud.lobbyAnchors?.blacksmith;
  const gachaAnchor = hud.lobbyAnchors?.gacha;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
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
                </div>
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

      {/* 3D Courtyard Interactive Floating Labels (BLACKSMITH & MERCHANT | MYSTIC GACHA ALTAR) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        <button
          type="button"
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={(e) => {
            e.stopPropagation();
            soundEngine.playSfx('click');
            onOpenShop();
          }}
          style={
            bsAnchor && bsAnchor.visible
              ? {
                  left: Math.max(90, Math.min(window.innerWidth - 110, bsAnchor.x)),
                  top: Math.max(125, Math.min(window.innerHeight - 130, bsAnchor.y)),
                  transform: 'translate(-50%, -100%)',
                }
              : { left: '19%', top: '44%', transform: 'translate(-50%, -50%)' }
          }
          className="pointer-events-auto group absolute flex flex-col items-center gap-1 text-center transition-transform duration-150 hover:scale-105 cursor-pointer"
          aria-label="Buka Blacksmith & Merchant"
        >
          <span className="font-display text-[11px] sm:text-xs font-extrabold tracking-[0.16em] text-[#f3dfb0] drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] uppercase group-hover:text-amber-200 leading-tight">
            BLACKSMITH &amp;
            <br />
            MERCHANT
          </span>
          <span className="df-frame flex items-center gap-1 rounded-sm px-2 py-0.5 text-[10px] font-bold text-[#e5c98b] group-hover:border-[#f0d48f]">
            <Hammer className="h-3 w-3 text-[#C8A96E]" />
            <span>Tempa &amp; Tas</span>
          </span>
        </button>

        <button
          type="button"
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={(e) => {
            e.stopPropagation();
            soundEngine.playSfx('click');
            onOpenGacha();
          }}
          style={
            gachaAnchor && gachaAnchor.visible
              ? {
                  left: Math.max(90, Math.min(window.innerWidth - 110, gachaAnchor.x)),
                  top: Math.max(125, Math.min(window.innerHeight - 130, gachaAnchor.y)),
                  transform: 'translate(-50%, -100%)',
                }
              : { right: '11%', top: '44%', transform: 'translate(0, -50%)' }
          }
          className="pointer-events-auto group absolute flex flex-col items-center gap-1 text-center transition-transform duration-150 hover:scale-105 cursor-pointer"
          aria-label="Buka Mystic Gacha Altar"
        >
          <span className="font-display text-[11px] sm:text-xs font-extrabold tracking-[0.16em] text-[#f3dfb0] drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] uppercase group-hover:text-purple-200 leading-tight">
            MYSTIC
            <br />
            GACHA ALTAR
          </span>
          <span className="df-frame flex items-center gap-1 rounded-sm border-purple-400/55 px-2 py-0.5 text-[10px] font-bold text-purple-200 group-hover:border-purple-300">
            <Sparkles className="h-3 w-3 text-purple-300" />
            <span>Summon Relik</span>
          </span>
        </button>
      </div>

      {/* Top Row: Ornate Profile Card + Settings (Left) · Gold/Redeem/Leaderboard/Fullscreen (Right) */}
      <div className="flex items-start justify-between gap-3">
        <div
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={stopBubble}
          className="pointer-events-auto flex flex-col gap-1.5 shrink-0 z-20"
        >
          {/* Main Top-Left Profile Banner matching Reference 1 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { soundEngine.playSfx('click'); onOpenProfile(); }}
              className="df-frame group relative flex items-center gap-3 rounded-sm px-2.5 py-2 pr-4 text-left transition hover:border-[#f0d48f]"
              aria-label={`Buka profil ${profile.display_name}`}
            >
              {/* Beveled Square Avatar + Circular Level Badge bottom-left */}
              <div className="relative shrink-0">
                <div className="h-12 w-12 overflow-hidden rounded-sm border-2 border-[#C8A96E] bg-stone-950 shadow-[0_0_12px_rgba(0,0,0,0.85)]">
                  <img
                    src={profile.avatar_url}
                    alt={profile.display_name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <span className="font-mono-num absolute -bottom-1.5 -left-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-[#f0d48f] bg-[#141720] text-[10px] font-extrabold text-[#f5e3b3] shadow-md">
                  {profile.level}
                </span>
              </div>

              <div className="min-w-[140px] sm:min-w-[170px]">
                <div className="font-display text-sm sm:text-[15px] font-extrabold tracking-wider text-stone-100 uppercase leading-tight truncate max-w-[175px]">
                  {profile.display_name}
                </div>
                <div className="font-display text-[10px] font-semibold tracking-widest text-[#C8A96E] uppercase truncate max-w-[175px]">
                  {profile.active_title || cls.role}
                </div>
                <div className="mt-1 flex items-center gap-2.5 text-[10px] font-mono-num text-stone-300 border-t border-[#C8A96E]/25 pt-1">
                  <span className="flex items-center gap-1" title="Anggota Squad">
                    <Users className="h-3 w-3 text-[#C8A96E]" />
                    {Math.max(1, roomPlayers.length)}/4
                  </span>
                  <span className="text-[#e5c98b] font-bold">GS {stats.gearScore}</span>
                  <span className={`flex items-center gap-0.5 font-bold ${tierMeta.text}`}>
                    <RankTierEmblem tier={rankTier} className="h-3 w-3" />
                    {rankTier}
                  </span>
                </div>
              </div>
            </button>

            {/* Gear Settings Button right beside Profile Card matching Reference 1 */}
            <button
              type="button"
              onClick={() => { soundEngine.playSfx('click'); onOpenSettings(); }}
              className="df-frame flex h-9 w-9 items-center justify-center rounded-sm text-[#e5c98b] hover:border-[#f0d48f] hover:text-amber-200 transition"
              title="Pengaturan Sistem"
              aria-label="Pengaturan"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>

          {/* Compact Class Switcher + Misi Harian strip cleanly tucked under Profile */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => { soundEngine.playSfx('click'); setShowClassBar((v) => !v); }}
              className="df-frame flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-[11px] font-semibold text-[#e5c98b] hover:border-[#f0d48f]"
            >
              <ClassEmblem classType={profile.active_class} className="h-3.5 w-3.5" />
              <span>{profile.active_class}</span>
              <span className="text-[9px] text-stone-400">{showClassBar ? '▲' : '▼ Ganti'}</span>
            </button>

            <button
              type="button"
              onClick={() => { soundEngine.playSfx('click'); onOpenDailyQuests(); }}
              className="df-frame relative flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:border-[#f0d48f]"
            >
              <ScrollText className="h-3.5 w-3.5 text-[#e5c98b]" />
              <span>Misi Harian</span>
              {hasClaimableDaily && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-sm border border-rose-300/80 bg-rose-600 px-1 font-mono-num text-[9px] font-black text-white">
                  !
                </span>
              )}
            </button>
          </div>

          {showClassBar && (
            <div className="df-frame flex items-center gap-1 rounded-sm p-1 max-w-[330px]">
              {ALL_CLASSES.map((c) => {
                const active = profile.active_class === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      onSelectClass(c);
                      setShowClassBar(false);
                    }}
                    className={`flex items-center gap-1 rounded-sm px-2 py-1 text-[10px] font-semibold transition ${
                      active
                        ? 'bg-gradient-to-b from-[#e5c98b] to-[#b5873a] text-stone-950 font-bold'
                        : 'text-stone-300 hover:text-[#f2d492]'
                    }`}
                  >
                    <ClassEmblem classType={c} className="h-3 w-3" />
                    <span>{c}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Contextual Training Dummy DPS Meter */}
          {hud.nearTrainingDummy && (
            <div className="df-frame w-[270px] rounded-sm p-2.5 mt-1">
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
                  className="flex items-center gap-1 rounded-sm border border-[#C8A96E]/40 bg-stone-900/90 px-2 py-0.5 text-[10px] font-semibold text-stone-200 hover:border-[#C8A96E]"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-center font-mono-num">
                <div className="rounded-sm border border-[#C8A96E]/25 bg-[#080b12]/90 px-1.5 py-1">
                  <div className="text-[9px] font-sans uppercase text-stone-400">DPS</div>
                  <div className="text-xs font-extrabold text-[#f2d492]">
                    {hud.trainingDps.dps.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-sm border border-[#C8A96E]/25 bg-[#080b12]/90 px-1.5 py-1">
                  <div className="text-[9px] font-sans uppercase text-stone-400">Total</div>
                  <div className="text-xs font-bold text-stone-100">
                    {hud.trainingDps.totalDamage.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-sm border border-[#C8A96E]/25 bg-[#080b12]/90 px-1.5 py-1">
                  <div className="text-[9px] font-sans uppercase text-stone-400">Max</div>
                  <div className="text-xs font-bold text-rose-300">
                    {hud.trainingDps.maxHit.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Gold/Crystals/Tickets + REDEEM + LEADERBOARD + Fullscreen */}
        <div
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={stopBubble}
          className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0 z-20 touch-none"
        >
          <div className="df-frame flex items-center gap-2 sm:gap-3 rounded-sm px-2.5 sm:px-3 py-1.5 text-xs font-mono-num">
            <span className="flex items-center gap-1.5 font-extrabold text-amber-300">
              <Coins className="h-4 w-4 text-[#f0d48f]" />
              <span>{profile.gold.toLocaleString()}</span>
              <span className="hidden sm:inline font-display text-[10px] tracking-wider text-[#C8A96E]">
                GOLD
              </span>
            </span>
            <span className="hidden md:inline text-stone-600">|</span>
            <span className="hidden md:flex items-center gap-1 font-bold text-cyan-300">
              <Gem className="h-3.5 w-3.5 text-cyan-400" />
              {profile.meta.crystals}
            </span>
            <span className="hidden md:flex items-center gap-1 font-bold text-purple-300">
              <Ticket className="h-3.5 w-3.5 text-purple-400" />
              {profile.summon_tickets}
            </span>
            <span
              className="hidden xl:flex items-center gap-1 font-sans text-[10px] font-semibold text-emerald-400"
              title="Cloud Synced"
            >
              {cloudStatus === 'syncing' ? (
                <CloudUpload className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <CloudCheck className="h-3.5 w-3.5 text-emerald-400" />
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={() => { soundEngine.playSfx('click'); onOpenRedeem(); }}
            className="df-frame flex h-8 items-center gap-1.5 rounded-sm px-2.5 sm:px-3 font-display text-[11px] font-bold tracking-wider text-[#f3dfb0] hover:border-[#f0d48f] hover:text-amber-200 transition"
          >
            <Gift className="h-3.5 w-3.5 text-[#C8A96E] sm:hidden" />
            <span>REDEEM</span>
          </button>

          <button
            type="button"
            onClick={() => { soundEngine.playSfx('click'); onOpenLeaderboard(); }}
            className="df-frame flex h-8 items-center gap-1.5 rounded-sm px-2.5 sm:px-3 font-display text-[11px] font-bold tracking-wider text-amber-200 hover:border-[#f0d48f] transition"
            title="Peringkat Ranked Leaderboard"
          >
            <Trophy className="h-3.5 w-3.5 text-[#f0d48f]" />
            <span className="hidden sm:inline">LEADERBOARD</span>
          </button>

          <button
            type="button"
            onClick={() => { soundEngine.playSfx('click'); onToggleFullscreen(); }}
            className="df-frame flex h-8 w-8 items-center justify-center rounded-sm text-stone-200 hover:border-[#f0d48f] hover:text-[#e5c98b]"
            title="Layar Penuh"
            aria-label="Layar Penuh"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Left 45% Below-HUD Floating Movement Zone in Lobby */}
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
                  left: Math.max(20, edgePad + 28),
                  bottom: Math.max(20, edgePad + 14),
                  width: joySize,
                  height: joySize,
                  opacity: Math.min(0.28, btnOpacity * 0.28),
                }
          }
          className={`pointer-events-none absolute flex items-center justify-center rounded-full border-2 transition-opacity duration-150 ${
            joyActiveAnchor
              ? 'border-[#f4e4bc]/85 bg-[#0b0e17]/70 shadow-[0_0_24px_rgba(200,169,110,0.3)]'
              : 'border-[#C8A96E]/30 bg-[#0b0e17]/15'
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

      {/* Bottom Row: Slim 4-Slot Squad Status Bar (Center) + START EXPEDITION CTA (Right) */}
      <div className="relative flex items-end justify-between gap-3 z-20">
        {/* Left spacer for balance */}
        <div className="hidden lg:block w-[220px] shrink-0" />

        {/* Bottom-Center: 4-Slot Compact Squad Bar matching Reference 1 */}
        <div
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={stopBubble}
          className="pointer-events-auto mx-auto grid grid-cols-2 sm:grid-cols-4 gap-1.5 df-frame rounded-sm p-1.5 max-w-[540px]"
        >
          {squadSlots.map((slot) => (
            <div
              key={slot.key}
              className={`flex items-center gap-1.5 rounded-sm border px-2 py-1 min-w-[105px] ${
                slot.isSelf
                  ? 'border-[#C8A96E]/55 bg-[#151822]/90'
                  : 'border-stone-700/60 bg-[#0b0d14]/85'
              }`}
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-[#C8A96E]/45 bg-[#10131c]">
                <ClassEmblem classType={slot.classType} className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-bold text-stone-100 leading-none">
                  {slot.name}
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-[1px] bg-stone-900">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400"
                    style={{ width: `${slot.hpPct}%` }}
                  />
                </div>
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded-[1px] bg-stone-900">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-sky-400"
                    style={{ width: `${slot.mpPct}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom-Right: Contextual Training Controls (if near Dummy) + Main Ornate Gold START EXPEDITION CTA */}
        <div
          onPointerDown={stopBubble}
          onMouseDown={stopBubble}
          onClick={stopBubble}
          className="pointer-events-auto flex flex-col items-end gap-2.5 shrink-0 touch-none"
        >
          {hud.nearTrainingDummy && (
            <div
              style={{ opacity: btnOpacity }}
              className="flex items-end gap-2 touch-none"
            >
              <button
                type="button"
                onPointerDown={(e) => fireAction(e, onToggleLock)}
                style={{ width: utilitySize, height: utilitySize }}
                className={`flex items-center justify-center rounded-full border transition touch-none ${
                  hud.lockedTarget
                    ? 'border-rose-400 bg-rose-700/90 text-white'
                    : 'df-frame text-stone-200 hover:border-[#e5c98b]'
                }`}
                title="Lock-On Target"
              >
                <Crosshair style={{ width: Math.round(utilitySize * 0.42), height: Math.round(utilitySize * 0.42) }} />
              </button>

              {cls.skills.map((sk) => {
                const cd = hud.skillCooldowns[sk.key];
                const pct = Math.max(0, Math.min(1, cd / Math.max(0.1, sk.cooldown)));
                const disabled = cd > 0 || hud.mp < sk.mpCost;
                return (
                  <button
                    key={sk.key}
                    type="button"
                    disabled={disabled}
                    onPointerDown={(e) => {
                      if (!disabled) fireAction(e, () => onSkill(sk.key), false);
                    }}
                    style={{ width: skillSize, height: skillSize }}
                    className="df-frame relative flex flex-col items-center justify-center overflow-hidden rounded-full text-stone-100 disabled:opacity-60 touch-none"
                    title={sk.name}
                  >
                    <SkillEmblem
                      slot={sk.key}
                      element={sk.element}
                      style={{ width: Math.round(skillSize * 0.4), height: Math.round(skillSize * 0.4) }}
                    />
                    <span className="desktop-keybind font-mono-num text-[9px] font-bold text-[#e5c98b]">
                      {sk.key}
                    </span>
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
                );
              })}

              {(() => {
                const dashCd = hud.skillCooldowns.dash;
                return (
                  <button
                    type="button"
                    disabled={dashCd > 0}
                    onPointerDown={(e) => {
                      if (dashCd <= 0) fireAction(e, onDash, false);
                    }}
                    style={{ width: dashSize, height: dashSize }}
                    className="df-frame relative flex items-center justify-center rounded-full border-sky-400/65 bg-sky-950/75 text-sky-100 disabled:opacity-60 touch-none"
                    title="Dash"
                  >
                    <DashRollEmblem style={{ width: Math.round(dashSize * 0.42), height: Math.round(dashSize * 0.42) }} />
                  </button>
                );
              })()}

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
                    strokeWidth="3"
                  />
                  <circle
                    cx={comboSvgSize / 2}
                    cy={comboSvgSize / 2}
                    r={comboRadius}
                    fill="none"
                    stroke={activeElem.cssHex}
                    strokeWidth="3.5"
                    strokeDasharray={comboCircumference}
                    strokeDashoffset={comboDashOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <button
                  type="button"
                  onPointerDown={(e) => fireAction(e, onAttack, false)}
                  style={{ width: attackSize, height: attackSize, borderColor: activeElem.cssHex }}
                  aria-label="SERANG"
                  className="relative flex flex-col items-center justify-center rounded-full border-2 bg-gradient-to-b from-[#e5c98b] via-[#c89d4c] to-[#8a6121] text-stone-950 shadow-xl active:scale-95 touch-none"
                >
                  <SwordEmblem style={{ width: Math.round(attackSize * 0.34), height: Math.round(attackSize * 0.34) }} />
                  <span className="font-display text-[10px] font-extrabold leading-none">SERANG</span>
                </button>
              </div>
            </div>
          )}

          {/* Ornate Beveled Antique Gold CTA Button matching Reference 1 */}
          <button
            type="button"
            onClick={() => { soundEngine.playSfx('click'); onOpenRoom(); }}
            className="df-frame-gold group relative flex flex-col items-center justify-center rounded-sm px-6 sm:px-8 py-2.5 sm:py-3 text-center transition hover:brightness-110 active:scale-[0.98]"
          >
            <div className="flex items-center gap-2 font-display text-xs sm:text-sm font-black tracking-[0.12em] text-[#fef3c7] drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] uppercase">
              <Swords className="h-4 w-4 text-[#fde68a]" />
              <span>
                {currentRoom
                  ? `ROOM ${currentRoom.room_code} (${roomPlayers.length}/${currentRoom.max_players})`
                  : 'START EXPEDITION (SQUAD)'}
              </span>
            </div>
            <div className="mt-0.5 font-mono-num text-[10px] font-bold tracking-wider text-amber-100/90 uppercase">
              RECOMMENDED GEAR SCORE: {recGs.toLocaleString()}
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
