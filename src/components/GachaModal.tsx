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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col rounded-xl border border-purple-500/40 bg-[#0d101b] shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-lg font-bold text-purple-300">Altar Mystic Gacha</h2>
            <div className="flex items-center gap-3 text-xs font-mono-num">
              <span className="text-purple-300">{profile.summon_tickets} Summon Ticket</span>
              <span className="text-stone-600">·</span>
              <span className="text-amber-300">{profile.gold.toLocaleString()} Gold</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-12 gap-5 overflow-y-auto p-5">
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
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#05060b]/95 p-5 overflow-hidden">
          {/* Ambient radial glow matching highest rarity */}
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              background: `radial-gradient(circle at center, ${aura.glowRgba.replace(/0\.\d+/, phase === 'burst' ? '0.65' : '0.26')}, transparent 62%)`,
            }}
          />

          {/* Phase 1 & 2: Ancient Stone Chest Anticipation & Explosion Burst */}
          {(phase === 'chest' || phase === 'burst') && (
            <div className="relative flex flex-col items-center justify-center">
              {/* Legendary lightning arcs */}
              {highestRarity === 'Legendary' && (
                <svg
                  viewBox="0 0 320 260"
                  className="pointer-events-none absolute -inset-24 h-80 w-96 animate-lightning-flash"
                >
                  <path d="M55 25 L88 82 L68 90 L110 150" stroke="#fde047" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                  <path d="M265 20 L225 78 L246 86 L206 146" stroke="#fbbf24" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                  <path d="M160 6 L146 56 L172 64 L152 108" stroke="#fef08a" strokeWidth="4" fill="none" strokeLinecap="round" />
                </svg>
              )}

              {/* Rising light motes around chest */}
              <div className="pointer-events-none absolute inset-0">
                {Array.from({ length: 14 }).map((_, idx) => (
                  <span
                    key={idx}
                    style={{
                      left: `${12 + ((idx * 37) % 76)}%`,
                      bottom: `${18 + ((idx * 19) % 40)}%`,
                      animationDelay: `${(idx % 6) * 0.16}s`,
                    }}
                    className={`absolute h-2 w-2 rounded-full ${aura.particleBg} animate-mystic-particle shadow-[0_0_12px_currentColor]`}
                  />
                ))}
              </div>

              {/* Ancient Carved Stone Chest SVG */}
              <button
                type="button"
                onClick={() => phase === 'chest' && triggerChestBurst(highestRarity)}
                className={`relative cursor-pointer focus:outline-none ${phase === 'chest' ? 'animate-chest-shake' : 'scale-110 transition-transform duration-300'}`}
                title="Klik untuk langsung membuka peti"
              >
                <div
                  className="pointer-events-none absolute -inset-6 rounded-full blur-2xl"
                  style={{ background: aura.glowRgba, opacity: phase === 'burst' ? 0.95 : 0.45 }}
                />

                <svg viewBox="0 0 220 180" className="relative h-48 w-60 drop-shadow-[0_18px_35px_rgba(0,0,0,0.9)]">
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

                  {/* Base carved stone box */}
                  <path d="M28 84 L192 84 L184 156 Q182 166 172 166 L48 166 Q38 166 36 156 Z" fill="url(#stoneBody)" stroke="#64748b" strokeWidth="2.5" />
                  {/* Carved runes on stone */}
                  <path d="M56 112 L68 112 M62 104 L62 138 M152 112 L164 112 M158 104 L158 138" stroke={aura.seamColor} strokeWidth="2.2" opacity="0.65" />
                  {/* Metal reinforcing straps */}
                  <rect x="44" y="84" width="12" height="82" rx="2" fill="url(#goldTrim)" opacity="0.85" />
                  <rect x="164" y="84" width="12" height="82" rx="2" fill="url(#goldTrim)" opacity="0.85" />

                  {/* Glowing light beam bursting from lid seam */}
                  <ellipse
                    cx="110"
                    cy="84"
                    rx={phase === 'burst' ? 92 : 76}
                    ry={phase === 'burst' ? 22 : 9}
                    fill={aura.seamColor}
                    opacity={phase === 'burst' ? 1 : 0.9}
                  />

                  {/* Chest Lid (raises on burst) */}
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

                  {/* Center Mystic Lock Crest */}
                  <circle cx="110" cy="92" r="15" fill="#0f172a" stroke="url(#goldTrim)" strokeWidth="3.5" />
                  <polygon points="110,82 118,92 110,102 102,92" fill={aura.seamColor} />
                </svg>
              </button>

              {/* Flash burst */}
              {phase === 'burst' && (
                <div
                  className="pointer-events-none fixed inset-0 z-[65]"
                  style={{ background: `radial-gradient(circle, ${aura.seamColor} 0%, transparent 72%)`, opacity: 0.75 }}
                />
              )}

              <div className="mt-4 text-center">
                <div className={`font-display text-lg font-extrabold tracking-wide ${aura.badgeText}`}>
                  {phase === 'burst' ? 'Peti Mistis Terbuka!' : aura.label}
                </div>
                <p className="mt-1 text-xs text-stone-300">
                  {phase === 'chest' ? 'Klik peti untuk membuka seketika...' : 'Memanggil relik takdir...'}
                </p>
              </div>
            </div>
          )}

          {/* Phase 3: Sequential Card Reveal */}
          {phase === 'cards' && (
            <div className="relative z-10 flex w-full max-w-5xl flex-col items-center">
              <div className="mb-4 flex w-full items-center justify-between px-2">
                <div>
                  <h3 className="font-display text-xl font-extrabold text-amber-300">
                    Hasil Summon Mystic ({results.length}x)
                  </h3>
                  <p className="text-xs text-stone-300">
                    {allRevealed
                      ? 'Seluruh kartu telah terbuka dan masuk ke tas Anda.'
                      : 'Klik kartu satu per satu untuk membuka, atau tekan Buka Semua.'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {!allRevealed && (
                    <button
                      type="button"
                      onClick={revealAllCards}
                      className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 shadow-lg hover:bg-amber-400"
                    >
                      <Eye className="h-4 w-4" />
                      Lewati / Buka Semua
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPhase('idle')}
                    className="rounded-xl border border-stone-600 bg-stone-900 px-4 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-800"
                  >
                    {allRevealed ? 'Selesai' : 'Tutup'}
                  </button>
                </div>
              </div>

              <div
                className={`grid w-full gap-3 ${
                  results.length === 1 ? 'max-w-xs grid-cols-1' : 'grid-cols-2 sm:grid-cols-5'
                }`}
              >
                {results.map(({ item, isNew }, idx) => {
                  const opened = revealedIds.has(item.uid);
                  const rc = RARITY_COLORS[item.rarity];
                  const isHighRarity = item.rarity === 'Epic' || item.rarity === 'Legendary';

                  if (!opened) {
                    return (
                      <button
                        key={item.uid}
                        type="button"
                        onClick={() => revealCard(item.uid, item.rarity)}
                        style={{ animationDelay: `${idx * 45}ms` }}
                        className={`group relative flex min-h-[165px] flex-col items-center justify-center rounded-xl border-2 p-3 transition hover:-translate-y-1 ${
                          item.rarity === 'Legendary'
                            ? 'border-amber-400/90 bg-[#1c1507] shadow-[0_0_24px_rgba(251,191,36,0.45)]'
                            : item.rarity === 'Epic'
                            ? 'border-purple-400/80 bg-[#170f24] shadow-[0_0_18px_rgba(192,132,252,0.35)]'
                            : item.rarity === 'Rare'
                            ? 'border-sky-400/60 bg-[#0c1828]'
                            : 'border-stone-600 bg-[#121620]'
                        }`}
                      >
                        <Sparkles className={`h-7 w-7 mb-2 transition group-hover:scale-110 ${rc.text}`} />
                        <span className={`font-display text-xs font-bold ${rc.text}`}>{item.rarity}</span>
                        <span className="mt-1 text-[11px] text-stone-400">Klik untuk Buka</span>
                      </button>
                    );
                  }

                  return (
                    <div
                      key={item.uid}
                      className={`animate-card-reveal relative flex min-h-[165px] flex-col justify-between rounded-xl border-2 p-3 ${rc.border} ${rc.bg} ${
                        item.rarity === 'Legendary'
                          ? 'ring-2 ring-amber-300/75 shadow-[0_0_28px_rgba(251,191,36,0.5)]'
                          : item.rarity === 'Epic'
                          ? 'ring-1 ring-purple-400/70 shadow-[0_0_20px_rgba(168,85,247,0.4)]'
                          : ''
                      }`}
                    >
                      {isHighRarity && (
                        <div className="pointer-events-none absolute -top-2 -right-2 rounded-full bg-[#090c14] p-1 border border-amber-400/60">
                          <Zap className={`h-3.5 w-3.5 ${item.rarity === 'Legendary' ? 'text-amber-300' : 'text-purple-300'}`} />
                        </div>
                      )}

                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-[11px] font-extrabold uppercase ${rc.text}`}>
                            {item.rarity}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                              isNew
                                ? 'border border-emerald-400/50 bg-emerald-500/25 text-emerald-200'
                                : 'bg-stone-900/90 text-stone-400'
                            }`}
                          >
                            {isNew ? 'NEW!' : 'DUPLICATE'}
                          </span>
                        </div>
                        <div className="mt-1.5 text-sm font-bold leading-snug text-white">
                          {item.name}
                        </div>
                        <div className="mt-0.5 text-[10px] uppercase tracking-wide text-stone-400">
                          Tier {item.tier} · {item.slot}
                        </div>
                      </div>

                      <div className="mt-2 border-t border-white/10 pt-2">
                        <div className="text-[11px] font-mono-num text-stone-200">
                          ATK +{item.baseAtk} · DEF +{item.baseDef}
                        </div>
                        <div className="text-[11px] font-mono-num text-emerald-300">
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
