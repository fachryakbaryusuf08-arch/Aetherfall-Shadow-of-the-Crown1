import { useState } from 'react';
import { X, Users, Lock, Swords, Copy, Check, Play } from 'lucide-react';
import { DIFFICULTY_MULTIPLIERS, ELEMENT_META, MAP_DEFINITIONS } from '../data/gameData';
import type { Difficulty, PlayerProfile, RoomData, RoomPlayerState } from '../types/game';

interface RoomModalProps {
  profile: PlayerProfile;
  currentRoom: RoomData | null;
  roomPlayers: RoomPlayerState[];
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

  const handleCreate = async () => {
    setError(null);
    setBusy(true);
    const err = await onCreateRoom(selectedMap, difficulty, maxPlayers);
    setBusy(false);
    if (err) setError(err);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const err = await onJoinRoom(joinCode);
    setBusy(false);
    if (err) setError(err);
  };

  const handleCopyCode = () => {
    if (!currentRoom) return;
    navigator.clipboard?.writeText(currentRoom.room_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col rounded-xl border border-stone-700 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-300">
              Ekspedisi Dunia &amp; Squad Multiplayer
            </h2>
            <p className="text-xs text-stone-400">
              Main Solo atau Co-op hingga 4 pemain lintas perangkat secara real-time.
            </p>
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
          {/* Left: 8 Progression Maps */}
          <div className="col-span-7 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
              8 Wilayah Progresi (Terbuka Berurutan)
            </h3>
            {MAP_DEFINITIONS.map((m) => {
              const unlocked = profile.unlocked_maps.includes(m.id);
              const activeMap = currentRoom ? currentRoom.map_id === m.id : selectedMap === m.id;
              const elem = ELEMENT_META[m.weaknessElement];
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!unlocked || (!!currentRoom && !isHost)}
                  onClick={() => {
                    if (currentRoom && isHost) {
                      onUpdateRoomConfig(m.id, currentRoom.difficulty);
                    } else {
                      setSelectedMap(m.id);
                    }
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                    activeMap
                      ? 'border-amber-400 bg-amber-950/35'
                      : unlocked
                      ? 'border-stone-800 bg-[#101522] hover:border-stone-600'
                      : 'border-stone-800/60 bg-[#0a0d15] opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-400">
                      <span className="font-mono-num">Map {m.id}</span>
                      <span>·</span>
                      <span
                        className={
                          m.id >= 5
                            ? 'text-rose-300'
                            : m.id === 4
                            ? 'text-purple-300'
                            : m.id === 3
                            ? 'text-cyan-300'
                            : 'text-sky-300'
                        }
                      >
                        {m.theme}
                      </span>
                      <span>·</span>
                      <span>Rec. Lv.{m.recommendedLevel}</span>
                      <span>·</span>
                      <span className="text-stone-300">5 Gelombang</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">{m.name}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${elem.border} ${elem.bg} ${elem.text}`}
                      >
                        Kelemahan: {elem.label} (+35%)
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400 truncate">
                      Mini-Boss: {m.miniBoss.name} · Boss: {m.boss.name}
                    </div>
                  </div>
                  {!unlocked ? (
                    <span className="flex items-center gap-1 text-xs text-stone-400 shrink-0 whitespace-nowrap">
                      <Lock className="h-3.5 w-3.5" /> Terkunci
                    </span>
                  ) : (
                    <div className="text-right shrink-0 font-mono-num">
                      <div className="text-xs font-bold text-amber-300">+{m.rewardGold.toLocaleString()} G</div>
                      <div className="text-[10px] text-sky-300">+{m.rewardExp.toLocaleString()} EXP</div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: Create / Join / Active Squad Room */}
          <div className="col-span-5 flex flex-col justify-between rounded-xl border border-stone-800 bg-[#090c14] p-4">
            {error && (
              <div className="mb-3 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            {!currentRoom ? (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-stone-300">Tingkat Kesulitan</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Normal', 'Hard', 'Nightmare'] as Difficulty[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDifficulty(d)}
                        className={`rounded-lg border py-2 text-xs font-bold ${
                          difficulty === d
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-stone-700 bg-[#0d111a] text-stone-300'
                        }`}
                      >
                        {d}
                        <span className="block text-[10px] font-normal text-stone-400">
                          {DIFFICULTY_MULTIPLIERS[d].reward}x Reward
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-stone-300">Ukuran Tim</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { n: 1, label: 'Solo' },
                      { n: 2, label: 'Duo' },
                      { n: 3, label: 'Trio' },
                      { n: 4, label: 'Squad' },
                    ].map((s) => (
                      <button
                        key={s.n}
                        type="button"
                        onClick={() => setMaxPlayers(s.n)}
                        className={`rounded-lg border py-2 text-xs font-semibold ${
                          maxPlayers === s.n
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-stone-700 bg-[#0d111a] text-stone-300'
                        }`}
                      >
                        {s.label} ({s.n})
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreate}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  <Swords className="h-4 w-4" />
                  Buat Room Baru (Map {selectedMap})
                </button>

                <div className="border-t border-stone-800 pt-4">
                  <label className="mb-1.5 block text-xs font-semibold text-stone-300">
                    Gabung Room Teman (Kode 5 Huruf)
                  </label>
                  <form onSubmit={handleJoin} className="flex gap-2">
                    <input
                      type="text"
                      maxLength={5}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="AE7K9"
                      className="flex-1 rounded-lg border border-stone-700 bg-[#0d111a] px-3 py-2 text-sm font-mono-num uppercase tracking-widest text-white outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={busy || joinCode.length !== 5}
                      className="rounded-lg border border-sky-500/50 bg-sky-600/30 px-4 py-2 text-xs font-bold text-sky-200 hover:bg-sky-600/50 disabled:opacity-40"
                    >
                      Gabung
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5">
                    <div>
                      <div className="text-[11px] text-stone-400">Kode Room Squad</div>
                      <div className="font-mono-num text-xl font-extrabold tracking-widest text-amber-300">
                        {currentRoom.room_code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="flex items-center gap-1.5 rounded-md border border-stone-600 bg-stone-800 px-2.5 py-1.5 text-xs text-stone-200 hover:bg-stone-700"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>

                  {isHost && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['Normal', 'Hard', 'Nightmare'] as Difficulty[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => onUpdateRoomConfig(currentRoom.map_id, d)}
                          className={`rounded-md border py-1.5 text-xs font-bold ${
                            currentRoom.difficulty === d
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-stone-700 bg-[#0d111a] text-stone-400'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs text-stone-400">
                      <span className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" /> Anggota Squad ({roomPlayers.length}/{currentRoom.max_players})
                      </span>
                      <span>{currentRoom.difficulty}</span>
                    </div>
                    <div className="space-y-1.5">
                      {roomPlayers.map((rp) => (
                        <div
                          key={rp.username}
                          className="flex items-center justify-between rounded-lg border border-stone-800 bg-[#0d111a] px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <img src={rp.avatar_url} alt={rp.display_name} className="h-7 w-7 rounded-md object-cover" />
                            <div>
                              <div className="font-semibold text-white">
                                {rp.display_name} {rp.username === currentRoom.host_username ? '· Host' : ''}
                              </div>
                              <div className="text-[11px] text-stone-400">
                                {rp.active_class} · GS {rp.gear_score}
                              </div>
                            </div>
                          </div>
                          <span className={rp.is_ready ? 'text-emerald-300 font-semibold' : 'text-stone-400'}>
                            {rp.is_ready ? 'Siap' : 'Menunggu'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 border-t border-stone-800 pt-3">
                  {isHost ? (
                    <button
                      type="button"
                      onClick={onStartExpedition}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400"
                    >
                      <Play className="h-4 w-4" />
                      Berangkat ke Map {currentRoom.map_id}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onToggleReady}
                      className={`w-full rounded-lg py-2.5 text-sm font-bold ${
                        myRoomRow?.is_ready
                          ? 'bg-emerald-600 text-white'
                          : 'bg-amber-500 text-stone-950'
                      }`}
                    >
                      {myRoomRow?.is_ready ? 'Sudah Siap (Menunggu Host)' : 'Tandai Siap'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="w-full rounded-lg border border-stone-700 bg-stone-900 py-2 text-xs font-semibold text-stone-300 hover:text-red-300"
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
