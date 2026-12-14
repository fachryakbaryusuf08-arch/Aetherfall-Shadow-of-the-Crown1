import { useState } from 'react';
import { X, Upload, LogOut, KeyRound, Check } from 'lucide-react';
import { AVATAR_PRESETS, computePlayerCombatStats } from '../data/gameData';
import { saveLocalSession, updatePlayerPinAuthenticated } from '../services/playerService';
import type { PlayerProfile } from '../types/game';

interface ProfileModalProps {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onLogout: () => void;
  onClose: () => void;
}

export function ProfileModal({ profile, onUpdateProfile, onLogout, onClose }: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [bio, setBio] = useState(profile.bio);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [activeTitle, setActiveTitle] = useState(profile.active_title);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const stats = computePlayerCombatStats(profile);

  const handleUploadAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 128, 128);
        setAvatarUrl(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = () => {
    onUpdateProfile({
      ...profile,
      display_name: displayName.trim() || profile.username,
      bio: bio.slice(0, 100),
      avatar_url: avatarUrl,
      active_title: activeTitle,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    const res = await updatePlayerPinAuthenticated({
      playerId: profile.id,
      currentPin,
      newPin,
    });
    if (res.error) {
      setPinMsg(res.error);
    } else {
      saveLocalSession(profile.username, newPin);
      setPinMsg('PIN keamanan berhasil diubah.');
      setCurrentPin('');
      setNewPin('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl border border-stone-700 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-300">Profil &amp; Akun Petualang</h2>
            <p className="text-xs text-stone-400">@{profile.username} · Level {profile.level} · Gear Score {stats.gearScore}</p>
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
          {/* Left: Identity & Avatar */}
          <div className="col-span-7 space-y-4">
            <div className="flex items-center gap-4">
              <img
                src={avatarUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-xl border border-amber-500/40 object-cover bg-stone-900"
              />
              <div className="flex-1 space-y-1.5">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-800/80 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700">
                  <Upload className="h-3.5 w-3.5" />
                  Unggah Foto (Kompres Otomatis)
                  <input type="file" accept="image/*" onChange={handleUploadAvatar} className="hidden" />
                </label>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {AVATAR_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAvatarUrl(preset.url)}
                      className={`h-9 w-9 overflow-hidden rounded-lg border transition ${
                        avatarUrl === preset.url ? 'border-amber-400 ring-1 ring-amber-400' : 'border-stone-700 opacity-75 hover:opacity-100'
                      }`}
                      title={preset.label}
                    >
                      <img src={preset.url} alt={preset.label} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-300">Nama Tampilan</label>
                <input
                  type="text"
                  maxLength={24}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-stone-700 bg-[#080b11] px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-300">Gelar (Title)</label>
                <select
                  value={activeTitle}
                  onChange={(e) => setActiveTitle(e.target.value)}
                  className="w-full rounded-lg border border-stone-700 bg-[#080b11] px-3 py-2 text-sm text-amber-200 outline-none focus:border-amber-400"
                >
                  {profile.unlocked_titles.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-300">
                Bio Singkat ({bio.length}/100)
              </label>
              <textarea
                rows={2}
                maxLength={100}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full resize-none rounded-lg border border-stone-700 bg-[#080b11] px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleSaveProfile}
                className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400"
              >
                <Check className="h-4 w-4" />
                {savedNotice ? 'Profil Tersimpan!' : 'Simpan Profil'}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/40 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout / Keluar Akun
              </button>
            </div>
          </div>

          {/* Right: Public Stats & Change PIN */}
          <div className="col-span-5 space-y-4 border-l border-stone-800 pl-5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-2">
                Statistik Publik &amp; Gear Score
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-stone-800 bg-[#090c13] p-2.5">
                  <div className="text-stone-400">Gear Score</div>
                  <div className="font-mono-num text-base font-bold text-amber-300">{stats.gearScore}</div>
                </div>
                <div className="rounded-lg border border-stone-800 bg-[#090c13] p-2.5">
                  <div className="text-stone-400">Attack / Defense</div>
                  <div className="font-mono-num text-base font-bold text-stone-100">
                    {stats.atk} / {stats.def}
                  </div>
                </div>
                <div className="rounded-lg border border-stone-800 bg-[#090c13] p-2.5">
                  <div className="text-stone-400">Monster Dikalahkan</div>
                  <div className="font-mono-num text-base font-bold text-stone-100">{profile.meta.kills}</div>
                </div>
                <div className="rounded-lg border border-stone-800 bg-[#090c13] p-2.5">
                  <div className="text-stone-400">Boss Ditaklukkan</div>
                  <div className="font-mono-num text-base font-bold text-purple-300">{profile.meta.bossKills}</div>
                </div>
              </div>
            </div>

            <form onSubmit={handleChangePin} className="space-y-2.5 border-t border-stone-800 pt-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-400">
                <KeyRound className="h-3.5 w-3.5" />
                Ubah PIN Keamanan
              </h3>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="PIN Lama (6 digit)"
                className="w-full rounded-lg border border-stone-700 bg-[#080b11] px-3 py-1.5 text-xs font-mono-num text-white outline-none focus:border-amber-400"
                required
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="PIN Baru (6 digit)"
                className="w-full rounded-lg border border-stone-700 bg-[#080b11] px-3 py-1.5 text-xs font-mono-num text-white outline-none focus:border-amber-400"
                required
              />
              {pinMsg && <p className="text-xs text-amber-300">{pinMsg}</p>}
              <button
                type="submit"
                className="w-full rounded-lg border border-stone-600 bg-stone-800 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
              >
                Perbarui PIN
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
