import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Sparkles, Ticket, Coins, Zap, Eye } from 'lucide-react';
import {
  ELEMENT_META,
  GACHA_ARMOR_RELIC_POOL,
  GACHA_WEAPON_POOL,
  RARITY_COLORS,
  makeGearItemFromTemplate,
} from '../data/gameData';
import { normalizeDailyQuests } from '../services/playerService';
import { soundEngine } from '../audio/soundEngine';
import type { GearTemplate } from '../data/gameData';
import type { InventoryGearItem, PlayerProfile, Rarity } from '../types/game';

interface GachaModalProps {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onClose: () => void;
}

interface PulledEntry {
  item: InventoryGearItem;
  isNew: boolean;
}

type SummonPhase = 'idle' | 'chest' | 'burst' | 'cards';

const RARITY_RANK: Record<Rarity, number> = {
  Common: 1,
  Rare: 2,
  Epic: 3,
  Legendary: 4,
};

const CHEST_AURA_STYLE: Record<
  Rarity,
  {
    label: string;
    seamColor: string;
    glowRgba: string;
    particleBg: string;
    badgeText: string;
  }
> = {
  Common: {
    label: 'Cahaya Mistis Putih',
    seamColor: '#f3f4f6',
    glowRgba: 'rgba(229, 231, 235, 0.72)',
    particleBg: 'bg-stone-200',
    badgeText: 'text-stone-200',
  },
  Rare: {
    label: 'Pancaran Aether Biru',
    seamColor: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.88)',
    particleBg: 'bg-sky-400',
    badgeText: 'text-sky-300',
  },
  Epic: {
    label: 'Gelombang Abyssal Ungu',
    seamColor: '#c084fc',
    glowRgba: 'rgba(192, 132, 252, 0.92)',
    particleBg: 'bg-purple-400',
    badgeText: 'text-purple-300',
  },
  Legendary: {
    label: 'Anugerah Mahkota Emas!',
    seamColor: '#fde047',
    glowRgba: 'rgba(251, 191, 36, 0.98)',
    particleBg: 'bg-amber-300',
    badgeText: 'text-amber-300',
  },
};

export function GachaModal({ profile, onUpdateProfile, onClose }: GachaModalProps) {
  const [banner, setBanner] = useState<'weapon' | 'armor'>('weapon');
  const [results, setResults] = useState<PulledEntry[]>([]);
  const [phase, setPhase] = useState<SummonPhase>('idle');
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const epicPity = banner === 'weapon' ? profile.meta.weaponPityEpic : profile.meta.armorPityEpic;
  const legPity = banner === 'weapon' ? profile.meta.weaponPityLegendary : profile.meta.armorPityLegendary;

  const highestRarity: Rarity = useMemo(() => {
    let best: Rarity = 'Common';
    for (const r of results) {
      if (RARITY_RANK[r.item.rarity] > RARITY_RANK[best]) {
        best = r.item.rarity;
      }
    }
    return best;
  }, [results]);

  const rollRarity = (curEpicPity: number, curLegPity: number): Rarity => {
    if (curLegPity >= 39) return 'Legendary';
    if (curEpicPity >= 9) return 'Epic';
    const r = Math.random();
    if (r < 0.032) return 'Legendary';
    if (r < 0.16) return 'Epic';
    if (r < 0.48) return 'Rare';
    return 'Common';
  };

  const pickTemplate = (pool: GearTemplate[], rarity: Rarity): GearTemplate => {
    const filtered = pool.filter((p) => p.rarity === rarity);
    if (filtered.length > 0) return filtered[Math.floor(Math.random() * filtered.length)];
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const triggerChestBurst = (topRarity: Rarity) => {
    clearTimers();
    setPhase('burst');
    soundEngine.playSfx(topRarity === 'Legendary' ? 'legendary' : 'gacha');
    const t = window.setTimeout(() => {
      setPhase('cards');
    }, 360);
    timersRef.current.push(t);
  };

  const handlePull = (count: 1 | 10, currency: 'ticket' | 'gold') => {
    setError(null);
    const ticketCost = count;
    const goldCost = count === 1 ? 1000 : 9000;

    if (currency === 'ticket' && profile.summon_tickets < ticketCost) {
      setError(`Summon Ticket tidak cukup (butuh ${ticketCost} tiket).`);
      return;
    }
    if (currency === 'gold' && profile.gold < goldCost) {
      setError(`Gold tidak cukup (butuh ${goldCost.toLocaleString()} Gold).`);
      return;
    }

    const pool = banner === 'weapon' ? GACHA_WEAPON_POOL : GACHA_ARMOR_RELIC_POOL;
    let nextEpicPity = epicPity;
    let nextLegPity = legPity;
    const ownedTemplates = new Set(profile.gearItems.map((g) => g.templateId));
    const pulledEntries: PulledEntry[] = [];
    const pulledItems: InventoryGearItem[] = [];
    let gotLegendary = false;
    let topRarity: Rarity = 'Common';

    for (let i = 0; i < count; i++) {
      const rarity = rollRarity(nextEpicPity, nextLegPity);
      if (RARITY_RANK[rarity] > RARITY_RANK[topRarity]) topRarity = rarity;

      if (rarity === 'Legendary') {
        gotLegendary = true;
        nextLegPity = 0;
        nextEpicPity = 0;
      } else if (rarity === 'Epic') {
        nextEpicPity = 0;
        nextLegPity += 1;
      } else {
        nextEpicPity += 1;
        nextLegPity += 1;
      }

      const item = makeGearItemFromTemplate(pickTemplate(pool, rarity), 0);
      const isNew = !ownedTemplates.has(item.templateId);
      ownedTemplates.add(item.templateId);
      pulledItems.push(item);
      pulledEntries.push({ item, isNew });
    }

    const nextTitles = [...profile.unlocked_titles];
    if (gotLegendary && !nextTitles.includes('Legendary Collector')) {
      nextTitles.push('Legendary Collector');
    }

    const currentDaily = normalizeDailyQuests(profile.meta.dailyQuests);

    onUpdateProfile({
      ...profile,
      gold: currency === 'gold' ? profile.gold - goldCost : profile.gold,
      summon_tickets: currency === 'ticket' ? profile.summon_tickets - ticketCost : profile.summon_tickets,
      unlocked_titles: nextTitles,
      gearItems: [...pulledItems, ...profile.gearItems],
      meta: {
        ...profile.meta,
        weaponPityEpic: banner === 'weapon' ? nextEpicPity : profile.meta.weaponPityEpic,
        weaponPityLegendary: banner === 'weapon' ? nextLegPity : profile.meta.weaponPityLegendary,
        armorPityEpic: banner === 'armor' ? nextEpicPity : profile.meta.armorPityEpic,
        armorPityLegendary: banner === 'armor' ? nextLegPity : profile.meta.armorPityLegendary,
        dailyQuests: {
          ...currentDaily,
          gachaPulls: currentDaily.gachaPulls + count,
        },
      },
    });

    clearTimers();
    setResults(pulledEntries);
    setRevealedIds(new Set());
    setPhase('chest');
    soundEngine.playSfx('chestRiser');

    const burstTimer = window.setTimeout(() => {
      triggerChestBurst(topRarity);
    }, 1480);
    timersRef.current.push(burstTimer);
  };

  const revealCard = (uid: string, rarity: Rarity) => {
    setRevealedIds((prev) => {
      if (prev.has(uid)) return prev;
      const next = new Set(prev);
      next.add(uid);
      soundEngine.playSfx(rarity === 'Legendary' ? 'legendary' : rarity === 'Epic' ? 'magic' : 'click');
      return next;
    });
  };

  const revealAllCards = () => {
    soundEngine.playSfx(highestRarity === 'Legendary' ? 'legendary' : 'click');
    setRevealedIds(new Set(results.map((r) => r.item.uid)));
  };

  const allRevealed = results.length > 0 && revealedIds.size >= results.length;
  const aura = CHEST_AURA_STYLE[highestRarity];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-purple-500/40 bg-[#0d101b] shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-3.5 py-2 sm:px-5 sm:py-3">
          <div className="flex items-center gap-3 sm:gap-4">
            <h2 className="font-display text-sm sm:text-lg font-bold text-purple-300">Altar Mystic Gacha</h2>
            <div className="flex items-center gap-2 sm:gap-3 text-[11px] sm:text-xs font-mono-num">
              <span className="text-purple-300">{profile.summon_tickets} Summon Ticket</span>
              <span className="text-stone-600">·</span>
              <span className="text-amber-300">{profile.gold.toLocaleString()} Gold</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-800 hover:text-white"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        <div className="grid grid-cols-12 gap-3 sm:gap-5 overflow-y-auto p-3 sm:p-5">
          {/* Left Banner Controls */}
          <div className="col-span-5 space-y-4">
            <div className="flex gap-1.5 rounded-lg bg-[#141928] p-1">
              <button
                type="button"
                onClick={() => {
                  setBanner('weapon');
                  setResults([]);
                }}
                className={`flex-1 rounded-md py-2 text-xs font-semibold transition ${
                  banner === 'weapon' ? 'bg-purple-600 text-white' : 'text-stone-300 hover:text-white'
                }`}
              >
                Weapon Summon
              </button>
              <button
                type="button"
                onClick={() => {
                  setBanner('armor');
                  setResults([]);
                }}
                className={`flex-1 rounded-md py-2 text-xs font-semibold transition ${
                  banner === 'armor' ? 'bg-purple-600 text-white' : 'text-stone-300 hover:text-white'
                }`}
              >
                Armor &amp; Relic Summon
              </button>
            </div>

            <div className="rounded-xl border border-purple-500/30 bg-[#121626] p-4">
              <h3 className="font-display text-base font-bold text-amber-300">
                {banner === 'weapon' ? 'Summon Senjata Legendaris' : 'Summon Zirah & Relik Kerajaan'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-300">
                {banner === 'weapon'
                  ? 'Dapatkan Excalibur of the Fallen Crown, Eclipse Soulblade, dan senjata Epic/Legendary dengan aura bercahaya di 3D.'
                  : 'Dapatkan Crownborn Imperial Aegis dan Signet of the Sun King untuk pertahanan serta bonus stat masif.'}
              </p>
              <div className="mt-3 space-y-1 text-xs font-mono-num text-stone-300">
                <div>Pity Epic (10x): <span className="text-purple-300 font-bold">{epicPity} / 10</span></div>
                <div>Pity Legendary (40x): <span className="text-amber-300 font-bold">{legPity} / 40</span></div>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePull(1, 'ticket')}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-purple-400/50 bg-purple-600/30 px-3 py-2.5 text-xs font-bold text-purple-100 hover:bg-purple-600/50"
                >
                  <Ticket className="h-4 w-4" />
                  1x (1 Tiket)
                </button>
                <button
                  type="button"
                  onClick={() => handlePull(10, 'ticket')}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-purple-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-purple-500"
                >
                  <Sparkles className="h-4 w-4" />
                  10x (10 Tiket)
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePull(1, 'gold')}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-900/50 font-mono-num"
                >
                  <Coins className="h-4 w-4" />
                  1x (1.000 G)
                </button>
                <button
                  type="button"
                  onClick={() => handlePull(10, 'gold')}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2.5 text-xs font-bold text-stone-950 hover:bg-amber-400 font-mono-num"
                >
                  <Sparkles className="h-4 w-4" />
                  10x (9.000 G)
                </button>
              </div>
            </div>
          </div>

          {/* Right Summon Results Summary */}
          <div className="col-span-7 flex flex-col rounded-xl border border-stone-800 bg-[#090c14] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-3">
              Hasil Pemanggilan Mystic
            </h3>
            {results.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center text-stone-500">
                <Sparkles className="h-10 w-10 mb-2 text-purple-400/50" />
                <p className="text-sm">Pilih 1x atau 10x Summon untuk memanggil gear mistis.</p>
                <p className="text-xs mt-1">Semua item langsung tersimpan ke Inventaris &amp; Cloud.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {results.map(({ item, isNew }) => {
                  const rc = RARITY_COLORS[item.rarity];
                  return (
                    <div
                      key={item.uid}
                      className={`rounded-lg border p-3 ${rc.border} ${rc.bg}`}
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-bold ${rc.text}`}>{item.rarity}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                              isNew ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40' : 'bg-stone-800 text-stone-400'
                            }`}
                          >
                            {isNew ? 'NEW!' : 'DUPLICATE'}
                          </span>
                        </div>
                        <span className="text-stone-400">Tier {item.tier} · {item.slot}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-white">{item.name}</span>
                        {item.element && (
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                              ELEMENT_META[item.element].border
                            } ${ELEMENT_META[item.element].bg} ${ELEMENT_META[item.element].text}`}
                          >
                            {item.element}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs font-mono-num text-stone-300">
                        ATK +{item.baseAtk} · DEF +{item.baseDef} · HP +{item.baseHp}
                      </div>
                      {item.passiveDesc && (
                        <div className="mt-1 text-xs text-amber-200">{item.passiveDesc}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cinematic Mystic Chest Summon Overlay */}
      {phase !== 'idle' && (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#05060b] p-2 sm:p-4 overflow-y-auto">
          {/* Lightweight ambient radial tint (no heavy blur filter) */}
          {phase !== 'cards' && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at center, ${aura.glowRgba.replace(/0\.\d+/, phase === 'burst' ? '0.52' : '0.22')}, transparent 60%)`,
              }}
            />
          )}

          {/* Phase 1 & 2: Ancient Stone Chest Anticipation & Explosion Burst */}
          {(phase === 'chest' || phase === 'burst') && (
            <div className="relative flex flex-col items-center justify-center">
              {highestRarity === 'Legendary' && (
                <svg
                  viewBox="0 0 320 260"
                  className="pointer-events-none absolute -inset-16 sm:-inset-24 h-64 w-72 sm:h-80 sm:w-96 animate-lightning-flash"
                >
                  <path d="M55 25 L88 82 L68 90 L110 150" stroke="#fde047" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                  <path d="M265 20 L225 78 L246 86 L206 146" stroke="#fbbf24" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                  <path d="M160 6 L146 56 L172 64 L152 108" stroke="#fef08a" strokeWidth="4" fill="none" strokeLinecap="round" />
                </svg>
              )}

              <div className="pointer-events-none absolute inset-0">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <span
                    key={idx}
                    style={{
                      left: `${16 + ((idx * 37) % 68)}%`,
                      bottom: `${18 + ((idx * 19) % 40)}%`,
                      animationDelay: `${(idx % 4) * 0.2}s`,
                    }}
                    className={`absolute h-1.5 w-1.5 rounded-full ${aura.particleBg} animate-mystic-particle`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => phase === 'chest' && triggerChestBurst(highestRarity)}
                className={`relative cursor-pointer focus:outline-none ${phase === 'chest' ? 'animate-chest-shake' : 'scale-110 transition-transform duration-300'}`}
                title="Klik untuk langsung membuka peti"
              >
                <svg viewBox="0 0 220 180" className="relative h-36 w-44 sm:h-48 sm:w-60">
                  <defs>
                    <linearGradient id="stoneBody" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b4254" />
                      <stop offset="100%" stopColor="#1b1f2b" />
                    </linearGradient>
                    <linearGradient id="goldTrim" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" />
                      <stop offset="50%" stopColor="#fef08a" />
                      <stop offset="100%" stopColor="#b45309" />
                    </linearGradient>
                  </defs>

                  <path d="M28 84 L192 84 L184 156 Q182 166 172 166 L48 166 Q38 166 36 156 Z" fill="url(#stoneBody)" stroke="#64748b" strokeWidth="2.5" />
                  <path d="M56 112 L68 112 M62 104 L62 138 M152 112 L164 112 M158 104 L158 138" stroke={aura.seamColor} strokeWidth="2.2" opacity="0.65" />
                  <rect x="44" y="84" width="12" height="82" rx="2" fill="url(#goldTrim)" opacity="0.85" />
                  <rect x="164" y="84" width="12" height="82" rx="2" fill="url(#goldTrim)" opacity="0.85" />

                  <ellipse
                    cx="110"
                    cy="84"
                    rx={phase === 'burst' ? 92 : 76}
                    ry={phase === 'burst' ? 22 : 9}
                    fill={aura.seamColor}
                    opacity={phase === 'burst' ? 1 : 0.9}
                  />

                  <g transform={phase === 'burst' ? 'translate(0,-34) rotate(-14 40 80)' : 'translate(0,0)'}>
                    <path
                      d="M24 82 C26 40, 56 26, 110 26 C164 26, 194 40, 196 82 Z"
                      fill="url(#stoneBody)"
                      stroke="#94a3b8"
                      strokeWidth="2.5"
                    />
                    <path d="M44 34 L56 82 M176 34 L164 82" stroke="url(#goldTrim)" strokeWidth="10" strokeLinecap="round" opacity="0.9" />
                    <path d="M96 32 L124 32 L118 82 L102 82 Z" fill="url(#goldTrim)" />
                  </g>

                  <circle cx="110" cy="92" r="15" fill="#0f172a" stroke="url(#goldTrim)" strokeWidth="3.5" />
                  <polygon points="110,82 118,92 110,102 102,92" fill={aura.seamColor} />
                </svg>
              </button>

              {phase === 'burst' && (
                <div
                  className="pointer-events-none fixed inset-0 z-[65]"
                  style={{ background: `radial-gradient(circle, ${aura.seamColor} 0%, transparent 72%)`, opacity: 0.7 }}
                />
              )}

              <div className="mt-2 sm:mt-4 text-center">
                <div className={`font-display text-base sm:text-lg font-extrabold tracking-wide ${aura.badgeText}`}>
                  {phase === 'burst' ? 'Peti Mistis Terbuka!' : aura.label}
                </div>
                <p className="mt-0.5 text-[11px] sm:text-xs text-stone-300">
                  {phase === 'chest' ? 'Klik peti untuk membuka seketika...' : 'Memanggil relik takdir...'}
                </p>
              </div>
            </div>
          )}

          {/* Phase 3: Compact 5x2 Sequential Card Reveal (Fits Mobile Landscape Without Clipping) */}
          {phase === 'cards' && (
            <div className="relative z-10 my-auto flex w-full max-w-4xl flex-col items-center">
              <div className="mb-1.5 sm:mb-2.5 flex w-full items-center justify-between gap-2 px-1">
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-lg font-extrabold leading-tight text-amber-300">
                    Hasil Summon Mystic ({results.length}x)
                  </h3>
                  <p className="truncate text-[10px] sm:text-xs leading-tight text-stone-300">
                    {allRevealed
                      ? 'Semua item telah masuk ke inventaris Anda.'
                      : 'Klik kartu untuk membuka, atau tekan Buka Semua.'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  {!allRevealed && (
                    <button
                      type="button"
                      onClick={revealAllCards}
                      className="flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs font-bold text-stone-950 hover:bg-amber-400"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Buka Semua
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPhase('idle')}
                    className="rounded-lg border border-stone-600 bg-stone-900 px-2.5 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-stone-200 hover:bg-stone-800"
                  >
                    {allRevealed ? 'Selesai' : 'Tutup'}
                  </button>
                </div>
              </div>

              <div
                className={`grid w-full gap-1.5 sm:gap-2.5 ${
                  results.length === 1 ? 'max-w-[210px] grid-cols-1' : 'grid-cols-2 min-[460px]:grid-cols-5'
                }`}
              >
                {results.map(({ item, isNew }) => {
                  const opened = revealedIds.has(item.uid);
                  const rc = RARITY_COLORS[item.rarity];
                  const isHighRarity = item.rarity === 'Epic' || item.rarity === 'Legendary';

                  if (!opened) {
                    return (
                      <button
                        key={item.uid}
                        type="button"
                        onClick={() => revealCard(item.uid, item.rarity)}
                        className={`group relative flex min-h-[88px] sm:min-h-[120px] flex-col items-center justify-center rounded-lg sm:rounded-xl border-2 p-1.5 sm:p-2.5 transition-transform hover:-translate-y-0.5 ${
                          item.rarity === 'Legendary'
                            ? 'border-amber-400 bg-[#1c1507]'
                            : item.rarity === 'Epic'
                            ? 'border-purple-400 bg-[#170f24]'
                            : item.rarity === 'Rare'
                            ? 'border-sky-400/75 bg-[#0c1828]'
                            : 'border-stone-600 bg-[#121620]'
                        }`}
                      >
                        <Sparkles className={`mb-1 h-4 w-4 sm:h-6 sm:w-6 transition-transform group-hover:scale-110 ${rc.text}`} />
                        <span className={`font-display text-[10px] sm:text-xs font-bold leading-tight ${rc.text}`}>
                          {item.rarity}
                        </span>
                        <span className="mt-0.5 text-[9px] sm:text-[10px] leading-tight text-stone-400">
                          Klik Buka
                        </span>
                      </button>
                    );
                  }

                  return (
                    <div
                      key={item.uid}
                      className={`animate-card-reveal relative flex min-h-[88px] sm:min-h-[120px] flex-col justify-between rounded-lg sm:rounded-xl border-2 p-1.5 sm:p-2.5 ${rc.border} ${rc.bg} ${
                        item.rarity === 'Legendary'
                          ? 'border-amber-300'
                          : item.rarity === 'Epic'
                          ? 'border-purple-400'
                          : ''
                      }`}
                    >
                      {isHighRarity && (
                        <div className="pointer-events-none absolute -top-1.5 -right-1.5 rounded-full border border-amber-400/70 bg-[#090c14] p-0.5">
                          <Zap className={`h-2.5 w-2.5 sm:h-3 sm:w-3 ${item.rarity === 'Legendary' ? 'text-amber-300' : 'text-purple-300'}`} />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className={`truncate text-[9px] sm:text-[11px] font-extrabold uppercase ${rc.text}`}>
                            {item.rarity}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1 py-0.5 text-[8px] sm:text-[9px] font-extrabold uppercase ${
                              isNew
                                ? 'border border-emerald-400/50 bg-emerald-500/25 text-emerald-200'
                                : 'bg-stone-900/90 text-stone-400'
                            }`}
                          >
                            {isNew ? 'NEW!' : 'DUPE'}
                          </span>
                        </div>
                        <div className="mt-0.5 sm:mt-1 line-clamp-2 text-[10px] sm:text-xs font-bold leading-tight text-white">
                          {item.name}
                        </div>
                        <div className="mt-0.5 truncate text-[8px] sm:text-[10px] uppercase tracking-tight text-stone-400">
                          T{item.tier} · {item.slot}
                        </div>
                      </div>

                      <div className="mt-1 border-t border-white/10 pt-1">
                        <div className="truncate text-[9px] sm:text-[10px] font-mono-num leading-tight text-stone-200">
                          ATK +{item.baseAtk} · DEF +{item.baseDef}
                        </div>
                        <div className="truncate text-[9px] sm:text-[10px] font-mono-num leading-tight text-emerald-300">
                          HP +{item.baseHp}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
