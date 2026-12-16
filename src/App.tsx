import { useCallback, useEffect, useRef, useState } from 'react';
import { Trophy, RotateCcw, Shield } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { AuthScreen } from './components/AuthScreen';
import { BattleHud } from './components/BattleHud';
import { DailyQuestModal } from './components/DailyQuestModal';
import { RankTierEmblem } from './components/FantasyIcons';
import { GachaModal } from './components/GachaModal';
import { LobbyHud } from './components/LobbyHud';
import { OrientationOverlay } from './components/OrientationOverlay';
import { ProfileModal } from './components/ProfileModal';
import { RankedLeaderboardModal } from './components/RankedLeaderboardModal';
import { RedeemModal } from './components/RedeemModal';
import { RoomModal } from './components/RoomModal';
import { SettingsModal } from './components/SettingsModal';
import { ShopModal } from './components/ShopModal';
import {
  AVATAR_PRESETS,
  DIFFICULTY_MULTIPLIERS,
  MAP_DEFINITIONS,
  SHOP_GEAR_CATALOG,
  computePlayerCombatStats,
  expForNextLevel,
  getRankTierMeta,
  makeGearItemFromTemplate,
} from './data/gameData';
import { AetherfallEngine, type EngineHudSnapshot } from './game/AetherfallEngine';
import { calculateRankedPointsAward, getRankTierFromRp } from './game/combatMath';
import {
  clearLocalSession,
  createFreshDailyQuests,
  loadLocalSession,
  loginPlayerAccount,
  normalizeDailyQuests,
  savePlayerToCloud,
} from './services/playerService';
import {
  createMultiplayerRoom,
  joinMultiplayerRoom,
  leaveMultiplayerRoom,
  subscribeRoomRealtime,
  syncRoomPlayerRow,
  updateRoomMeta,
} from './services/roomService';
import type {
  ClassType,
  CloudSyncStatus,
  Difficulty,
  DropItemRuntime,
  GameModeType,
  GameSettings,
  PlayerProfile,
  QuickChatMessage,
  RankTier,
  RoomData,
  RoomPlayerState,
} from './types/game';

const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  shadowsAndFog: true,
  fpsLimit: 60,
  masterVolume: 0.75,
  bgmVolume: 0.45,
  sfxVolume: 0.8,
  muted: false,
  cameraSensitivity: 1.0,
  autoLockTarget: true,
  showFloatingDamage: true,
  buttonScale: 1.2,
  buttonOpacity: 0.95,
  edgePadding: 16,
};

const INITIAL_HUD: EngineHudSnapshot = {
  hp: 1000,
  maxHp: 1000,
  mp: 160,
  maxMp: 160,
  isDowned: false,
  downedTimer: 0,
  skillCooldowns: { Q: 0, E: 0, R: 0, dash: 0 },
  lockedTarget: null,
  bossInfo: null,
  waveText: 'Gelombang 1 / 5',
  monstersAlive: 0,
  nearbyDownedUser: null,
  reviveProgress: 0,
  floatingDamages: [],
  shieldRemaining: 0,
  buffRemaining: 0,
  comboStep: 1,
  ultimateCharge: 0,
  cinematicActive: false,
  gameMode: 'normal',
  rankedStage: 1,
  nearTrainingDummy: false,
  activeWeaponElement: 'Light',
  lobbyAnchors: {
    blacksmith: { x: 260, y: 360, visible: true },
    gacha: { x: 1120, y: 360, visible: true },
  },
  trainingDps: { dps: 0, totalDamage: 0, maxHit: 0, activeSeconds: 0 },
  radarData: {
    arenaRadius: 23,
    player: { x: 0, z: 3.2, rotY: Math.PI },
    allies: [],
    enemies: [],
  },
};

function createDemoPreviewProfile(): PlayerProfile {
  const sword = makeGearItemFromTemplate(SHOP_GEAR_CATALOG[0], 3);
  const armor = makeGearItemFromTemplate(
    SHOP_GEAR_CATALOG.find((g) => g.slot === 'armor') || SHOP_GEAR_CATALOG[1],
    3
  );
  return {
    id: 'demo_preview',
    username: 'fachry_demo',
    display_name: 'Fachry',
    bio: 'Ksatria Pelindung Aetherfall.',
    avatar_url: AVATAR_PRESETS[0].url,
    active_title: 'Penakluk Treant',
    unlocked_titles: ['Adventurer of Aetherfall', 'Penakluk Treant', 'Crown Seeker'],
    active_class: 'Paladin',
    level: 24,
    exp: 840,
    gold: 84520,
    summon_tickets: 24,
    equipped_weapon: sword.uid,
    equipped_armor: armor.uid,
    unlocked_maps: [1, 2, 3, 4, 5, 6, 7, 8],
    claimed_codes: [],
    gearItems: [sword, armor],
    meta: {
      crystals: 180,
      healthPotions: 5,
      manaElixirs: 3,
      equippedRelicUid: null,
      weaponPityEpic: 2,
      weaponPityLegendary: 12,
      armorPityEpic: 1,
      armorPityLegendary: 8,
      kills: 42,
      bossKills: 4,
      questsCleared: 6,
      rankedRp: 920,
      rankedTier: 'Gold',
      rankedHighestStage: 7,
      dailyQuests: createFreshDailyQuests(),
    },
  };
}

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() => Boolean(loadLocalSession()));
  const [settings, setSettings] = useState<GameSettings>(() => {
    try {
      const saved = localStorage.getItem('aetherfall_settings');
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('synced');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sceneMode, setSceneMode] = useState<'lobby' | 'battle'>('lobby');
  const [selectedMode, setSelectedMode] = useState<GameModeType>('normal');
  const [activeModal, setActiveModal] = useState<
    null | 'profile' | 'shop' | 'gacha' | 'dailyQuests' | 'room' | 'settings' | 'redeem' | 'leaderboard'
  >(null);

  const [currentRoom, setCurrentRoom] = useState<RoomData | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<RoomPlayerState[]>([]);
  const [quickChatMessages, setQuickChatMessages] = useState<QuickChatMessage[]>([]);
  const [battleHud, setBattleHud] = useState<EngineHudSnapshot>(INITIAL_HUD);
  const [rankedToast, setRankedToast] = useState<string | null>(null);
  const [battleResult, setBattleResult] = useState<
    null | {
      victory: boolean;
      mapId: number;
      goldEarned: number;
      expEarned: number;
      unlockedNext?: number;
      isRanked?: boolean;
      rankedStageCleared?: number;
      rpDelta?: number;
      newTier?: RankTier;
    }
  >(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AetherfallEngine | null>(null);
  const profileRef = useRef<PlayerProfile | null>(null);
  const roomRef = useRef<RoomData | null>(null);
  const roomPlayersRef = useRef<RoomPlayerState[]>([]);
  const selectedModeRef = useRef<GameModeType>('normal');
  const roomSubRef = useRef<ReturnType<typeof subscribeRoomRealtime> | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const rankedToastTimerRef = useRef<number | null>(null);

  profileRef.current = profile;
  roomRef.current = currentRoom;
  roomPlayersRef.current = roomPlayers;
  selectedModeRef.current = selectedMode;

  // Persistent Auto-Login on mount from localStorage (aetherfall_session), with optional ?autostart=1 preview mode
  useEffect(() => {
    const saved = loadLocalSession();
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    if (!saved) {
      if (autostart) {
        setProfile(createDemoPreviewProfile());
      }
      setRestoringSession(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const res = await loginPlayerAccount(saved.username, saved.pin);
      if (cancelled) return;
      if (res.profile) {
        setProfile(res.profile);
      } else {
        clearLocalSession();
        if (autostart) {
          setProfile(createDemoPreviewProfile());
        }
      }
      setRestoringSession(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Mirror primary game state on body for accessibility/verification
  useEffect(() => {
    if (!profile) {
      document.body.dataset.state = 'title';
    } else if (battleResult) {
      document.body.dataset.state = 'gameover';
    } else if (sceneMode === 'battle') {
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = 'lobby';
    }
  }, [profile, battleResult, sceneMode]);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const requestFullscreenAndLandscape = useCallback(() => {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
    const scr = screen as unknown as { orientation?: { lock?: (mode: string) => Promise<void> } };
    scr.orientation?.lock?.('landscape').catch(() => {});
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      requestFullscreenAndLandscape();
    }
  }, [requestFullscreenAndLandscape]);

  // Continuous Cloud Auto-Save whenever profile mutates (skipped for ephemeral demo preview)
  const updateProfileWithCloudSave = useCallback((updater: PlayerProfile | ((prev: PlayerProfile) => PlayerProfile)) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      profileRef.current = next;

      if (next.id === 'demo_preview') {
        setCloudStatus('synced');
        return next;
      }

      setCloudStatus('syncing');

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        const snapshot = profileRef.current;
        if (!snapshot) return;
        void (async () => {
          try {
            const ok = await savePlayerToCloud(snapshot);
            setCloudStatus(ok ? 'synced' : 'error');
          } catch {
            setCloudStatus('error');
          }
        })();
      }, 350);

      return next;
    });
  }, []);

  // Update settings & persist locally
  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem('aetherfall_settings', JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    soundEngine.updateSettings(next);
    engineRef.current?.applyGraphicsSettings(next);
  }, []);

  useEffect(() => {
    soundEngine.updateSettings(settings);
  }, [settings]);

  const grantRewards = useCallback(
    (
      goldGain: number,
      expGain: number,
      unlockMapId?: number,
      bossTitle?: string,
      isBossKill = false,
      isExpeditionClear = false,
      rankedPatch?: { rpDelta: number; stageReached: number }
    ) => {
      updateProfileWithCloudSave((prev) => {
        let level = prev.level;
        let exp = prev.exp + expGain;
        while (exp >= expForNextLevel(level)) {
          exp -= expForNextLevel(level);
          level += 1;
        }
        const unlockedMaps = [...prev.unlocked_maps];
        if (unlockMapId && !unlockedMaps.includes(unlockMapId)) {
          unlockedMaps.push(unlockMapId);
        }
        const titles = [...prev.unlocked_titles];
        if (bossTitle && !titles.includes(bossTitle)) {
          titles.push(bossTitle);
        }
        const curDaily = normalizeDailyQuests(prev.meta.dailyQuests);
        const nextRp = Math.max(0, (prev.meta.rankedRp ?? 0) + (rankedPatch?.rpDelta ?? 0));
        const nextTier = getRankTierFromRp(nextRp);
        const nextHighest = Math.max(prev.meta.rankedHighestStage ?? 0, rankedPatch?.stageReached ?? 0);

        return {
          ...prev,
          level,
          exp,
          gold: prev.gold + goldGain,
          unlocked_maps: unlockedMaps,
          unlocked_titles: titles,
          meta: {
            ...prev.meta,
            kills: prev.meta.kills + (isExpeditionClear || rankedPatch ? 0 : 1),
            bossKills: prev.meta.bossKills + (!isExpeditionClear && isBossKill ? 1 : 0),
            questsCleared: prev.meta.questsCleared + (isExpeditionClear ? 1 : 0),
            rankedRp: nextRp,
            rankedTier: nextTier,
            rankedHighestStage: nextHighest,
            dailyQuests: {
              ...curDaily,
              kills: curDaily.kills + (isExpeditionClear || rankedPatch ? 0 : 1),
              bossKills: curDaily.bossKills + (!isExpeditionClear && isBossKill ? 1 : 0),
              expeditions: curDaily.expeditions + (isExpeditionClear ? 1 : 0),
            },
          },
        };
      });
    },
    [updateProfileWithCloudSave]
  );

  const handleVictoryLocal = useCallback(
    (mapId: number, diff: Difficulty, isRanked = false, rankedStageCleared = 0) => {
      const mapDef = MAP_DEFINITIONS.find((m) => m.id === mapId) || MAP_DEFINITIONS[0];
      const mult = DIFFICULTY_MULTIPLIERS[diff].reward;

      if (isRanked) {
        const stages = Math.max(1, rankedStageCleared || 10);
        const goldEarned = Math.round(3200 * mult * (stages / 5));
        const expEarned = Math.round(1800 * mult * (stages / 5));
        const rpDelta = calculateRankedPointsAward(stages, true, diff);
        const prevRp = profileRef.current?.meta.rankedRp ?? 0;
        const newTier = getRankTierFromRp(prevRp + rpDelta);
        soundEngine.playSfx('legendary');
        grantRewards(goldEarned, expEarned, undefined, 'Ranked Sovereign', false, true, {
          rpDelta,
          stageReached: stages,
        });
        setBattleResult({
          victory: true,
          mapId,
          goldEarned,
          expEarned,
          isRanked: true,
          rankedStageCleared: stages,
          rpDelta,
          newTier,
        });
        return;
      }

      const goldEarned = Math.round(mapDef.rewardGold * mult);
      const expEarned = Math.round(mapDef.rewardExp * mult);
      const nextMap = mapId < 8 ? mapId + 1 : undefined;
      const titleMap: Record<number, string> = {
        1: 'Vale Liberator',
        2: 'Citadel Ascendant',
        3: 'Frostpeak Conqueror',
        4: 'Crypt Vanquisher',
        5: 'Swamp Bane',
        6: 'Abyssal Diver',
        7: 'Volcanis Forgemaster',
        8: 'Shadow of the Crown',
      };
      soundEngine.playSfx('legendary');
      grantRewards(goldEarned, expEarned, nextMap, titleMap[mapId], false, true);
      setBattleResult({ victory: true, mapId, goldEarned, expEarned, unlockedNext: nextMap });
    },
    [grantRewards]
  );

  // Initialize Three.js Engine once user logs in
  useEffect(() => {
    if (!profile || !canvasMountRef.current || engineRef.current) return;

    const engine = new AetherfallEngine(canvasMountRef.current, profile, settings, {
      onHudUpdate: (snap) => setBattleHud(snap),
      onPickupDrop: (drop: DropItemRuntime) => {
        updateProfileWithCloudSave((prev) => ({
          ...prev,
          gold: prev.gold + (drop.type === 'gold' ? drop.amount : 0),
          summon_tickets: prev.summon_tickets + (drop.type === 'ticket' ? drop.amount : 0),
        }));
      },
      onMonsterKilled: (isBoss: boolean) => {
        grantRewards(0, isBoss ? 140 : 32, undefined, undefined, isBoss);
      },
      onBroadcastMove: (payload) => {
        const curUser = profileRef.current?.username;
        if (!curUser || !roomSubRef.current) return;
        roomSubRef.current.sendMove({
          username: curUser,
          x: payload.x,
          z: payload.z,
          rotY: payload.rotY,
          hp: payload.hp,
          maxHp: payload.maxHp,
          isDowned: payload.isDowned,
          anim: payload.anim,
          activeClass: profileRef.current?.active_class || 'Paladin',
          shieldActive: payload.shieldActive,
          buffActive: payload.buffActive,
        });
      },
      onBroadcastMonsters: (monsters) => {
        roomSubRef.current?.sendMonsters(monsters);
      },
      onBroadcastMonsterDamage: (monsterId, damage, isCrit) => {
        const curUser = profileRef.current?.username || 'player';
        roomSubRef.current?.sendMonsterDamage({ monsterId, damage, isCrit, fromUser: curUser });
      },
      onBroadcastDrops: (drops) => {
        roomSubRef.current?.sendDrops(drops);
      },
      onBroadcastTeamEffect: (kind, amount, targetUser) => {
        const curUser = profileRef.current?.username || 'player';
        roomSubRef.current?.sendTeamEffect({ kind, amount, targetUser, fromUser: curUser });
      },
      onRankedStageClear: (stageCleared: number) => {
        const bonusGold = stageCleared * 280;
        const bonusExp = stageCleared * 110;
        soundEngine.playSfx('legendary');
        grantRewards(bonusGold, bonusExp, undefined, undefined, false, false, {
          rpDelta: 0,
          stageReached: stageCleared,
        });
        setRankedToast(
          `STAGE ${stageCleared} SELESAI! (+${bonusGold.toLocaleString()} Gold) · Memasuki Stage ${Math.min(10, stageCleared + 1)}...`
        );
        if (rankedToastTimerRef.current !== null) window.clearTimeout(rankedToastTimerRef.current);
        rankedToastTimerRef.current = window.setTimeout(() => setRankedToast(null), 3200);
      },
      onMapVictory: (mapId, diff, isRanked, rankedStageCleared) => {
        roomSubRef.current?.sendVictory({ mapId, difficulty: diff });
        handleVictoryLocal(mapId, diff, Boolean(isRanked), rankedStageCleared || 0);
      },
      onAllPlayersDowned: (isRanked, rankedStageCleared) => {
        if (isRanked) {
          const cleared = Math.max(0, rankedStageCleared || 0);
          const diff = roomRef.current?.difficulty || 'Normal';
          const rpDelta = calculateRankedPointsAward(cleared, false, diff);
          const prevRp = profileRef.current?.meta.rankedRp ?? 0;
          const newTier = getRankTierFromRp(prevRp + rpDelta);
          const goldEarned = cleared * 150;
          const expEarned = cleared * 65;
          grantRewards(goldEarned, expEarned, undefined, undefined, false, false, {
            rpDelta,
            stageReached: cleared,
          });
          setBattleResult({
            victory: false,
            mapId: roomRef.current?.map_id || 1,
            goldEarned,
            expEarned,
            isRanked: true,
            rankedStageCleared: cleared,
            rpDelta,
            newTier,
          });
          return;
        }
        setBattleResult({ victory: false, mapId: roomRef.current?.map_id || 1, goldEarned: 0, expEarned: 0 });
      },
    });

    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    const battleParam = Number(params.get('battle') || '0');
    const waveParam = Number(params.get('wave') || '1');
    const modeParam = params.get('mode');
    const stageParam = Number(params.get('stage') || '1');
    if (params.get('autostart') === '1' && modeParam === 'ranked') {
      const initStage = stageParam >= 1 && stageParam <= 10 ? stageParam : 1;
      setSelectedMode('ranked');
      setCurrentRoom({
        room_code: 'RANKD',
        host_username: profile.username,
        map_id: 8,
        difficulty: 'Hard',
        status: 'playing',
        max_players: 1,
      });
      setSceneMode('battle');
      engine.startRankedMode('Hard', true, 1, initStage);
    } else if (params.get('autostart') === '1' && battleParam >= 1 && battleParam <= 8) {
      setCurrentRoom({
        room_code: 'SOLO',
        host_username: profile.username,
        map_id: battleParam,
        difficulty: 'Nightmare',
        status: 'playing',
        max_players: 1,
      });
      setSceneMode('battle');
      engine.startBattleMap(battleParam, 'Nightmare', true, 1, waveParam >= 1 && waveParam <= 5 ? waveParam : 1);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Intentionally initialize once upon login; profile/settings synced via engine methods
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(profile)]);

  // Sync profile changes to 3D rig
  useEffect(() => {
    if (profile && engineRef.current) {
      engineRef.current.updateProfile(profile);
    }
  }, [profile]);

  // Room Subscription Helper
  const attachRoomSubscription = useCallback(
    (room: RoomData, initialPlayers: RoomPlayerState[]) => {
      if (roomSubRef.current) {
        roomSubRef.current.unsubscribe();
        roomSubRef.current = null;
      }
      setCurrentRoom(room);
      setRoomPlayers(initialPlayers);
      engineRef.current?.syncRemotePlayers(initialPlayers);

      const sub = subscribeRoomRealtime(room.room_code, {
        onPlayersList: (players) => {
          setRoomPlayers(players);
          engineRef.current?.syncRemotePlayers(players);
        },
        onRoomChange: (updatedRoom) => {
          setCurrentRoom(updatedRoom);
          if (updatedRoom.status === 'playing') {
            setActiveModal(null);
            setBattleResult(null);
            setSceneMode('battle');
            const isHost = updatedRoom.host_username === profileRef.current?.username;
            if (selectedModeRef.current === 'ranked') {
              engineRef.current?.startRankedMode(
                updatedRoom.difficulty,
                isHost,
                Math.max(1, roomPlayersRef.current.length),
                1
              );
            } else {
              engineRef.current?.startBattleMap(
                updatedRoom.map_id,
                updatedRoom.difficulty,
                isHost,
                Math.max(1, roomPlayersRef.current.length)
              );
            }
          } else if (updatedRoom.status === 'lobby') {
            setSceneMode('lobby');
            engineRef.current?.enterLobby();
          }
        },
        onPlayerMove: (p) => {
          engineRef.current?.applyRemoteMove(p);
          setRoomPlayers((prev) =>
            prev.map((rp) =>
              rp.username === p.username
                ? { ...rp, current_hp: p.hp, max_hp: p.maxHp, is_downed: p.isDowned }
                : rp
            )
          );
        },
        onMonstersSync: (monsters) => engineRef.current?.applyRemoteMonsters(monsters),
        onMonsterDamage: (d) => engineRef.current?.applyRemoteMonsterDamage(d.monsterId, d.damage, d.isCrit),
        onDropsSync: (drops) => engineRef.current?.applyRemoteDrops(drops),
        onTeamEffect: (eff) => engineRef.current?.applyRemoteTeamEffect(eff),
        onVictory: (v) => handleVictoryLocal(v.mapId, v.difficulty),
        onQuickChat: (msg) => {
          setQuickChatMessages((prev) => [
            ...prev.slice(-14),
            {
              id: msg.id,
              sender: msg.sender,
              classType: (msg.classType as ClassType) || 'Paladin',
              text: msg.text,
              timestamp: msg.timestamp,
            },
          ]);
        },
      });

      roomSubRef.current = sub;
    },
    [handleVictoryLocal]
  );

  const handleSendQuickChat = useCallback((text: string) => {
    const cur = profileRef.current;
    if (!cur) return;
    const msg: QuickChatMessage = {
      id: `qc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: cur.display_name,
      classType: cur.active_class,
      text,
      timestamp: Date.now(),
    };
    setQuickChatMessages((prev) => [...prev.slice(-14), msg]);
    roomSubRef.current?.sendQuickChat(msg);
  }, []);

  // Clean up room on unload
  useEffect(() => {
    return () => {
      roomSubRef.current?.unsubscribe();
    };
  }, []);

  const handleSelectClass = (cls: ClassType) => {
    if (!profile) return;
    soundEngine.playSfx('click');
    const updated = { ...profile, active_class: cls };
    updateProfileWithCloudSave(updated);
    if (currentRoom) {
      const stats = computePlayerCombatStats(updated);
      syncRoomPlayerRow(currentRoom.room_code, updated.username, {
        active_class: cls,
        max_hp: stats.maxHp,
        current_hp: stats.maxHp,
        gear_score: stats.gearScore,
      });
    }
  };

  const handleCreateRoom = async (mapId: number, difficulty: Difficulty, maxPlayers: number): Promise<string | null> => {
    if (!profile) return 'Belum login';
    const res = await createMultiplayerRoom({ player: profile, mapId, difficulty, maxPlayers });
    if (res.error || !res.room || !res.players) return res.error || 'Gagal membuat room.';
    attachRoomSubscription(res.room, res.players);
    return null;
  };

  const handleJoinRoom = async (code: string): Promise<string | null> => {
    if (!profile) return 'Belum login';
    const res = await joinMultiplayerRoom(profile, code);
    if (res.error || !res.room || !res.players) return res.error || 'Gagal masuk room.';
    attachRoomSubscription(res.room, res.players);
    return null;
  };

  const handleLeaveRoom = async () => {
    if (currentRoom && profile) {
      await leaveMultiplayerRoom(currentRoom.room_code, profile.username);
    }
    roomSubRef.current?.unsubscribe();
    roomSubRef.current = null;
    setCurrentRoom(null);
    setRoomPlayers([]);
    engineRef.current?.syncRemotePlayers([]);
  };

  const handleStartSoloExpedition = (mapId: number, difficulty: Difficulty, mode: GameModeType) => {
    if (!profile) return;
    setSelectedMode(mode);
    setActiveModal(null);
    setBattleResult(null);
    setCurrentRoom({
      room_code: mode === 'ranked' ? 'RANKD' : 'SOLO',
      host_username: profile.username,
      map_id: mapId,
      difficulty,
      status: 'playing',
      max_players: 1,
    });
    setSceneMode('battle');
    if (mode === 'ranked') {
      engineRef.current?.startRankedMode(difficulty, true, 1, 1);
    } else {
      engineRef.current?.startBattleMap(mapId, difficulty, true, 1);
    }
  };

  const handleStartExpedition = () => {
    if (!currentRoom || !profile) return;
    setActiveModal(null);
    setBattleResult(null);
    setSceneMode('battle');
    void updateRoomMeta(currentRoom.room_code, { status: 'playing' }).catch(() => {});
    const isHost = currentRoom.host_username === profile.username;
    if (selectedMode === 'ranked') {
      engineRef.current?.startRankedMode(currentRoom.difficulty, isHost, Math.max(1, roomPlayers.length), 1);
    } else {
      engineRef.current?.startBattleMap(
        currentRoom.map_id,
        currentRoom.difficulty,
        isHost,
        Math.max(1, roomPlayers.length)
      );
    }
  };

  const handleExitBattleToLobby = () => {
    setBattleResult(null);
    setRankedToast(null);
    setSceneMode('lobby');
    if (currentRoom && (currentRoom.room_code === 'SOLO' || currentRoom.room_code === 'RANKD')) {
      setCurrentRoom(null);
    } else if (currentRoom && profile && currentRoom.host_username === profile.username) {
      void updateRoomMeta(currentRoom.room_code, { status: 'lobby' }).catch(() => {});
    }
    engineRef.current?.enterLobby();
  };

  const handleLogout = async () => {
    clearLocalSession();
    await handleLeaveRoom();
    soundEngine.stopBgm();
    setActiveModal(null);
    setSceneMode('lobby');
    setProfile(null);
  };

  const handleUsePotion = () => {
    if (!profile || profile.meta.healthPotions <= 0) return;
    engineRef.current?.triggerUsePotion();
    updateProfileWithCloudSave((prev) => ({
      ...prev,
      meta: { ...prev.meta, healthPotions: Math.max(0, prev.meta.healthPotions - 1) },
    }));
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#080a0f]">
      <OrientationOverlay />

      {restoringSession ? (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#07090f] px-6 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 shadow-[0_0_24px_rgba(245,158,11,0.25)]">
            <Shield className="h-7 w-7 animate-pulse text-amber-300" />
          </div>
          <p className="font-display text-lg font-bold text-amber-300">Memuat data petualang...</p>
          <p className="mt-1 text-xs text-stone-400">Menyinkronkan progres akun dari Cloud Aetherfall</p>
        </div>
      ) : !profile ? (
        <AuthScreen
          onAuthenticated={(p) => setProfile(p)}
          onRequestFullscreen={requestFullscreenAndLandscape}
        />
      ) : (
        <>
          {/* Dedicated 3D WebGL Viewport */}
          <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

          {rankedToast && sceneMode === 'battle' && (
            <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-40">
              <div className="df-frame-gold rounded-sm px-5 py-2 font-display text-xs sm:text-sm font-black tracking-wider text-[#fef3c7] uppercase shadow-2xl">
                {rankedToast}
              </div>
            </div>
          )}

          {sceneMode === 'lobby' ? (
            <LobbyHud
              profile={profile}
              settings={settings}
              hud={battleHud}
              cloudStatus={cloudStatus}
              isFullscreen={isFullscreen}
              currentRoom={currentRoom}
              roomPlayers={roomPlayers}
              onToggleFullscreen={toggleFullscreen}
              onSelectClass={handleSelectClass}
              onOpenProfile={() => setActiveModal('profile')}
              onOpenShop={() => setActiveModal('shop')}
              onOpenGacha={() => setActiveModal('gacha')}
              onOpenDailyQuests={() => setActiveModal('dailyQuests')}
              onOpenRedeem={() => setActiveModal('redeem')}
              onOpenLeaderboard={() => setActiveModal('leaderboard')}
              onOpenRoom={() => setActiveModal('room')}
              onOpenSettings={() => setActiveModal('settings')}
              onAttack={() => engineRef.current?.triggerBasicAttack()}
              onDash={() => engineRef.current?.triggerDash()}
              onSkill={(k) => engineRef.current?.triggerSkill(k)}
              onToggleLock={() => engineRef.current?.toggleLockOn()}
              onResetDps={() => engineRef.current?.resetTrainingDps()}
              onJoystickMove={(x, y) => engineRef.current?.setJoystick(x, y)}
            />
          ) : (
            <BattleHud
              profile={profile}
              settings={settings}
              mapId={currentRoom?.map_id || 1}
              difficulty={currentRoom?.difficulty || 'Normal'}
              hud={battleHud}
              roomPlayers={roomPlayers}
              cloudStatus={cloudStatus}
              isFullscreen={isFullscreen}
              quickChatMessages={quickChatMessages}
              onSendQuickChat={handleSendQuickChat}
              onToggleFullscreen={toggleFullscreen}
              onOpenSettings={() => setActiveModal('settings')}
              onExitToLobby={handleExitBattleToLobby}
              onJoystickMove={(x, y) => engineRef.current?.setJoystick(x, y)}
              onAttack={() => engineRef.current?.triggerBasicAttack()}
              onDash={() => engineRef.current?.triggerDash()}
              onSkill={(k) => engineRef.current?.triggerSkill(k)}
              onUltimate={() => engineRef.current?.triggerUltimate()}
              onPotion={handleUsePotion}
              onToggleLock={() => engineRef.current?.toggleLockOn()}
              onRevive={() => engineRef.current?.tryReviveNearby()}
            />
          )}

          {/* Lobby & System Modals */}
          {activeModal === 'profile' && (
            <ProfileModal
              profile={profile}
              onUpdateProfile={(next) => updateProfileWithCloudSave(next)}
              onLogout={handleLogout}
              onClose={() => setActiveModal(null)}
            />
          )}

          {activeModal === 'shop' && (
            <ShopModal
              profile={profile}
              onUpdateProfile={(next) => updateProfileWithCloudSave(next)}
              onClose={() => setActiveModal(null)}
            />
          )}

          {activeModal === 'gacha' && (
            <GachaModal
              profile={profile}
              onUpdateProfile={(next) => updateProfileWithCloudSave(next)}
              onClose={() => setActiveModal(null)}
            />
          )}

          {activeModal === 'dailyQuests' && (
            <DailyQuestModal
              profile={profile}
              onUpdateProfile={(next) => updateProfileWithCloudSave(next)}
              onClose={() => setActiveModal(null)}
            />
          )}

          {activeModal === 'redeem' && (
            <RedeemModal
              profile={profile}
              onUpdateProfile={(next) => updateProfileWithCloudSave(next)}
              onClose={() => setActiveModal(null)}
            />
          )}

          {activeModal === 'leaderboard' && (
            <RankedLeaderboardModal
              profile={profile}
              onClose={() => setActiveModal(null)}
            />
          )}

          {activeModal === 'settings' && (
            <SettingsModal
              settings={settings}
              profile={profile}
              onUpdateSettings={handleUpdateSettings}
              onUpdateProfile={(next) => updateProfileWithCloudSave(next)}
              onClose={() => setActiveModal(null)}
            />
          )}

          {activeModal === 'room' && (
            <RoomModal
              profile={profile}
              currentRoom={currentRoom}
              roomPlayers={roomPlayers}
              selectedMode={selectedMode}
              onSelectMode={setSelectedMode}
              onStartSoloExpedition={handleStartSoloExpedition}
              onCreateRoom={handleCreateRoom}
              onJoinRoom={handleJoinRoom}
              onLeaveRoom={handleLeaveRoom}
              onUpdateRoomConfig={async (mapId, difficulty) => {
                if (currentRoom) {
                  await updateRoomMeta(currentRoom.room_code, { map_id: mapId, difficulty });
                }
              }}
              onToggleReady={async () => {
                if (!currentRoom) return;
                const me = roomPlayers.find((p) => p.username === profile.username);
                await syncRoomPlayerRow(currentRoom.room_code, profile.username, { is_ready: !me?.is_ready });
              }}
              onStartExpedition={handleStartExpedition}
              onClose={() => setActiveModal(null)}
            />
          )}

          {/* Victory / Defeat Result Overlay */}
          {battleResult && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
              <div
                className={`w-full max-w-md rounded-sm p-6 text-center shadow-2xl ${
                  battleResult.victory ? 'df-frame' : 'df-boss-bar-ornate'
                }`}
              >
                {battleResult.victory ? (
                  <>
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[#C8A96E] bg-amber-500/20">
                      <Trophy className="h-7 w-7 text-[#f2d492]" />
                    </div>
                    <h2 className="font-display text-2xl font-extrabold text-[#f2d492]">
                      {battleResult.isRanked ? 'Ranked 10 Stage Selesai!' : 'Kemenangan Agung!'}
                    </h2>
                    <p className="mt-1 text-xs text-stone-300">
                      {battleResult.isRanked
                        ? 'Seluruh 10 Stage Ranked & Malakor The Fallen King berhasil ditaklukkan!'
                        : `Boss wilayah ${MAP_DEFINITIONS.find((m) => m.id === battleResult.mapId)?.name} berhasil ditaklukkan!`}
                    </p>
                    <div className="my-4 grid grid-cols-2 gap-2.5 text-xs font-mono-num">
                      <div className="rounded-sm border border-[#C8A96E]/30 bg-[#090c13] p-3">
                        <div className="text-stone-400">Gold Hadiah</div>
                        <div className="text-base font-bold text-[#f2d492]">+{battleResult.goldEarned.toLocaleString()}</div>
                      </div>
                      <div className="rounded-sm border border-[#C8A96E]/30 bg-[#090c13] p-3">
                        <div className="text-stone-400">EXP Diperoleh</div>
                        <div className="text-base font-bold text-sky-300">+{battleResult.expEarned.toLocaleString()}</div>
                      </div>
                    </div>
                    {battleResult.isRanked && typeof battleResult.rpDelta === 'number' && battleResult.newTier && (
                      <div className={`mb-4 flex items-center justify-center gap-2 rounded-sm border px-3 py-2 text-xs ${getRankTierMeta(battleResult.newTier).border} ${getRankTierMeta(battleResult.newTier).bg}`}>
                        <RankTierEmblem tier={battleResult.newTier} className="h-5 w-5" />
                        <span className="font-mono-num font-bold text-amber-200">
                          +{battleResult.rpDelta} RP · Tier {battleResult.newTier}
                        </span>
                      </div>
                    )}
                    {battleResult.unlockedNext && (
                      <div className="mb-4 rounded-sm border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
                        Map Baru Terbuka: {MAP_DEFINITIONS.find((m) => m.id === battleResult.unlockedNext)?.name}!
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-rose-500/60 bg-rose-950/50">
                      <RotateCcw className="h-7 w-7 text-rose-300" />
                    </div>
                    <h2 className="font-display text-2xl font-extrabold text-rose-300">
                      {battleResult.isRanked ? 'Ranked Terhenti' : 'Ekspedisi Gagal'}
                    </h2>
                    <p className="mt-1 mb-4 text-xs text-stone-300">
                      {battleResult.isRanked
                        ? `Berhasil mencapai Stage ${(battleResult.rankedStageCleared ?? 0) + 1} (${battleResult.rankedStageCleared ?? 0} Stage tuntas).`
                        : 'Seluruh anggota squad tumbang. Tingkatkan gear di Pandai Besi dan coba kembali!'}
                    </p>
                    {battleResult.isRanked && typeof battleResult.rpDelta === 'number' && battleResult.rpDelta > 0 && battleResult.newTier && (
                      <div className={`mb-4 flex items-center justify-center gap-2 rounded-sm border px-3 py-2 text-xs ${getRankTierMeta(battleResult.newTier).border} ${getRankTierMeta(battleResult.newTier).bg}`}>
                        <RankTierEmblem tier={battleResult.newTier} className="h-5 w-5" />
                        <span className="font-mono-num font-bold text-amber-200">
                          +{battleResult.rpDelta} RP · Tier {battleResult.newTier}
                        </span>
                      </div>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={handleExitBattleToLobby}
                  className="df-frame-gold w-full rounded-sm py-2.5 font-display text-sm font-black tracking-wider text-[#fef3c7] uppercase hover:brightness-110"
                >
                  Kembali ke Lobi Safe Zone
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
