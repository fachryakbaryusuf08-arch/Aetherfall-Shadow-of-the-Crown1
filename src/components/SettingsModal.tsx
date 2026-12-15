import { useState } from 'react';
import { X, Monitor, Volume2, Gamepad2, Gift, VolumeX } from 'lucide-react';
import { redeemGiftCode } from '../services/playerService';
import { soundEngine } from '../audio/soundEngine';
import type { GameSettings, PlayerProfile } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  profile: PlayerProfile;
  onUpdateSettings: (next: GameSettings) => void;
  onUpdateProfile: (next: PlayerProfile) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  profile,
  onUpdateSettings,
  onUpdateProfile,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<'graphics' | 'audio' | 'controls' | 'redeem'>('graphics');
  const [redeemInput, setRedeemInput] = useState('');
  const [redeemMsg, setRedeemMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [redeemLoading, setRedeemLoading] = useState(false);

  const patchSettings = (partial: Partial<GameSettings>) => {
    const next = { ...settings, ...partial };
    onUpdateSettings(next);
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setRedeemMsg(null);
    setRedeemLoading(true);
    const res = await redeemGiftCode(profile, redeemInput);
    setRedeemLoading(false);
    if (res.error) {
      setRedeemMsg({ ok: false, text: res.error });
      return;
    }
    if (res.updated && res.reward) {
      soundEngine.playSfx('legendary');
      onUpdateProfile(res.updated);
      setRedeemInput('');
      setRedeemMsg({
        ok: true,
        text: `Berhasil klaim! +${res.reward.reward_gold.toLocaleString()} Gold, +${res.reward.reward_tickets} Tiket${
          res.reward.reward_title ? `, Title "${res.reward.reward_title}"` : ''
        }.`,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col rounded-xl border border-stone-700 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <h2 className="font-display text-lg font-bold text-amber-300">Pengaturan Sistem &amp; Kode Redeem</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-1.5 border-b border-stone-800 bg-[#090c13] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('graphics')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'graphics' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Grafik
          </button>
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'audio' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            Audio
          </button>
          <button
            type="button"
            onClick={() => setTab('controls')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'controls' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            Kontrol
          </button>
          <button
            type="button"
            onClick={() => setTab('redeem')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'redeem' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Gift className="h-3.5 w-3.5" />
            Kode Redeem
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'graphics' && (
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold text-stone-300">Preset Kualitas Render 3D</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => patchSettings({ graphicsQuality: q })}
                      className={`rounded-lg border py-2.5 text-xs font-bold capitalize transition ${
                        settings.graphicsQuality === q
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-stone-700 bg-[#090c13] text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      {q === 'low' ? 'Low (Hemat Daya)' : q === 'medium' ? 'Medium (Seimbang)' : 'High (Detail Maksimal)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-[#090c13] px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-stone-100">Dynamic Shadows &amp; Atmospheric Fog</div>
                  <div className="text-xs text-stone-400">Bayangan real-time &amp; kabut atmosfer di seluruh map.</div>
                </div>
                <button
                  type="button"
                  onClick={() => patchSettings({ shadowsAndFog: !settings.shadowsAndFog })}
                  className={`rounded-lg px-4 py-1.5 text-xs font-bold ${
                    settings.shadowsAndFog ? 'bg-emerald-600 text-white' : 'bg-stone-700 text-stone-300'
                  }`}
                >
                  {settings.shadowsAndFog ? 'ON' : 'OFF'}
                </button>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-stone-300">Batas Frame Rate (FPS Limit)</label>
                <div className="grid grid-cols-3 gap-2">
                  {([30, 60, 0] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => patchSettings({ fpsLimit: fps })}
                      className={`rounded-lg border py-2 text-xs font-bold font-mono-num ${
                        settings.fpsLimit === fps
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-stone-700 bg-[#090c13] text-stone-300'
                      }`}
                    >
                      {fps === 0 ? 'Unlimited' : `${fps} FPS`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-[#090c13] px-4 py-3">
                <span className="text-sm font-semibold text-stone-100">Bisukan Semua Audio (Mute)</span>
                <button
                  type="button"
                  onClick={() => patchSettings({ muted: !settings.muted })}
                  className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold ${
                    settings.muted ? 'bg-red-600 text-white' : 'bg-stone-700 text-stone-200'
                  }`}
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  {settings.muted ? 'Muted' : 'Aktif'}
                </button>
              </div>

              {[
                { label: 'Master Volume', key: 'masterVolume' as const },
                { label: 'Musik Latar (BGM)', key: 'bgmVolume' as const },
                { label: 'Efek Suara (SFX)', key: 'sfxVolume' as const },
              ].map((item) => (
                <div key={item.key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-stone-300">{item.label}</span>
                    <span className="font-mono-num text-amber-300">{Math.round(settings[item.key] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings[item.key]}
                    onChange={(e) => patchSettings({ [item.key]: parseFloat(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </div>
              ))}
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-stone-300">Sensitivitas Kamera</span>
                  <span className="font-mono-num text-amber-300">{settings.cameraSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={settings.cameraSensitivity}
                  onChange={(e) => patchSettings({ cameraSensitivity: parseFloat(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="rounded-lg border border-stone-800 bg-[#090c13] p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-amber-200">Tata Letak &amp; Ukuran Tombol HUD</div>
                    <div className="text-xs text-stone-400">
                      Sesuaikan skala tombol aksi kanan bawah &amp; analog kiri secara langsung.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      patchSettings({
                        buttonScale: 1.2,
                        buttonOpacity: 0.95,
                        edgePadding: 16,
                      })
                    }
                    className="rounded-md border border-stone-700 bg-stone-800 px-2.5 py-1 text-[11px] font-semibold text-stone-200 hover:border-amber-400 hover:text-amber-200"
                  >
                    Reset Default
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="ctrl-btn-scale" className="text-stone-300">
                      Skala Ukuran Tombol (Button Scale)
                    </label>
                    <span className="font-mono-num font-bold text-amber-300">
                      {Math.round((settings.buttonScale ?? 1.2) * 100)}%
                    </span>
                  </div>
                  <input
                    id="ctrl-btn-scale"
                    type="range"
                    min={0.8}
                    max={1.5}
                    step={0.05}
                    value={settings.buttonScale ?? 1.2}
                    onChange={(e) => patchSettings({ buttonScale: parseFloat(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="ctrl-btn-opacity" className="text-stone-300">
                      Transparansi Tombol (Button Opacity)
                    </label>
                    <span className="font-mono-num font-bold text-amber-300">
                      {Math.round((settings.buttonOpacity ?? 0.95) * 100)}%
                    </span>
                  </div>
                  <input
                    id="ctrl-btn-opacity"
                    type="range"
                    min={0.4}
                    max={1.0}
                    step={0.05}
                    value={settings.buttonOpacity ?? 0.95}
                    onChange={(e) => patchSettings({ buttonOpacity: parseFloat(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="ctrl-edge-padding" className="text-stone-300">
                      Jarak dari Tepi Layar (Edge Padding)
                    </label>
                    <span className="font-mono-num font-bold text-amber-300">
                      {settings.edgePadding ?? 16} px
                    </span>
                  </div>
                  <input
                    id="ctrl-edge-padding"
                    type="range"
                    min={8}
                    max={40}
                    step={2}
                    value={settings.edgePadding ?? 16}
                    onChange={(e) => patchSettings({ edgePadding: parseInt(e.target.value, 10) })}
                    className="w-full accent-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-[#090c13] px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-stone-100">Auto-Lock Target Terdekat</div>
                  <div className="text-xs text-stone-400">Otomatis mengarahkan serangan ke monster terdekat saat menyerang.</div>
                </div>
                <button
                  type="button"
                  onClick={() => patchSettings({ autoLockTarget: !settings.autoLockTarget })}
                  className={`rounded-lg px-4 py-1.5 text-xs font-bold ${
                    settings.autoLockTarget ? 'bg-emerald-600 text-white' : 'bg-stone-700 text-stone-300'
                  }`}
                >
                  {settings.autoLockTarget ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-[#090c13] px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-stone-100">Floating Damage Numbers</div>
                  <div className="text-xs text-stone-400">Tampilkan angka kerusakan dan kritikal melayang di atas monster.</div>
                </div>
                <button
                  type="button"
                  onClick={() => patchSettings({ showFloatingDamage: !settings.showFloatingDamage })}
                  className={`rounded-lg px-4 py-1.5 text-xs font-bold ${
                    settings.showFloatingDamage ? 'bg-emerald-600 text-white' : 'bg-stone-700 text-stone-300'
                  }`}
                >
                  {settings.showFloatingDamage ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          )}

          {tab === 'redeem' && (
            <form onSubmit={handleRedeem} className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-stone-100">Klaim Kode Hadiah</h3>
                <p className="mt-1 text-xs text-stone-400">
                  Masukkan kode promo resmi Aetherfall (setiap kode hanya dapat diklaim 1 kali per akun).
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={redeemInput}
                  onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: AETHERSTART"
                  className="flex-1 rounded-lg border border-stone-700 bg-[#090c13] px-3.5 py-2.5 text-sm font-mono-num uppercase text-white outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={redeemLoading}
                  className="rounded-lg bg-amber-500 px-5 py-2.5 text-xs font-bold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {redeemLoading ? 'Memeriksa...' : 'Klaim Hadiah'}
                </button>
              </div>

              {redeemMsg && (
                <div
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    redeemMsg.ok
                      ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                      : 'border-red-500/40 bg-red-950/50 text-red-200'
                  }`}
                >
                  {redeemMsg.text}
                </div>
              )}

              {profile.claimed_codes.length > 0 && (
                <div className="text-xs text-stone-400">
                  Kode sudah diklaim: <span className="font-mono-num text-stone-200">{profile.claimed_codes.join(', ')}</span>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
