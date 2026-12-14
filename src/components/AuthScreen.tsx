import { useState } from 'react';
import { Maximize2, Shield, Sparkles, KeyRound, UserPlus, LogIn } from 'lucide-react';
import { SECURITY_QUESTIONS } from '../data/gameData';
import {
  fetchSecurityQuestion,
  loginPlayerAccount,
  registerPlayerAccount,
  resetPlayerPin,
  saveLocalSession,
} from '../services/playerService';
import { soundEngine } from '../audio/soundEngine';
import type { PlayerProfile } from '../types/game';

interface AuthScreenProps {
  onAuthenticated: (profile: PlayerProfile) => void;
  onRequestFullscreen: () => void;
}

export function AuthScreen({ onAuthenticated, onRequestFullscreen }: AuthScreenProps) {
  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>('login');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [secQuestion, setSecQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [secAnswer, setSecAnswer] = useState('');
  const [loadedQuestion, setLoadedQuestion] = useState<string | null>(null);
  const [newPin, setNewPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleEnterFullscreenStart = () => {
    soundEngine.init();
    soundEngine.playSfx('click');
    onRequestFullscreen();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    soundEngine.init();
    const res = await loginPlayerAccount(username, pin);
    setLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.profile) {
      saveLocalSession(res.profile.username, pin);
      soundEngine.playSfx('gacha');
      onAuthenticated(res.profile);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    soundEngine.init();
    const res = await registerPlayerAccount({
      username,
      pin,
      securityQuestion: secQuestion,
      securityAnswer: secAnswer,
    });
    setLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.profile) {
      saveLocalSession(res.profile.username, pin);
      soundEngine.playSfx('legendary');
      onAuthenticated(res.profile);
    }
  };

  const handleLookupQuestion = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    const res = await fetchSecurityQuestion(username);
    setLoading(false);
    if (res.error) {
      setError(res.error);
    } else if (res.question) {
      setLoadedQuestion(res.question);
    }
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    const res = await resetPlayerPin({
      username,
      securityAnswer: secAnswer,
      newPin,
    });
    setLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setInfo('PIN berhasil diperbarui. Silakan login dengan PIN baru Anda.');
    setTab('login');
    setPin('');
    setLoadedQuestion(null);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#07090f] px-6 py-4 overflow-y-auto">
      {/* Subtle atmospheric radial glow behind hero */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 30% 40%, rgba(180, 120, 40, 0.14), transparent 55%), radial-gradient(circle at 75% 65%, rgba(88, 28, 135, 0.16), transparent 55%)',
        }}
      />

      <div className="relative z-10 grid w-full max-w-5xl grid-cols-12 items-center gap-6">
        {/* Left Hero Branding */}
        <div className="col-span-5 flex flex-col justify-center pr-2">
          <p className="text-xs font-medium tracking-widest text-amber-400/90 uppercase mb-2">
            3D Multiplayer Action RPG
          </p>
          <h1 className="font-display text-4xl font-extrabold leading-tight text-stone-100 mb-3">
            Aetherfall
            <span className="block text-xl font-semibold text-amber-400 mt-1">
              Shadow of the Crown
            </span>
          </h1>
          <p className="text-sm leading-relaxed text-stone-300 mb-5">
            Pilih satu dari empat Class heroik, tempa senjata legendaris, bentuk squad hingga 4 pemain secara real-time, dan taklukkan lima wilayah dari Sunlit Vale menuju Obsidian Cathedral.
          </p>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleEnterFullscreenStart}
              className="flex items-center justify-center gap-2.5 rounded-lg border border-amber-400/50 bg-amber-500/20 px-4 py-2.5 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/30 whitespace-nowrap"
            >
              <Maximize2 className="h-4 w-4" />
              Masuk Layar Penuh &amp; Mulai
            </button>

            <div className="flex items-center gap-3 text-xs text-stone-400 pt-1">
              <span>4 Class Heroik</span>
              <span aria-hidden="true">·</span>
              <span>Co-op 4 Pemain</span>
              <span aria-hidden="true">·</span>
              <span>Cloud Auto-Save</span>
            </div>
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="col-span-7 rounded-xl border border-stone-700/70 bg-[#0d111a] p-5 shadow-2xl">
          <div className="mb-4 flex gap-1.5 rounded-lg bg-[#141926] p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
                tab === 'login'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Login Akun Lama
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
                tab === 'register'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Daftar Akun Baru
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('forgot');
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
                tab === 'forgot'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:text-white'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Lupa PIN
            </button>
          </div>

          {error && (
            <div className="mb-3 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
              {info}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-300">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                  placeholder="contoh: ksatria_aether"
                  className="w-full rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-300">
                  PIN Keamanan (6 Digit Angka)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm tracking-widest text-white font-mono-num outline-none focus:border-amber-400"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                <Shield className="h-4 w-4" />
                {loading ? 'Memuat Progres Cloud...' : 'Masuk ke Dunia Aetherfall'}
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-300">
                    Username Unik (huruf kecil, tanpa spasi)
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                    placeholder="arthur_99"
                    className="w-full rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-300">
                    PIN Baru (6 Digit)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm tracking-widest text-white font-mono-num outline-none focus:border-amber-400"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-300">
                  Pertanyaan Keamanan (Untuk Pemulihan PIN)
                </label>
                <select
                  value={secQuestion}
                  onChange={(e) => setSecQuestion(e.target.value)}
                  className="w-full rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                >
                  {SECURITY_QUESTIONS.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-300">
                  Jawaban Keamanan
                </label>
                <input
                  type="text"
                  value={secAnswer}
                  onChange={(e) => setSecAnswer(e.target.value)}
                  placeholder="Jawaban Anda..."
                  className="w-full rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {loading ? 'Mendaftarkan Akun...' : 'Buat Akun & Simpan ke Cloud'}
              </button>
            </form>
          )}

          {tab === 'forgot' && (
            <form onSubmit={handleResetPin} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''));
                    setLoadedQuestion(null);
                  }}
                  placeholder="Masukkan Username"
                  className="flex-1 rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                  required
                />
                <button
                  type="button"
                  onClick={handleLookupQuestion}
                  disabled={loading || !username}
                  className="rounded-lg border border-stone-600 bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-700 whitespace-nowrap"
                >
                  Cek Pertanyaan
                </button>
              </div>

              {loadedQuestion && (
                <>
                  <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
                    Pertanyaan: <span className="font-semibold">{loadedQuestion}</span>
                  </div>
                  <input
                    type="text"
                    value={secAnswer}
                    onChange={(e) => setSecAnswer(e.target.value)}
                    placeholder="Jawaban keamanan Anda"
                    className="w-full rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                    required
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="PIN Baru (6 Digit)"
                    className="w-full rounded-lg border border-stone-700 bg-[#090c13] px-3 py-2 text-sm tracking-widest text-white font-mono-num outline-none focus:border-amber-400"
                    required
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400"
                  >
                    Atur Ulang PIN
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
