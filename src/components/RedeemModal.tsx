import { useState } from 'react';
import { Gift, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { redeemGiftCode } from '../services/playerService';
import type { PlayerProfile } from '../types/game';

interface RedeemModalProps {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onClose: () => void;
}

export function RedeemModal({ profile, onUpdateProfile, onClose }: RedeemModalProps) {
  const [codeInput, setCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLoading(true);
    const res = await redeemGiftCode(profile, codeInput);
    setLoading(false);
    if (res.error) {
      soundEngine.playSfx('hit');
      setFeedback({ ok: false, text: res.error });
      return;
    }
    if (res.updated && res.reward) {
      soundEngine.playSfx('legendary');
      onUpdateProfile(res.updated);
      setCodeInput('');
      setFeedback({
        ok: true,
        text: `Berhasil diklaim! +${res.reward.reward_gold.toLocaleString()} Gold${
          res.reward.reward_crystals ? `, +${res.reward.reward_crystals.toLocaleString()} Kristal` : ''
        }, +${res.reward.reward_tickets.toLocaleString()} Tiket Summon${
          res.reward.reward_title ? `, Title "${res.reward.reward_title}"` : ''
        }.`,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="df-frame w-full max-w-md rounded-sm shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#C8A96E]/35 bg-[#0a0c12] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-[#f0d48f]" />
            <h2 className="font-display text-base font-extrabold tracking-wider text-[#f3dfb0] uppercase">
              Klaim Kode Redeem
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onClose();
            }}
            className="rounded-sm p-1 text-stone-400 hover:bg-stone-800 hover:text-white"
            aria-label="Tutup Redeem"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs leading-relaxed text-stone-300">
            Tukarkan kode hadiah resmi <span className="text-[#e5c98b] font-semibold">Aetherfall</span> untuk memperoleh Gold, Kristal, Tiket Gacha, dan Gelar eksklusif. Setiap kode berlaku 1x per akun.
          </p>

          <div className="space-y-2">
            <label htmlFor="redeem-code-input" className="block text-[11px] font-semibold uppercase tracking-wider text-[#C8A96E]">
              Masukkan Kode Hadiah
            </label>
            <div className="flex gap-2">
              <input
                id="redeem-code-input"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Contoh: AETHERSTART"
                className="flex-1 rounded-sm border border-[#C8A96E]/45 bg-[#080a0f] px-3.5 py-2.5 text-sm font-mono-num uppercase tracking-wider text-white outline-none focus:border-[#f0d48f]"
              />
              <button
                type="submit"
                disabled={loading || !codeInput.trim()}
                className="df-frame-gold flex items-center gap-1.5 rounded-sm px-4 py-2.5 font-display text-xs font-black tracking-wider text-[#fef3c7] uppercase hover:brightness-110 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {loading ? 'Cek...' : 'Klaim'}
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-sm border px-3.5 py-2.5 text-xs ${
                feedback.ok
                  ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200'
                  : 'border-rose-500/50 bg-rose-950/60 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {profile.claimed_codes.length > 0 && (
            <div className="rounded-sm border border-stone-800 bg-[#090b10] px-3 py-2 text-[11px] text-stone-400">
              <span className="text-stone-500">Sudah diklaim: </span>
              <span className="font-mono-num text-[#e5c98b]">{profile.claimed_codes.join(', ')}</span>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
