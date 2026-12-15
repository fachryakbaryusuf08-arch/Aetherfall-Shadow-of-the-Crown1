import { useState } from 'react';
import { X, Users, Lock, Swords, Copy, Check, Play, Trophy } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  DIFFICULTY_MULTIPLIERS,
  ELEMENT_META,
  MAP_DEFINITIONS,
  computePlayerCombatStats,
  getRecommendedGearScore,
} from '../data/gameData';
import type {
  Difficulty,
  GameModeType,
  PlayerProfile,
  RoomData,
  RoomPlayerState,
} from '../types/game';

interface RoomModalProps {
  profile: PlayerProfile;
  currentRoom: RoomData | null;
  roomPlayers: RoomPlayerState[];
  selectedMode: GameModeType;
  onSelectMode: (mode: GameModeType) => void;
  onStartSoloExpedition: (mapId: number, difficulty: Difficulty, mode: GameModeType) => void;
  onCreateRoom: (mapId: number, difficulty: Difficulty, maxPlayers: number) => Promise<string | null>;
  onJoinRoom: (code: string) => Promise<string | null>;
  onLeaveRoom: () => void;
  onUpdateRoomConfig: (mapId: number, difficulty: Difficulty) => void;
  onToggleReady: () => void;
  onStartExpedition: () => void;
  onClose: () => void;
}

export function RoomModal({
  profile,
  currentRoom,
  roomPlayers,
  selectedMode,
  onSelectMode,
  onStartSoloExpedition,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateRoomConfig,
  onToggleReady,
  onStartExpedition,
  onClose,
}: RoomModalProps) {
  const [selectedMap, setSelectedMap] = useState(currentRoom?.map_id || 1);
  const [difficulty, setDifficulty] = useState<Difficulty>(currentRoom?.difficulty || 'Normal');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isHost = currentRoom ? currentRoom.host_username === profile.username : false;
  const myRoomRow = roomPlayers.find((p) => p.username === profile.username);
  const activeDiff = currentRoom ? currentRoom.difficulty : difficulty;
  const activeMapId = currentRoom ? currentRoom.map_id : selectedMap;
  const stats = computePlayerCombatStats(profile);
  const recGs = getRecommendedGearScore(activeMapId, activeDiff, selectedMode, 1);

  const handleCreate = async () => {
    soundEngine.playSfx('click');
    setError(null);
    setBusy(true);
    const err = await onCreateRoom(selectedMap, difficulty, maxPlayers);
    setBusy(false);
    if (err) setError(err);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playSfx('click');
    setError(null);
    setBusy(true);
    const err = await onJoinRoom(joinCode);
    setBusy(false);
    if (err) setError(err);
  };

  const handleCopyCode = () => {
    if (!currentRoom) return;
    soundEngine.playSfx('click');
    navigator.clipboard?.writeText(currentRoom.room_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 sm:p-4">
      <div className="df-frame flex h-[88vh] max-h-[640px] w-full max-w-5xl flex-col rounded-sm overflow-hidden shadow-2xl">
        {/* Compact Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#C8A96E]/35 bg-[#090b10] px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-extrabold tracking-wider text-[#f3dfb0] uppercase truncate">
              Ekspedisi Dunia, Ranked &amp; Squad Mabar
            </h2>
            <p className="text-[11px] text-stone-400 truncate">
              Pilih wilayah di panel kiri · Atur mode, kesulitan, atau kode squad di panel kanan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playSfx('click');
              onClose();
            }}
            className="rounded-sm p-1 text-stone-400 hover:bg-stone-800 hover:text-white shrink-0"
            aria-label="Tutup Ekspedisi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Strict 2-Column Layout: Left Scrollable Map List | Right Fixed Control Panel */}
        <div className="flex-1 min-h-0 grid grid-cols-12 gap-3.5 overflow-hidden p-3 sm:p-4">
          {/* Left Column (Scrollable 8 Progression Maps) */}
          <div className="col-span-7 h-full overflow-y-auto pr-1.5 space-y-2">
            {selectedMode === 'ranked' && (
              <div className="df-boss-bar-ornate rounded-sm p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-[#fde68a] flex items-center gap-1.5 uppercase">
                    <Trophy className="h-4 w-4 text-[#f0d48f]" />
                    Ranked Mode · Stage 1 – 10 Berkelanjutan
                  </span>
                  <span className="font-mono-num text-[10px] font-bold text-amber-200">
                    Stage 5 Mini-Boss · Stage 10 Final Boss
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-stone-300 leading-snug">
                  Bertempur terus-menerus dari Stage 1 hingga Stage 10 melewati berbagai bioma untuk meraih Rank Points (RP) tertinggi di Papan Peringkat.
                </p>
              </div>
            )}

            <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
              {selectedMode === 'ranked'
                ? 'Bioma yang Dilalui dalam Ranked (Stage 1–10)'
                : '8 Wilayah Progresi (Terbuka Berurutan)'}
            </div>

            {MAP_DEFINITIONS.map((m) => {
              const unlocked = selectedMode === 'ranked' || profile.unlocked_maps.includes(m.id);
              const activeMap = selectedMode === 'normal' && activeMapId === m.id;
              const elem = ELEMENT_META[m.weaknessElement];
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!unlocked || selectedMode === 'ranked' || (!!currentRoom && !isHost)}
                  onClick={() => {
                    soundEngine.playSfx('click');
                    if (currentRoom && isHost) {
                      onUpdateRoomConfig(m.id, currentRoom.difficulty);
                    } else {
                      setSelectedMap(m.id);
                    }
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-sm border p-2.5 text-left transition ${
                    activeMap
                      ? 'border-[#f0d48f] bg-amber-950/35 shadow-[0_0_12px_rgba(200,169,110,0.18)]'
                      : unlocked
                      ? 'border-stone-800 bg-[#0d111a] hover:border-[#C8A96E]/55'
                      : 'border-stone-800/60 bg-[#090b12] opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-stone-400">
                      <span className="font-mono-num text-[#C8A96E] font-bold">Map {m.id}</span>
                      <span>·</span>
                      <span className={m.id >= 5 ? 'text-rose-300' : m.id === 4 ? 'text-purple-300' : 'text-sky-300'}>
                        {m.theme}
                      </span>
                      <span>·</span>
                      <span>Rec. Lv.{m.recommendedLevel}</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-display text-xs sm:text-sm font-bold text-stone-100">{m.name}</span>
                      <span
                        className={`rounded-sm border px-1.5 py-[1px] text-[9px] font-bold whitespace-nowrap ${elem.border} ${elem.bg} ${elem.text}`}
                      >
                        Lemah: {elem.label} (+35%)
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-stone-400 truncate">
                      Mini-Boss: {m.miniBoss.name} · Boss: {m.boss.name}
                    </div>
                  </div>
                  {!unlocked ? (
                    <span className="flex items-center gap-1 text-[11px] text-stone-400 shrink-0 whitespace-nowrap">
                      <Lock className="h-3.5 w-3.5" /> Terkunci
                    </span>
                  ) : (
                    <div className="text-right shrink-0 font-mono-num">
                      <div className="text-[11px] font-bold text-amber-300">+{m.rewardGold.toLocaleString()} G</div>
                      <div className="text-[10px] text-sky-300">+{m.rewardExp.toLocaleString()} EXP</div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Column (FIXED / Non-Scrolling Control Panel) */}
          <div className="col-span-5 h-full flex flex-col justify-between overflow-hidden rounded-sm border border-[#C8A96E]/40 bg-[#090c14] p-3">
            {error && (
              <div className="mb-1.5 shrink-0 rounded-sm border border-rose-500/45 bg-rose-950/60 px-2.5 py-1.5 text-[11px] text-rose-200">
                {error}
              </div>
            )}

            {!currentRoom ? (
              <div className="flex h-full flex-col justify-between gap-2 overflow-hidden">
                <div className="space-y-2.5">
                  {/* Mode Toggle: NORMAL vs RANKED */}
                  <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                      Mode Permainan
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playSfx('click');
                          onSelectMode('normal');
                        }}
                        className={`rounded-sm border py-1.5 px-2 text-[11px] font-bold transition ${
                          selectedMode === 'normal'
                            ? 'border-[#f0d48f] bg-amber-500/20 text-[#f3dfb0]'
                            : 'border-stone-700 bg-[#0d111a] text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        NORMAL EXPEDITION
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playSfx('click');
                          onSelectMode('ranked');
                        }}
                        className={`flex items-center justify-center gap-1 rounded-sm border py-1.5 px-2 text-[11px] font-bold transition ${
                          selectedMode === 'ranked'
                            ? 'border-rose-400 bg-rose-950/55 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.25)]'
                            : 'border-stone-700 bg-[#0d111a] text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        <Trophy className="h-3 w-3 text-[#f0d48f]" />
                        RANKED (10 STAGE)
                      </button>
                    </div>
                  </div>

                  {/* Difficulty */}
                  <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                      Tingkat Kesulitan
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['Normal', 'Hard', 'Nightmare'] as Difficulty[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            soundEngine.playSfx('click');
                            setDifficulty(d);
                          }}
                          className={`rounded-sm border py-1.5 text-[11px] font-bold transition ${
                            difficulty === d
                              ? 'border-[#f0d48f] bg-amber-500/20 text-amber-200'
                              : 'border-stone-700 bg-[#0d111a] text-stone-300'
                          }`}
                        >
                          {d}
                          <span className="block text-[9px] font-normal text-stone-400">
                            {DIFFICULTY_MULTIPLIERS[d].reward}x Reward
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Squad Size */}
                  <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                      Ukuran Tim (Mabar)
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { n: 1, label: 'Solo' },
                        { n: 2, label: 'Duo' },
                        { n: 3, label: 'Trio' },
                        { n: 4, label: 'Squad' },
                      ].map((s) => (
                        <button
                          key={s.n}
                          type="button"
                          onClick={() => {
                            soundEngine.playSfx('click');
                            setMaxPlayers(s.n);
                          }}
                          className={`rounded-sm border py-1.5 text-[10px] font-semibold ${
                            maxPlayers === s.n
                              ? 'border-[#f0d48f] bg-amber-500/20 text-amber-200'
                              : 'border-stone-700 bg-[#0d111a] text-stone-300'
                          }`}
                        >
                          {s.label} ({s.n})
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Recommended GS Pill */}
                  <div className="flex items-center justify-between rounded-sm border border-[#C8A96E]/30 bg-[#0d111a] px-2.5 py-1.5 text-[10px] font-mono-num">
                    <span className="text-stone-400">Rec. Gear Score</span>
                    <span className={stats.gearScore >= recGs ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
                      {stats.gearScore.toLocaleString()} / {recGs.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Primary Launch Controls + Join Room */}
                <div className="space-y-2 border-t border-stone-800 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSfx('click');
                      onStartSoloExpedition(selectedMap, difficulty, selectedMode);
                    }}
                    className="df-frame-gold flex w-full items-center justify-center gap-2 rounded-sm py-2 font-display text-xs font-black tracking-wider text-[#fef3c7] uppercase hover:brightness-110"
                  >
                    <Swords className="h-4 w-4" />
                    {selectedMode === 'ranked'
                      ? 'MULAI RANKED (STAGE 1–10)'
                      : `MULAI EKSPEDISI (MAP ${selectedMap})`}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCreate}
                    className="flex w-full items-center justify-center gap-1.5 rounded-sm border border-[#C8A96E]/55 bg-[#151924] py-1.5 text-[11px] font-bold text-[#e5c98b] hover:border-[#f0d48f] disabled:opacity-50"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Buat Room Mabar ({maxPlayers} Pemain)
                  </button>

                  <form onSubmit={handleJoin} className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={5}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="Kode 5 Huruf"
                      className="flex-1 min-w-0 rounded-sm border border-stone-700 bg-[#0d111a] px-2.5 py-1.5 text-xs font-mono-num uppercase tracking-widest text-white outline-none focus:border-[#f0d48f]"
                    />
                    <button
                      type="submit"
                      disabled={busy || joinCode.length !== 5}
                      className="rounded-sm border border-sky-500/50 bg-sky-600/30 px-3 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-600/50 disabled:opacity-40"
                    >
                      Gabung
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between gap-2 overflow-hidden">
                <div className="space-y-2 min-h-0 flex-1 flex flex-col">
                  {/* Room Code Header */}
                  <div className="flex shrink-0 items-center justify-between rounded-sm border border-[#C8A96E]/50 bg-amber-950/30 px-3 py-2">
                    <div>
                      <div className="text-[10px] text-stone-400">Kode Room Squad</div>
                      <div className="font-mono-num text-lg font-extrabold tracking-widest text-amber-300 leading-none">
                        {currentRoom.room_code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="flex items-center gap-1 rounded-sm border border-stone-600 bg-stone-800 px-2 py-1 text-[11px] text-stone-200 hover:bg-stone-700"
                    >
                      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      {copied ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>

                  {isHost && (
                    <div className="grid shrink-0 grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectMode('normal')}
                        className={`rounded-sm border py-1 text-[10px] font-bold ${
                          selectedMode === 'normal'
                            ? 'border-[#f0d48f] bg-amber-500/20 text-amber-200'
                            : 'border-stone-700 bg-[#0d111a] text-stone-400'
                        }`}
                      >
                        Normal Map {currentRoom.map_id}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectMode('ranked')}
                        className={`rounded-sm border py-1 text-[10px] font-bold ${
                          selectedMode === 'ranked'
                            ? 'border-rose-400 bg-rose-950/55 text-rose-200'
                            : 'border-stone-700 bg-[#0d111a] text-stone-400'
                        }`}
                      >
                        Ranked 10 Stage
                      </button>
                    </div>
                  )}

                  {isHost && (
                    <div className="grid shrink-0 grid-cols-3 gap-1">
                      {(['Normal', 'Hard', 'Nightmare'] as Difficulty[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => onUpdateRoomConfig(currentRoom.map_id, d)}
                          className={`rounded-sm border py-1 text-[10px] font-bold ${
                            currentRoom.difficulty === d
                              ? 'border-[#f0d48f] bg-amber-500/20 text-amber-200'
                              : 'border-stone-700 bg-[#0d111a] text-stone-400'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="min-h-0 flex-1 flex flex-col">
                    <div className="mb-1 flex shrink-0 items-center justify-between text-[11px] text-stone-400">
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" /> Squad ({roomPlayers.length}/{currentRoom.max_players})
                      </span>
                      <span>{currentRoom.difficulty}</span>
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                      {roomPlayers.map((rp) => (
                        <div
                          key={rp.username}
                          className="flex items-center justify-between rounded-sm border border-stone-800 bg-[#0d111a] px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img src={rp.avatar_url} alt={rp.display_name} className="h-6 w-6 rounded-sm object-cover shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                {rp.display_name} {rp.username === currentRoom.host_username ? '· Host' : ''}
                              </div>
                              <div className="text-[10px] text-stone-400">
                                {rp.active_class} · GS {rp.gear_score}
                              </div>
                            </div>
                          </div>
                          <span className={`shrink-0 ${rp.is_ready ? 'text-emerald-300 font-semibold' : 'text-stone-400'}`}>
                            {rp.is_ready ? 'Siap' : 'Tunggu'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 space-y-1.5 border-t border-stone-800 pt-2">
                  {isHost ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSfx('click');
                        onStartExpedition();
                      }}
                      className="df-frame-gold flex w-full items-center justify-center gap-2 rounded-sm py-2 font-display text-xs font-black tracking-wider text-[#fef3c7] uppercase hover:brightness-110"
                    >
                      <Play className="h-4 w-4" />
                      {selectedMode === 'ranked'
                        ? 'Mulai Ranked Squad'
                        : `Berangkat ke Map ${currentRoom.map_id}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSfx('click');
                        onToggleReady();
                      }}
                      className={`w-full rounded-sm py-2 text-xs font-bold ${
                        myRoomRow?.is_ready
                          ? 'bg-emerald-600 text-white'
                          : 'df-frame-gold text-[#fef3c7]'
                      }`}
                    >
                      {myRoomRow?.is_ready ? 'Sudah Siap (Menunggu Host)' : 'Tandai Siap'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSfx('click');
                      onLeaveRoom();
                    }}
                    className="w-full rounded-sm border border-stone-700 bg-stone-900 py-1.5 text-[11px] font-semibold text-stone-300 hover:text-rose-300"
                  >
                    Keluar Room
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
