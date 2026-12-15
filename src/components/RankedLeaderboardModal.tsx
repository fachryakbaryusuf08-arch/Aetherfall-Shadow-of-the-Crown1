import { useEffect, useState } from 'react';
import { Crown, RefreshCw, Shield, Trophy, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { RANK_TIERS, getRankTierMeta } from '../data/gameData';
import { fetchRankedLeaderboard } from '../services/playerService';
import type { PlayerProfile, RankedLeaderboardEntry } from '../types/game';
import { ClassEmblem, RankTierEmblem } from './FantasyIcons';

interface RankedLeaderboardModalProps {
  profile: PlayerProfile;
  onClose: () => void;
}

export function RankedLeaderboardModal({ profile, onClose }: RankedLeaderboardModalProps) {
  const [entries, setEntries] = useState<RankedLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadBoard = async () => {
    setLoading(true);
    const list = await fetchRankedLeaderboard(profile);
    setEntries(list);
    setLoading(false);
  };

  useEffect(() => {
    loadBoard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.username, profile.meta.rankedRp, profile.meta.rankedHighestStage]);

  const myRp = profile.meta.rankedRp ?? 0;
  const myTier = profile.meta.rankedTier || 'Bronze';
  const myTierMeta = getRankTierMeta(myTier);
  const myStage = profile.meta.rankedHighestStage ?? 0;
  const myRankPos = entries.findIndex((e) => e.username === profile.username) + 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 sm:p-4">
      <div className="df-frame flex max-h-[88vh] w-full max-w-4xl flex-col rounded-sm overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#C8A96E]/35 bg-[#090b10] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-[#f0d48f]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold tracking-wider text-[#f3dfb0] uppercase">
                Papan Peringkat Ranked Season I
              </h2>
              <p className="text-[11px] text-stone-400">
                Taklukkan Stage 1–10 Mode Ranked untuk mengumpulkan Rank Points (RP) &amp; naik Tier.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                loadBoard();
              }}
              className="df-frame flex h-8 w-8 items-center justify-center rounded-sm text-stone-300 hover:border-[#f0d48f] hover:text-amber-200"
              title="Muat Ulang Peringkat"
              aria-label="Muat Ulang"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playSfx('click');
                onClose();
              }}
              className="rounded-sm p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
              aria-label="Tutup Leaderboard"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* My Rank Summary Banner + Tier Milestones */}
        <div className="border-b border-[#C8A96E]/25 bg-[#0d1018] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`flex h-11 w-11 items-center justify-center rounded-sm border ${myTierMeta.border} ${myTierMeta.bg}`}>
              <RankTierEmblem tier={myTier} className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-extrabold text-stone-100">
                  {profile.display_name}
                </span>
                <span className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-bold uppercase ${myTierMeta.border} ${myTierMeta.bg} ${myTierMeta.text}`}>
                  {myTier}
                </span>
                {myRankPos > 0 && (
                  <span className="font-mono-num text-xs font-bold text-[#e5c98b]">
                    Peringkat #{myRankPos}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-3 text-xs font-mono-num text-stone-300">
                <span>
                  RP: <strong className="text-amber-300">{myRp.toLocaleString()}</strong>
                </span>
                <span>·</span>
                <span>
                  Stage Tertinggi: <strong className="text-cyan-300">{myStage}/10</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-1.5">
            {RANK_TIERS.map((rt) => (
              <div
                key={rt.tier}
                className={`flex items-center gap-1 rounded-sm border px-2 py-1 text-[10px] ${
                  rt.tier === myTier ? `${rt.border} ${rt.bg} ${rt.text} font-bold` : 'border-stone-800 bg-[#080a0f] text-stone-400'
                }`}
              >
                <RankTierEmblem tier={rt.tier} className="h-3.5 w-3.5" />
                <span>{rt.tier}</span>
                <span className="font-mono-num text-[9px] opacity-75">{rt.minRp}+</span>
              </div>
            ))}
          </div>
        </div>

        {/* Leaderboard Table */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="py-12 text-center text-xs text-stone-400">
              Menyelaraskan peringkat pahlawan Aetherfall dari Cloud...
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center text-xs text-stone-400">
              Belum ada catatan Ranked. Jadilah yang pertama menaklukkan Stage 1–10!
            </div>
          ) : (
            entries.map((entry, idx) => {
              const rank = idx + 1;
              const isMe = entry.username === profile.username;
              const tMeta = getRankTierMeta(entry.ranked_tier);
              return (
                <div
                  key={entry.username}
                  className={`flex items-center justify-between gap-3 rounded-sm border px-3.5 py-2.5 transition ${
                    isMe
                      ? 'border-[#f0d48f] bg-amber-950/35 shadow-[0_0_16px_rgba(200,169,110,0.18)]'
                      : rank === 1
                      ? 'border-amber-500/50 bg-[#17120b]/90'
                      : rank === 2
                      ? 'border-slate-400/40 bg-[#11151e]/90'
                      : rank === 3
                      ? 'border-amber-700/45 bg-[#14100d]/90'
                      : 'border-stone-800 bg-[#0b0e16]/90'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center font-mono-num text-sm font-black">
                      {rank === 1 ? (
                        <Crown className="h-5 w-5 text-amber-300" />
                      ) : rank === 2 ? (
                        <span className="text-slate-200">#2</span>
                      ) : rank === 3 ? (
                        <span className="text-amber-500">#3</span>
                      ) : (
                        <span className="text-stone-400">#{rank}</span>
                      )}
                    </div>

                    <img
                      src={entry.avatar_url}
                      alt={entry.display_name}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 shrink-0 rounded-sm border border-[#C8A96E]/55 object-cover bg-stone-950"
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-xs sm:text-sm font-bold text-stone-100 truncate">
                          {entry.display_name}
                        </span>
                        {isMe && (
                          <span className="rounded-sm bg-amber-500/25 border border-amber-400/50 px-1 text-[9px] font-bold text-amber-200">
                            KAMU
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-400">
                        <span className="flex items-center gap-1 text-stone-300">
                          <ClassEmblem classType={entry.active_class} className="h-3 w-3" />
                          {entry.active_class}
                        </span>
                        <span>·</span>
                        <span className="font-mono-num">Lv.{entry.level}</span>
                        <span>·</span>
                        <span className="font-mono-num text-[#e5c98b] flex items-center gap-0.5">
                          <Shield className="h-2.5 w-2.5" />
                          GS {entry.gear_score.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="hidden sm:block text-right font-mono-num">
                      <div className="text-[10px] text-stone-400 uppercase">Max Stage</div>
                      <div className="text-xs font-bold text-cyan-300">{entry.highest_stage}/10</div>
                    </div>

                    <div className={`flex items-center gap-1.5 rounded-sm border px-2.5 py-1 ${tMeta.border} ${tMeta.bg}`}>
                      <RankTierEmblem tier={entry.ranked_tier} className="h-4 w-4" />
                      <div className="text-right font-mono-num leading-tight">
                        <div className={`text-[10px] font-extrabold uppercase ${tMeta.text}`}>
                          {entry.ranked_tier}
                        </div>
                        <div className="text-xs font-black text-white">
                          {entry.ranked_rp.toLocaleString()} RP
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
