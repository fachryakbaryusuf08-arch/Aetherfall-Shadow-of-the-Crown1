import { useEffect, useState } from 'react';
import { X, ScrollText, Clock, Coins, Ticket, CheckCircle2, Sparkles } from 'lucide-react';
import { DAILY_QUEST_DEFINITIONS } from '../data/gameData';
import { getTodayDateKey, normalizeDailyQuests } from '../services/playerService';
import { soundEngine } from '../audio/soundEngine';
import type { DailyQuestKey, PlayerProfile } from '../types/game';

interface DailyQuestModalProps {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onClose: () => void;
}

function getCountdownToMidnight(): string {
  const now = new Date();
  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((nextMidnight.getTime() - now.getTime()) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export function DailyQuestModal({ profile, onUpdateProfile, onClose }: DailyQuestModalProps) {
  const [countdown, setCountdown] = useState<string>(() => getCountdownToMidnight());
  const daily = normalizeDailyQuests(profile.meta.dailyQuests);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getCountdownToMidnight());
      const today = getTodayDateKey();
      if (profile.meta.dailyQuests && profile.meta.dailyQuests.dateKey !== today) {
        onUpdateProfile({
          ...profile,
          meta: {
            ...profile.meta,
            dailyQuests: normalizeDailyQuests(profile.meta.dailyQuests),
          },
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [profile, onUpdateProfile]);

  const handleClaim = (key: DailyQuestKey, rewardGold: number, rewardTickets: number) => {
    const current = normalizeDailyQuests(profile.meta.dailyQuests);
    const def = DAILY_QUEST_DEFINITIONS.find((d) => d.key === key);
    if (!def) return;
    if (current[key] < def.target || current.claimed[key]) return;

    soundEngine.playSfx(rewardTickets > 0 ? 'legendary' : 'coin');
    onUpdateProfile({
      ...profile,
      gold: profile.gold + rewardGold,
      summon_tickets: profile.summon_tickets + rewardTickets,
      meta: {
        ...profile.meta,
        questsCleared: profile.meta.questsCleared + 1,
        dailyQuests: {
          ...current,
          claimed: {
            ...current.claimed,
            [key]: true,
          },
        },
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl border border-amber-500/40 bg-[#0d111b] shadow-2xl">
        {/* Header with Reset Countdown */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <ScrollText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-amber-300">Misi Harian Petualang</h2>
              <p className="text-xs text-stone-400">
                Selesaikan tugas harian untuk meraih Gold &amp; Tiket Summon gratis.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-[#131826] px-3 py-1.5 text-xs">
              <Clock className="h-3.5 w-3.5 text-amber-300" />
              <span className="text-stone-300">Reset:</span>
              <span className="font-mono-num font-bold text-amber-300">{countdown}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Quest List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {DAILY_QUEST_DEFINITIONS.map((quest) => {
            const rawProgress = daily[quest.key];
            const clamped = Math.min(quest.target, rawProgress);
            const pct = Math.round((clamped / quest.target) * 100);
            const isClaimed = daily.claimed[quest.key];
            const canClaim = clamped >= quest.target && !isClaimed;

            return (
              <div
                key={quest.key}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border p-4 transition ${
                  canClaim
                    ? 'border-amber-400/70 bg-[#17140d] shadow-[0_0_20px_rgba(245,158,11,0.16)]'
                    : isClaimed
                    ? 'border-emerald-500/30 bg-[#0c1513]'
                    : 'border-stone-800 bg-[#0a0e17]'
                }`}
              >
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-stone-100">{quest.title}</h3>
                      <p className="text-xs text-stone-400">{quest.description}</p>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-amber-300">
                      {clamped}/{quest.target}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-2 w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isClaimed
                          ? 'bg-emerald-500'
                          : canClaim
                          ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                          : 'bg-sky-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Reward Chips */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs font-mono-num">
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-950/40 px-2 py-0.5 text-amber-300">
                      <Coins className="h-3 w-3" />
                      +{quest.rewardGold.toLocaleString()} Gold
                    </span>
                    {quest.rewardTickets > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/30 bg-purple-950/40 px-2 py-0.5 text-purple-300">
                        <Ticket className="h-3 w-3" />
                        +{quest.rewardTickets} Tiket Summon
                      </span>
                    )}
                  </div>
                </div>

                {/* Action Button / Status */}
                <div className="flex shrink-0 items-center justify-end">
                  {isClaimed ? (
                    <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-2 text-xs font-bold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Selesai
                    </div>
                  ) : canClaim ? (
                    <button
                      type="button"
                      onClick={() => handleClaim(quest.key, quest.rewardGold, quest.rewardTickets)}
                      className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 px-5 py-2.5 text-xs font-extrabold text-stone-950 shadow-[0_0_16px_rgba(245,158,11,0.5)] transition hover:brightness-110 active:scale-95"
                    >
                      <Sparkles className="h-4 w-4" />
                      Klaim
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="rounded-xl border border-stone-700 bg-stone-900/70 px-4 py-2 text-xs font-semibold text-stone-500 cursor-not-allowed"
                    >
                      Belum Selesai
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
