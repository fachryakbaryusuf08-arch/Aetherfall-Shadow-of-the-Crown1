import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { computePlayerCombatStats } from '../data/gameData';
import type {
  Difficulty,
  DropItemRuntime,
  MonsterRuntime,
  PlayerProfile,
  RoomData,
  RoomPlayerState,
} from '../types/game';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function createMultiplayerRoom(params: {
  player: PlayerProfile;
  mapId: number;
  difficulty: Difficulty;
  maxPlayers: number;
}): Promise<{ room?: RoomData; players?: RoomPlayerState[]; error?: string }> {
  const roomCode = generateRoomCode();
  const stats = computePlayerCombatStats(params.player);

  const roomRow: RoomData = {
    room_code: roomCode,
    host_username: params.player.username,
    map_id: params.mapId,
    difficulty: params.difficulty,
    status: 'lobby',
    max_players: Math.max(1, Math.min(4, params.maxPlayers)),
  };

  const { data: roomData, error: roomErr } = await supabase
    .from('aetherfall_rooms')
    .insert(roomRow)
    .select('*')
    .single();

  if (roomErr || !roomData) {
    return { error: roomErr?.message || 'Gagal membuat Room.' };
  }

  const playerRow: RoomPlayerState = {
    room_code: roomCode,
    username: params.player.username,
    display_name: params.player.display_name,
    active_class: params.player.active_class,
    pos_x: 0,
    pos_z: 0,
    rot_y: 0,
    current_hp: stats.maxHp,
    max_hp: stats.maxHp,
    is_downed: false,
    gear_score: stats.gearScore,
    is_ready: true,
    avatar_url: params.player.avatar_url,
    active_title: params.player.active_title,
    last_ping: new Date().toISOString(),
  };

  const { data: rpData, error: rpErr } = await supabase
    .from('aetherfall_room_players')
    .insert(playerRow)
    .select('*');

  if (rpErr) {
    return { error: rpErr.message };
  }

  return {
    room: roomData as RoomData,
    players: (rpData as RoomPlayerState[]) || [playerRow],
  };
}

export async function joinMultiplayerRoom(
  player: PlayerProfile,
  rawCode: string
): Promise<{ room?: RoomData; players?: RoomPlayerState[]; error?: string }> {
  const code = rawCode.trim().toUpperCase();
  if (code.length !== 5) {
    return { error: 'Kode Room harus 5 karakter.' };
  }

  const { data: room, error: roomErr } = await supabase
    .from('aetherfall_rooms')
    .select('*')
    .eq('room_code', code)
    .maybeSingle();

  if (roomErr) return { error: roomErr.message };
  if (!room) return { error: `Room "${code}" tidak ditemukan.` };

  const { data: existingPlayers } = await supabase
    .from('aetherfall_room_players')
    .select('*')
    .eq('room_code', code);

  const currentList = (existingPlayers as RoomPlayerState[]) || [];
  const alreadyIn = currentList.some((p) => p.username === player.username);
  if (!alreadyIn && currentList.length >= Number(room.max_players || 4)) {
    return { error: 'Room sudah penuh!' };
  }

  const stats = computePlayerCombatStats(player);
  const slotOffset = currentList.length;
  const playerRow: RoomPlayerState = {
    room_code: code,
    username: player.username,
    display_name: player.display_name,
    active_class: player.active_class,
    pos_x: (slotOffset - 1.5) * 1.6,
    pos_z: 1.5,
    rot_y: 0,
    current_hp: stats.maxHp,
    max_hp: stats.maxHp,
    is_downed: false,
    gear_score: stats.gearScore,
    is_ready: false,
    avatar_url: player.avatar_url,
    active_title: player.active_title,
    last_ping: new Date().toISOString(),
  };

  if (alreadyIn) {
    await supabase
      .from('aetherfall_room_players')
      .update(playerRow)
      .eq('room_code', code)
      .eq('username', player.username);
  } else {
    const { error: insErr } = await supabase
      .from('aetherfall_room_players')
      .insert(playerRow);
    if (insErr) return { error: insErr.message };
  }

  const { data: updatedPlayers } = await supabase
    .from('aetherfall_room_players')
    .select('*')
    .eq('room_code', code);

  return {
    room: room as RoomData,
    players: (updatedPlayers as RoomPlayerState[]) || [],
  };
}

export async function leaveMultiplayerRoom(roomCode: string, username: string) {
  await supabase
    .from('aetherfall_room_players')
    .delete()
    .eq('room_code', roomCode)
    .eq('username', username);

  const { data: remaining } = await supabase
    .from('aetherfall_room_players')
    .select('*')
    .eq('room_code', roomCode);

  if (!remaining || remaining.length === 0) {
    await supabase.from('aetherfall_rooms').delete().eq('room_code', roomCode);
  } else {
    const { data: room } = await supabase
      .from('aetherfall_rooms')
      .select('host_username')
      .eq('room_code', roomCode)
      .maybeSingle();
    if (room && room.host_username === username) {
      await supabase
        .from('aetherfall_rooms')
        .update({ host_username: remaining[0].username })
        .eq('room_code', roomCode);
    }
  }
}

export async function updateRoomMeta(
  roomCode: string,
  patch: Partial<Pick<RoomData, 'map_id' | 'difficulty' | 'status' | 'max_players'>>
) {
  await supabase.from('aetherfall_rooms').update(patch).eq('room_code', roomCode);
}

export async function syncRoomPlayerRow(
  roomCode: string,
  username: string,
  patch: Partial<RoomPlayerState>
) {
  await supabase
    .from('aetherfall_room_players')
    .update({ ...patch, last_ping: new Date().toISOString() })
    .eq('room_code', roomCode)
    .eq('username', username);
}

export interface RoomBroadcastEvents {
  onPlayersList: (players: RoomPlayerState[]) => void;
  onRoomChange: (room: RoomData) => void;
  onPlayerMove: (payload: {
    username: string;
    x: number;
    z: number;
    rotY: number;
    hp: number;
    maxHp: number;
    isDowned: boolean;
    anim: string;
    activeClass: string;
    shieldActive?: boolean;
    buffActive?: boolean;
  }) => void;
  onMonstersSync: (monsters: MonsterRuntime[]) => void;
  onMonsterDamage: (payload: { monsterId: string; damage: number; isCrit: boolean; fromUser: string }) => void;
  onDropsSync: (drops: DropItemRuntime[]) => void;
  onTeamEffect: (payload: { kind: 'heal' | 'shield' | 'buff' | 'revive'; amount?: number; targetUser?: string; fromUser: string }) => void;
  onVictory: (payload: { mapId: number; difficulty: Difficulty }) => void;
  onQuickChat?: (payload: { id: string; sender: string; classType: string; text: string; timestamp: number }) => void;
}

export function subscribeRoomRealtime(
  roomCode: string,
  events: RoomBroadcastEvents
): {
  channel: RealtimeChannel;
  sendMove: (payload: Parameters<RoomBroadcastEvents['onPlayerMove']>[0]) => void;
  sendMonsters: (monsters: MonsterRuntime[]) => void;
  sendMonsterDamage: (payload: Parameters<RoomBroadcastEvents['onMonsterDamage']>[0]) => void;
  sendDrops: (drops: DropItemRuntime[]) => void;
  sendTeamEffect: (payload: Parameters<RoomBroadcastEvents['onTeamEffect']>[0]) => void;
  sendVictory: (payload: Parameters<RoomBroadcastEvents['onVictory']>[0]) => void;
  sendQuickChat: (payload: { id: string; sender: string; classType: string; text: string; timestamp: number }) => void;
  unsubscribe: () => void;
} {
  const channel = supabase.channel(`aetherfall_room:${roomCode}`, {
    config: { broadcast: { self: false } },
  });

  const refreshPlayers = async () => {
    const { data } = await supabase
      .from('aetherfall_room_players')
      .select('*')
      .eq('room_code', roomCode);
    if (data) {
      events.onPlayersList(data as RoomPlayerState[]);
    }
  };

  channel
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'aetherfall_room_players', filter: `room_code=eq.${roomCode}` },
      () => {
        refreshPlayers();
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'aetherfall_rooms', filter: `room_code=eq.${roomCode}` },
      (payload) => {
        if (payload.new) {
          events.onRoomChange(payload.new as RoomData);
        }
      }
    )
    .on('broadcast', { event: 'player_move' }, ({ payload }) => {
      events.onPlayerMove(payload);
    })
    .on('broadcast', { event: 'monsters_sync' }, ({ payload }) => {
      events.onMonstersSync(payload.monsters || []);
    })
    .on('broadcast', { event: 'monster_damage' }, ({ payload }) => {
      events.onMonsterDamage(payload);
    })
    .on('broadcast', { event: 'drops_sync' }, ({ payload }) => {
      events.onDropsSync(payload.drops || []);
    })
    .on('broadcast', { event: 'team_effect' }, ({ payload }) => {
      events.onTeamEffect(payload);
    })
    .on('broadcast', { event: 'victory' }, ({ payload }) => {
      events.onVictory(payload);
    })
    .on('broadcast', { event: 'quick_chat' }, ({ payload }) => {
      events.onQuickChat?.(payload);
    })
    .subscribe();

  return {
    channel,
    sendMove: (payload) => channel.send({ type: 'broadcast', event: 'player_move', payload }),
    sendMonsters: (monsters) => channel.send({ type: 'broadcast', event: 'monsters_sync', payload: { monsters } }),
    sendMonsterDamage: (payload) => channel.send({ type: 'broadcast', event: 'monster_damage', payload }),
    sendDrops: (drops) => channel.send({ type: 'broadcast', event: 'drops_sync', payload: { drops } }),
    sendTeamEffect: (payload) => channel.send({ type: 'broadcast', event: 'team_effect', payload }),
    sendVictory: (payload) => channel.send({ type: 'broadcast', event: 'victory', payload }),
    sendQuickChat: (payload) => channel.send({ type: 'broadcast', event: 'quick_chat', payload }),
    unsubscribe: () => {
      supabase.removeChannel(channel);
    },
  };
}
