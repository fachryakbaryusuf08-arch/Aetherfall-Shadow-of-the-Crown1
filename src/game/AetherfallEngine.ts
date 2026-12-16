import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  CLASS_DEFINITIONS,
  DIFFICULTY_MULTIPLIERS,
  ELEMENT_META,
  MAP_DEFINITIONS,
  computePlayerCombatStats,
} from '../data/gameData';
import { soundEngine, type FootstepSurface } from '../audio/soundEngine';
import {
  advanceComboStep,
  applyStunGaugeHit,
  calculateElementalHit,
  computeRankedStageParams,
  computeSoftAutoTargetYaw,
  computeUltimateChargeGain,
  normalizeAngleDelta,
  shouldTriggerPhase2Enrage,
  computeHazardTickDamage,
  PERFECT_DODGE_COOLDOWN,
  PERFECT_DODGE_ULT_GAIN,
  type RankedStageParams,
} from './combatMath';
import { buildBattleMapEnvironment, buildLobbyEnvironment, type AnimatedEnvHandle } from './maps';
import {
  animateHeroRig,
  animateMonsterRig,
  createHeroCharacterRig,
  createMonsterMeshRig,
  createTrainingDummyRig,
  type HeroRig,
  type MonsterMeshRig,
} from './models';
import { createContactShadowTexture, createRunicTelegraphTexture, getSoftGlowParticleTexture } from './textures';
import type {
  ClassType,
  Difficulty,
  DropItemRuntime,
  ElementType,
  FloatingDamageText,
  GameModeType,
  GameSettings,
  MonsterRuntime,
  PlayerProfile,
  Rarity,
  RoomPlayerState,
} from '../types/game';

export interface EngineHudSnapshot {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  isDowned: boolean;
  downedTimer: number;
  skillCooldowns: { Q: number; E: number; R: number; dash: number };
  lockedTarget: {
    id: string;
    name: string;
    hp: number;
    maxHp: number;
    isBoss: boolean;
    weaknessElement?: ElementType;
    burnActive?: boolean;
    chillActive?: boolean;
  } | null;
  bossInfo: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    enraged?: boolean;
    weaknessElement?: ElementType;
    stunGauge: number;
    maxStunGauge: number;
    burnActive?: boolean;
    chillActive?: boolean;
  } | null;
  waveText: string;
  monstersAlive: number;
  nearbyDownedUser: string | null;
  reviveProgress: number;
  floatingDamages: FloatingDamageText[];
  shieldRemaining: number;
  buffRemaining: number;
  comboStep: 1 | 2 | 3;
  ultimateCharge: number;
  cinematicActive: boolean;
  gameMode: GameModeType;
  rankedStage: number;
  nearTrainingDummy: boolean;
  activeWeaponElement: ElementType;
  lobbyAnchors: {
    blacksmith: { x: number; y: number; visible: boolean };
    gacha: { x: number; y: number; visible: boolean };
  };
  trainingDps: {
    dps: number;
    totalDamage: number;
    maxHit: number;
    activeSeconds: number;
  };
  radarData: {
    arenaRadius: number;
    player: { x: number; z: number; rotY: number };
    allies: { username: string; x: number; z: number; classType: ClassType }[];
    enemies: { x: number; z: number; isBoss: boolean; isMiniBoss?: boolean }[];
  };
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: EngineHudSnapshot) => void;
  onPickupDrop: (drop: DropItemRuntime) => void;
  onMonsterKilled: (isBoss: boolean) => void;
  onBroadcastMove: (payload: {
    x: number;
    z: number;
    rotY: number;
    hp: number;
    maxHp: number;
    isDowned: boolean;
    anim: string;
    shieldActive: boolean;
    buffActive: boolean;
  }) => void;
  onBroadcastMonsters: (monsters: MonsterRuntime[]) => void;
  onBroadcastMonsterDamage: (monsterId: string, damage: number, isCrit: boolean) => void;
  onBroadcastDrops: (drops: DropItemRuntime[]) => void;
  onBroadcastTeamEffect: (kind: 'heal' | 'shield' | 'buff' | 'revive', amount?: number, targetUser?: string) => void;
  onMapVictory: (mapId: number, difficulty: Difficulty, isRanked?: boolean, rankedStageCleared?: number) => void;
  onAllPlayersDowned: (isRanked?: boolean, rankedStageCleared?: number) => void;
  onRankedStageClear?: (stageCleared: number) => void;
}

interface VfxMesh {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  growSpeed?: number;
  riseSpeed?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  fadeMat?: THREE.Material;
}

interface EnemyProjectile {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  atk: number;
  life: number;
}

const _vec3A = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _camLook = new THREE.Vector3();

/** Buang geometry + material (bukan texture shared) supaya memori GPU tidak bocor. */
function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && !(child as THREE.Sprite).isSprite) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}

const AMBIENT_CONFIGS: Record<
  number,
  { color: number; size: number; opacity: number; kind: 'rise' | 'fall' | 'drift'; additive: boolean }
> = {
  0: { color: 0xfde68a, size: 0.28, opacity: 0.55, kind: 'drift', additive: true },
  1: { color: 0xd9f99d, size: 0.3, opacity: 0.7, kind: 'drift', additive: true },
  2: { color: 0x7dd3fc, size: 0.3, opacity: 0.65, kind: 'drift', additive: true },
  3: { color: 0xffffff, size: 0.26, opacity: 0.9, kind: 'fall', additive: false },
  4: { color: 0xa5b4fc, size: 0.32, opacity: 0.55, kind: 'drift', additive: true },
  5: { color: 0xf87171, size: 0.26, opacity: 0.75, kind: 'rise', additive: true },
  6: { color: 0x5eead4, size: 0.3, opacity: 0.6, kind: 'rise', additive: true },
  7: { color: 0xfb923c, size: 0.26, opacity: 0.85, kind: 'rise', additive: true },
  8: { color: 0xc084fc, size: 0.34, opacity: 0.65, kind: 'drift', additive: true },
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class AetherfallEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private isSoftwareGl: boolean;
  private shadowTex: THREE.Texture;
  private runicTelegraphTex: THREE.CanvasTexture;

  private mode: 'lobby' | 'battle' = 'lobby';
  private gameMode: GameModeType = 'normal';
  private rankedStage = 1;
  private mapId = 1;
  private difficulty: Difficulty = 'Normal';
  private isHost = true;

  private envHandle: AnimatedEnvHandle | null = null;
  private playerRig: HeroRig | null = null;
  private lobbyCompanionRigs: HeroRig[] = [];
  private remoteRigs = new Map<
    string,
    {
      rig: HeroRig;
      targetX: number;
      targetZ: number;
      targetRotY: number;
      anim: string;
      isDowned: boolean;
      classType: ClassType;
      prevX: number;
      prevZ: number;
    }
  >();
  private monsterRigs = new Map<string, MonsterMeshRig>();
  private telegraphMeshes = new Map<string, THREE.Group>();
  private dropMeshes = new Map<string, THREE.Mesh>();
  private vfxList: VfxMesh[] = [];
  private dyingRigs: Array<{
    rig: MonsterMeshRig;
    t: number;
    dur: number;
    tilt: number;
    mats: Array<{ m: THREE.Material; base: number }>;
  }> = [];
  private ambientPoints: THREE.Points | null = null;
  private ambientVel: Float32Array | null = null;
  private ambientSeed: Float32Array | null = null;
  private ambientKind: 'rise' | 'fall' | 'drift' = 'drift';
  private ambientKey = '';
  private perfectDodgeCd = 0;
  private flashBase = new WeakMap<THREE.MeshStandardMaterial, { c: THREE.Color; i: number }>();
  private enemyProjectiles: EnemyProjectile[] = [];

  private lockReticle: THREE.Group;

  // Player state
  private profile: PlayerProfile;
  private settings: GameSettings;
  private callbacks: EngineCallbacks;

  private playerX = 0;
  private playerZ = 3;
  private playerRotY = Math.PI;
  private playerVelX = 0;
  private playerVelZ = 0;
  private hp = 1000;
  private maxHp = 1000;
  private mp = 160;
  private maxMp = 160;
  private isDowned = false;
  private downedTimer = 0;
  private invulnTimer = 0;
  private dashTimer = 0;
  private readonly dashDuration = 0.28;
  private dashAfterimageTimer = 0;
  private dashDirX = 0;
  private dashDirZ = 0;
  private staggerTimer = 0;
  private staggerKnockX = 0;
  private staggerKnockZ = 0;
  private hitStopTimer = 0;
  private attackAnimTimer = 0;
  private attackAnimDuration = 0.32;
  private upperAction: 'none' | 'attack' | 'skill1' | 'skill2' | 'skill3' = 'none';
  private comboStep: 1 | 2 | 3 = 1;
  private comboResetTimer = 0;
  private cameraShakeTimer = 0;
  private cameraShakeIntensity = 0;
  private ultimateCharge = 0;
  private cinematicTimer = 0;

  private skillCooldowns = { Q: 0, E: 0, R: 0, dash: 0 };
  private shieldTimer = 0;
  private buffTimer = 0;
  private poisonTickTimer = 0;
  private lavaTickTimer = 0;
  private reviveProgress = 0;

  // Lobby Training Dummy & DPS state
  private nearTrainingDummy = false;
  private dummyTotalDamage = 0;
  private dummyMaxHit = 0;
  private dummyFirstHitMs = 0;
  private dummyLastHitMs = 0;
  private dummyRecentHits: { timeMs: number; dmg: number }[] = [];

  // Camera orbit angles (Over-the-shoulder + smooth chase)
  private camYaw = 0;
  private camPitch = 0.28;
  private camPointerId: number | null = null;
  private camUserDragPauseTimer = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private joyX = 0;
  private joyY = 0;
  private lockedMonsterId: string | null = null;

  // Combat entities
  private monsters: MonsterRuntime[] = [];
  private drops: DropItemRuntime[] = [];
  private wave = 1;
  private victorySent = false;
  private defeatSent = false;
  private squadCount = 1;

  private floatingDamages: (FloatingDamageText & { worldPos: THREE.Vector3; ttl: number })[] = [];

  private frameId = 0;
  private disposed = false;
  private lastFrameRenderMs = 0;
  private hudEmitTimer = 0;
  private netSyncTimer = 0;
  private hostMonsterSyncTimer = 0;

  constructor(
    container: HTMLElement,
    profile: PlayerProfile,
    settings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.profile = profile;
    this.settings = settings;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareGl();
    document.documentElement.dataset.softwareGl = String(this.isSoftwareGl);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, w / Math.max(1, h), 0.1, 240);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.85, 0.6, 0.75);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    this.shadowTex = createContactShadowTexture();
    this.runicTelegraphTex = createRunicTelegraphTexture();

    // Glowing Crimson Red Lock-On Target Indicator at enemy feet
    this.lockReticle = new THREE.Group();
    const outerRedRing = new THREE.Mesh(
      new THREE.RingGeometry(1.12, 1.38, 36),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      })
    );
    outerRedRing.rotation.x = -Math.PI / 2;
    const innerRedRing = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 0.96, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfca5a5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    innerRedRing.rotation.x = -Math.PI / 2;
    this.lockReticle.add(outerRedRing, innerRedRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(
        new THREE.PlaneGeometry(0.14, 0.42),
        new THREE.MeshBasicMaterial({ color: 0xf87171, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false })
      );
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = -a;
      tick.position.set(Math.sin(a) * 1.38, 0.01, Math.cos(a) * 1.38);
      this.lockReticle.add(tick);
    }
    this.lockReticle.visible = false;
    this.scene.add(this.lockReticle);

    this.applyGraphicsSettings(settings);
    this.rebuildPlayerRig();
    this.enterLobby();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.startLoop();
  }

  public applyGraphicsSettings(settings: GameSettings) {
    this.settings = settings;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else {
      const qRatio =
        settings.graphicsQuality === 'low'
          ? 0.85
          : settings.graphicsQuality === 'medium'
          ? Math.min(window.devicePixelRatio, 1.35)
          : Math.min(window.devicePixelRatio, 2);
      this.renderer.setPixelRatio(qRatio);
      this.renderer.shadowMap.enabled = settings.shadowsAndFog;
    }
    if (this.mode === 'lobby') {
      this.scene.fog = settings.shadowsAndFog ? new THREE.FogExp2(0x111521, 0.015) : null;
    } else {
      const mapDef = MAP_DEFINITIONS.find((m) => m.id === this.mapId) || MAP_DEFINITIONS[0];
      this.scene.fog = settings.shadowsAndFog ? new THREE.FogExp2(mapDef.fogHex, mapDef.fogDensity) : null;
    }
  }

  public updateProfile(profile: PlayerProfile) {
    const classChanged = profile.active_class !== this.profile.active_class;
    const weaponRarity = this.getEquippedWeaponRarity(profile);
    const oldRarity = this.getEquippedWeaponRarity(this.profile);
    this.profile = profile;

    const stats = computePlayerCombatStats(profile);
    const hpRatio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.maxHp = stats.maxHp;
    this.maxMp = stats.maxMp;
    this.hp = this.mode === 'lobby' ? this.maxHp : Math.min(this.maxHp, Math.max(1, Math.round(this.maxHp * hpRatio)));
    if (this.mode === 'lobby') this.mp = this.maxMp;

    if (classChanged || weaponRarity !== oldRarity) {
      this.rebuildPlayerRig();
    }
  }

  private getEquippedWeaponRarity(p: PlayerProfile): Rarity {
    const w = p.gearItems.find((i) => i.uid === p.equipped_weapon);
    return w?.rarity || 'Common';
  }

  private rebuildPlayerRig() {
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerRig = createHeroCharacterRig(
      this.profile.active_class,
      this.getEquippedWeaponRarity(this.profile),
      this.shadowTex,
      !this.isSoftwareGl
    );
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.scene.add(this.playerRig.root);
    if (this.mode === 'lobby') {
      this.rebuildLobbyCompanions();
    }
  }

  private clearLobbyCompanions() {
    for (const rig of this.lobbyCompanionRigs) {
      this.scene.remove(rig.root);
    }
    this.lobbyCompanionRigs = [];
  }

  private rebuildLobbyCompanions() {
    this.clearLobbyCompanions();
    if (this.mode !== 'lobby') return;
    const occupiedClasses = new Set<ClassType>([this.profile.active_class]);
    for (const r of this.remoteRigs.values()) {
      occupiedClasses.add(r.classType);
    }
    const allClasses: ClassType[] = ['Paladin', 'Shadowblade', 'Arcanist', 'Cleric'];
    const fillClasses = allClasses.filter((c) => !occupiedClasses.has(c));
    const slots: Array<{ x: number; z: number; rotY: number }> = [
      { x: 0.75, z: 2.35, rotY: -0.05 },
      { x: 2.45, z: 2.45, rotY: -0.1 },
      { x: -2.4, z: 2.45, rotY: 0.14 },
    ];
    const needed = Math.max(0, 3 - this.remoteRigs.size);
    for (let i = 0; i < needed && i < fillClasses.length; i++) {
      const cls = fillClasses[i];
      const slot = slots[i];
      const rig = createHeroCharacterRig(cls, 'Epic', this.shadowTex, false);
      rig.root.position.set(slot.x, 0, slot.z);
      rig.root.rotation.y = slot.rotY;
      this.scene.add(rig.root);
      this.lobbyCompanionRigs.push(rig);
    }
  }

  public enterLobby() {
    this.mode = 'lobby';
    this.gameMode = 'normal';
    this.rankedStage = 1;
    this.cinematicTimer = 0;
    this.ultimateCharge = 0;
    soundEngine.setBossOrchestra(false, false);
    this.clearBattleEntities();
    if (this.envHandle) this.envHandle.dispose();
    this.envHandle = buildLobbyEnvironment(
      this.scene,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.settings.shadowsAndFog,
      this.isSoftwareGl
    );
    const stats = computePlayerCombatStats(this.profile);
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.maxMp = stats.maxMp;
    this.mp = stats.maxMp;
    this.isDowned = false;
    this.upperAction = 'none';
    this.comboStep = 1;
    this.comboResetTimer = 0;
    this.lockedMonsterId = null;
    this.lockReticle.visible = false;
    this.skillCooldowns = { Q: 0, E: 0, R: 0, dash: 0 };
    // Center-left hero pose facing camera with squadmates beside, Forge on left (-11) and Gacha Altar on right (+11)
    this.playerX = -0.85;
    this.playerZ = 2.6;
    this.playerRotY = 0.08;
    this.camYaw = 0.0;
    this.camPitch = 0.22;
    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
      this.playerRig.root.rotation.y = this.playerRotY;
    }
    this.rebuildLobbyCompanions();
    this.snapCameraToHero();

    // Spawn 2 Armored Training Dummies in Lobby Courtyard (Normal & Boss-tier)
    this.resetTrainingDps();
    this.monsters = [
      {
        id: 'lobby_dummy_normal',
        name: 'Training Dummy (Normal)',
        kind: 'dummy_normal',
        isBoss: false,
        isTrainingDummy: true,
        weaknessElement: 'Fire',
        x: 9.2,
        z: 6.2,
        rotY: -Math.PI * 0.65,
        hp: 50000,
        maxHp: 50000,
        atk: 0,
        speed: 0,
        radius: 0.9,
        attackRange: 0,
        attackCooldown: 99,
        telegraphTimer: 0,
        telegraphX: 0,
        telegraphZ: 0,
        telegraphRadius: 0,
        hitFlash: 0,
        stunTimer: 0,
        slowTimer: 0,
        dead: false,
      },
      {
        id: 'lobby_dummy_boss',
        name: 'Training Dummy (Boss Tier)',
        kind: 'dummy_boss',
        isBoss: true,
        isTrainingDummy: true,
        isDark: true,
        weaknessElement: 'Light',
        x: 12.4,
        z: 4.3,
        rotY: -Math.PI * 0.65,
        hp: 250000,
        maxHp: 250000,
        atk: 0,
        speed: 0,
        radius: 1.15,
        attackRange: 0,
        attackCooldown: 99,
        telegraphTimer: 0,
        telegraphX: 0,
        telegraphZ: 0,
        telegraphRadius: 0,
        hitFlash: 0,
        stunTimer: 0,
        slowTimer: 0,
        dead: false,
      },
    ];
    this.syncMonsterVisuals();
    soundEngine.startBgm('lobby');
  }

  public resetTrainingDps() {
    this.dummyTotalDamage = 0;
    this.dummyMaxHit = 0;
    this.dummyFirstHitMs = 0;
    this.dummyLastHitMs = 0;
    this.dummyRecentHits = [];
  }

  public startBattleMap(
    mapId: number,
    difficulty: Difficulty,
    isHost: boolean,
    squadCount: number,
    initialWave = 1
  ) {
    this.mode = 'battle';
    this.gameMode = 'normal';
    this.rankedStage = 1;
    this.mapId = mapId;
    this.difficulty = difficulty;
    this.isHost = isHost;
    this.squadCount = Math.max(1, squadCount);
    this.wave = Math.max(1, Math.min(5, initialWave));
    this.victorySent = false;
    this.defeatSent = false;
    this.lockedMonsterId = null;
    this.lockReticle.visible = false;
    this.nearTrainingDummy = false;
    this.cinematicTimer = 0;
    const ultPreview =
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ult') === '1';
    this.ultimateCharge = ultPreview ? 100 : 0;

    this.clearLobbyCompanions();
    this.clearBattleEntities();
    if (this.envHandle) this.envHandle.dispose();
    this.envHandle = buildBattleMapEnvironment(
      this.scene,
      mapId,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.settings.shadowsAndFog,
      this.isSoftwareGl
    );

    const stats = computePlayerCombatStats(this.profile);
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.maxMp = stats.maxMp;
    this.mp = stats.maxMp;
    this.isDowned = false;
    this.downedTimer = 0;
    this.shieldTimer = 0;
    this.buffTimer = 0;
    this.upperAction = 'none';
    this.comboStep = 1;
    this.comboResetTimer = 0;
    this.skillCooldowns = { Q: 0, E: 0, R: 0, dash: 0 };

    this.playerX = 0;
    this.playerZ = this.wave === 5 ? -4 : 32;
    this.playerRotY = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.3;
    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
      this.playerRig.root.rotation.y = this.playerRotY;
    }
    this.snapCameraToHero();

    if (this.isHost) {
      this.spawnWave(this.wave);
    }

    soundEngine.startBgm(mapId >= 4 ? 'dark' : 'high');
  }

  public startRankedMode(
    difficulty: Difficulty,
    isHost: boolean,
    squadCount: number,
    initialStage = 1
  ) {
    this.mode = 'battle';
    this.gameMode = 'ranked';
    this.difficulty = difficulty;
    this.isHost = isHost;
    this.squadCount = Math.max(1, squadCount);
    this.rankedStage = Math.max(1, Math.min(10, initialStage));
    this.wave = 1;
    this.victorySent = false;
    this.defeatSent = false;
    this.lockedMonsterId = null;
    this.lockReticle.visible = false;
    this.nearTrainingDummy = false;
    this.cinematicTimer = 0;
    const ultPreview =
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ult') === '1';
    this.ultimateCharge = ultPreview ? 100 : 0;

    this.clearLobbyCompanions();
    this.loadRankedStage(this.rankedStage, true);
  }

  private loadRankedStage(stageNum: number, resetVitals: boolean) {
    const params = computeRankedStageParams(stageNum);
    this.rankedStage = params.stage;
    const mapChanged = this.mapId !== params.mapId || !this.envHandle || resetVitals;
    this.mapId = params.mapId;

    this.clearBattleEntities();
    if (mapChanged) {
      if (this.envHandle) this.envHandle.dispose();
      this.envHandle = buildBattleMapEnvironment(
        this.scene,
        params.mapId,
        this.renderer.capabilities.getMaxAnisotropy(),
        this.settings.shadowsAndFog,
        this.isSoftwareGl
      );
    }

    const stats = computePlayerCombatStats(this.profile);
    this.maxHp = stats.maxHp;
    this.maxMp = stats.maxMp;
    if (resetVitals) {
      this.hp = stats.maxHp;
      this.mp = stats.maxMp;
      this.shieldTimer = 0;
      this.buffTimer = 0;
      this.skillCooldowns = { Q: 0, E: 0, R: 0, dash: 0 };
    } else {
      const stageHeal = Math.round(this.maxHp * 0.25);
      this.hp = Math.min(this.maxHp, this.hp + stageHeal);
      this.mp = Math.min(this.maxMp, this.mp + Math.round(this.maxMp * 0.35));
    }

    this.isDowned = false;
    this.downedTimer = 0;
    this.upperAction = 'none';
    this.comboStep = 1;
    this.comboResetTimer = 0;
    this.lockedMonsterId = null;
    this.lockReticle.visible = false;

    this.playerX = 0;
    this.playerZ = params.isFinalBossStage ? -4 : 26;
    this.playerRotY = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.3;
    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
      this.playerRig.root.rotation.y = this.playerRotY;
    }
    this.snapCameraToHero();

    if (this.isHost) {
      this.spawnRankedStageEntities(params);
    }

    this.spawnFloatingText(
      params.isFinalBossStage
        ? 'STAGE 10 · FINAL BOSS!'
        : params.isMiniBossStage
        ? 'STAGE 5 · MINI-BOSS!'
        : `RANKED STAGE ${params.stage} / 10`,
      new THREE.Vector3(this.playerX, 2.8, this.playerZ),
      'crit'
    );
    soundEngine.startBgm(params.mapId >= 4 ? 'dark' : 'high');
  }

  private spawnRankedStageEntities(params: RankedStageParams) {
    const mapDef = MAP_DEFINITIONS.find((m) => m.id === params.mapId) || MAP_DEFINITIONS[0];
    const diff = DIFFICULTY_MULTIPLIERS[this.difficulty];
    const playerScale = 1 + (this.squadCount - 1) * 0.65;
    const spawned: MonsterRuntime[] = [];

    const makeRankedMob = (
      id: string,
      tmpl: { kind: string; name: string; hp: number; atk: number; speed: number; radius: number; isDark?: boolean; isRanged?: boolean },
      x: number,
      z: number,
      isMiniBoss = false,
      flankSlot = 0
    ): MonsterRuntime => ({
      id,
      name: tmpl.name,
      kind: tmpl.kind,
      isBoss: false,
      isMiniBoss,
      isDark: Boolean(tmpl.isDark),
      isRanged: Boolean(tmpl.isRanged && !isMiniBoss),
      flankSlot,
      weaknessElement: mapDef.weaknessElement,
      x,
      z,
      rotY: 0,
      hp: Math.round(tmpl.hp * params.hpMult * diff.hp * playerScale),
      maxHp: Math.round(tmpl.hp * params.hpMult * diff.hp * playerScale),
      atk: Math.round(tmpl.atk * params.atkMult * diff.atk * (1 + (this.squadCount - 1) * 0.15)),
      speed: tmpl.speed,
      radius: tmpl.radius,
      attackRange: tmpl.isRanged && !isMiniBoss ? 10.2 : tmpl.radius + (isMiniBoss ? 2.15 : 1.55),
      attackCooldown: 0.75 + Math.random() * 0.55,
      attackAnimTimer: 0,
      telegraphTimer: 0,
      telegraphX: 0,
      telegraphZ: 0,
      telegraphRadius: isMiniBoss ? 4.4 : 0,
      hitFlash: 0,
      stunTimer: 0,
      stunGauge: isMiniBoss ? 0 : undefined,
      maxStunGauge: isMiniBoss ? 60 : undefined,
      slowTimer: 0,
      dead: false,
    });

    if (params.isFinalBossStage) {
      const b = mapDef.boss;
      spawned.push({
        id: `ranked_boss_${Date.now()}`,
        name: b.name,
        kind: b.kind,
        isBoss: true,
        isDark: Boolean(b.isDark),
        flankSlot: 0,
        weaknessElement: mapDef.weaknessElement,
        x: 0,
        z: -22,
        rotY: 0,
        hp: Math.round(b.hp * params.hpMult * diff.hp * playerScale),
        maxHp: Math.round(b.hp * params.hpMult * diff.hp * playerScale),
        atk: Math.round(b.atk * params.atkMult * diff.atk * (1 + (this.squadCount - 1) * 0.18)),
        speed: b.speed,
        radius: b.radius,
        attackRange: b.radius + 2.7,
        attackCooldown: 1.1,
        attackAnimTimer: 0,
        attackPattern: 'slam',
        comboHitsLeft: 0,
        telegraphTimer: 0,
        telegraphX: 0,
        telegraphZ: 0,
        telegraphRadius: 5.8,
        enraged: false,
        enrageChainCount: 0,
        hitFlash: 0,
        stunTimer: 0,
        stunGauge: 0,
        maxStunGauge: 100,
        slowTimer: 0,
        dead: false,
      });
      for (let i = 0; i < 2; i++) {
        const tmpl = mapDef.monsters[i % mapDef.monsters.length];
        spawned.push(makeRankedMob(`rm_boss_guard_${i}_${Date.now()}`, tmpl, i === 0 ? -9 : 9, -18, false, i + 1));
      }
    } else if (params.isMiniBossStage) {
      const mb = mapDef.miniBoss;
      spawned.push(makeRankedMob(`ranked_miniboss_${Date.now()}`, mb, 0, -9, true, 0));
      for (let i = 0; i < 2; i++) {
        const tmpl = mapDef.monsters[i % mapDef.monsters.length];
        spawned.push(makeRankedMob(`rm_mb_guard_${i}_${Date.now()}`, tmpl, i === 0 ? -8 : 8, -5, false, i + 1));
      }
    } else {
      for (let i = 0; i < params.enemyCount; i++) {
        const tmpl = mapDef.monsters[i % mapDef.monsters.length];
        const angle = (i / Math.max(1, params.enemyCount - 1)) * Math.PI * 1.1 - Math.PI * 0.55;
        const spreadR = 11 + (i % 3) * 4;
        spawned.push(
          makeRankedMob(
            `rm_s${params.stage}_${i}_${Date.now()}`,
            tmpl,
            Math.sin(angle) * spreadR,
            4 - Math.cos(angle) * 6,
            false,
            i
          )
        );
      }
    }

    this.monsters = spawned;
    this.syncMonsterVisuals();
    this.callbacks.onBroadcastMonsters(this.monsters);
  }

  private clearBattleEntities() {
    this.monsterRigs.forEach((r) => {
      this.scene.remove(r.root);
      disposeObject3D(r.root);
    });
    this.monsterRigs.clear();
    this.dyingRigs.forEach((d) => {
      this.scene.remove(d.rig.root);
      disposeObject3D(d.rig.root);
    });
    this.dyingRigs = [];
    this.telegraphMeshes.forEach((m) => {
      this.scene.remove(m);
      disposeObject3D(m);
    });
    this.telegraphMeshes.clear();
    this.dropMeshes.forEach((m) => {
      this.scene.remove(m);
      disposeObject3D(m);
    });
    this.dropMeshes.clear();
    this.vfxList.forEach((v) => {
      this.scene.remove(v.mesh);
      disposeObject3D(v.mesh);
    });
    this.vfxList = [];
    this.enemyProjectiles.forEach((p) => {
      this.scene.remove(p.mesh);
      disposeObject3D(p.mesh);
    });
    this.enemyProjectiles = [];
    this.monsters = [];
    this.drops = [];
    this.floatingDamages = [];
    this.hitStopTimer = 0;
    this.staggerTimer = 0;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.dashAfterimageTimer = 0;
    this.lavaTickTimer = 0;
  }

  private spawnWave(waveNum: number) {
    this.wave = waveNum;
    const mapDef = MAP_DEFINITIONS.find((m) => m.id === this.mapId) || MAP_DEFINITIONS[0];
    const diff = DIFFICULTY_MULTIPLIERS[this.difficulty];
    const playerScale = 1 + (this.squadCount - 1) * 0.65;

    const spawned: MonsterRuntime[] = [];

    const makeMob = (
      id: string,
      tmpl: { kind: string; name: string; hp: number; atk: number; speed: number; radius: number; isDark?: boolean; isRanged?: boolean },
      x: number,
      z: number,
      hpMult = 1.0,
      isMiniBoss = false,
      flankSlot = 0
    ): MonsterRuntime => ({
      id,
      name: tmpl.name,
      kind: tmpl.kind,
      isBoss: false,
      isMiniBoss,
      isDark: Boolean(tmpl.isDark),
      isRanged: Boolean(tmpl.isRanged && !isMiniBoss),
      flankSlot,
      weaknessElement: mapDef.weaknessElement,
      x,
      z,
      rotY: 0,
      hp: Math.round(tmpl.hp * hpMult * diff.hp * playerScale),
      maxHp: Math.round(tmpl.hp * hpMult * diff.hp * playerScale),
      atk: Math.round(tmpl.atk * diff.atk * (1 + (this.squadCount - 1) * 0.15)),
      speed: tmpl.speed,
      radius: tmpl.radius,
      attackRange: tmpl.isRanged && !isMiniBoss ? 10.2 : tmpl.radius + (isMiniBoss ? 2.15 : 1.55),
      attackCooldown: 0.75 + Math.random() * 0.65,
      attackAnimTimer: 0,
      telegraphTimer: 0,
      telegraphX: 0,
      telegraphZ: 0,
      telegraphRadius: isMiniBoss ? 4.4 : 0,
      hitFlash: 0,
      stunTimer: 0,
      stunGauge: isMiniBoss ? 0 : undefined,
      maxStunGauge: isMiniBoss ? 60 : undefined,
      slowTimer: 0,
      dead: false,
    });

    if (waveNum === 1 || waveNum === 2 || waveNum === 4) {
      // Progressive forward exploration: Southern vanguard -> Midfield -> Inner Sanctum
      const count = waveNum === 1 ? 5 : waveNum === 2 ? 6 : 7;
      const baseZ = waveNum === 1 ? 12 : waveNum === 2 ? 0 : -16;
      const hpMult = waveNum === 4 ? 1.18 : 1.0;
      for (let i = 0; i < count; i++) {
        const tmpl = mapDef.monsters[i % mapDef.monsters.length];
        const angle = (i / Math.max(1, count - 1)) * Math.PI * 1.15 - Math.PI * 0.575;
        const spreadR = 12 + (i % 3) * 4.5;
        spawned.push(
          makeMob(
            `m_${waveNum}_${i}_${Date.now()}`,
            tmpl,
            Math.sin(angle) * spreadR,
            baseZ - Math.cos(angle) * 6,
            hpMult,
            false,
            i
          )
        );
      }
    } else if (waveNum === 3) {
      // Wave 3: Enlarged Mini-Boss / Elite Guardian + 3 guards
      const mb = mapDef.miniBoss;
      spawned.push(makeMob(`miniboss_${this.mapId}_${Date.now()}`, mb, 0, -9, 1.0, true, 0));
      for (let i = 0; i < 3; i++) {
        const tmpl = mapDef.monsters[i % mapDef.monsters.length];
        const ox = (i - 1) * 8.5;
        spawned.push(makeMob(`m_w3_guard_${i}_${Date.now()}`, tmpl, ox, -5, 1.05, false, i + 1));
      }
    } else {
      // Wave 5: Main Boss Sanctum + 2 elite guards
      const b = mapDef.boss;
      spawned.push({
        id: `boss_${this.mapId}_${Date.now()}`,
        name: b.name,
        kind: b.kind,
        isBoss: true,
        isDark: Boolean(b.isDark),
        flankSlot: 0,
        weaknessElement: mapDef.weaknessElement,
        x: 0,
        z: -24,
        rotY: 0,
        hp: Math.round(b.hp * diff.hp * playerScale),
        maxHp: Math.round(b.hp * diff.hp * playerScale),
        atk: Math.round(b.atk * diff.atk * (1 + (this.squadCount - 1) * 0.18)),
        speed: b.speed,
        radius: b.radius,
        attackRange: b.radius + 2.7,
        attackCooldown: 1.2,
        attackAnimTimer: 0,
        attackPattern: 'slam',
        comboHitsLeft: 0,
        telegraphTimer: 0,
        telegraphX: 0,
        telegraphZ: 0,
        telegraphRadius: 5.8,
        enraged: false,
        enrageChainCount: 0,
        hitFlash: 0,
        stunTimer: 0,
        stunGauge: 0,
        maxStunGauge: 100,
        slowTimer: 0,
        dead: false,
      });

      for (let i = 0; i < 2; i++) {
        const tmpl = mapDef.monsters[i % mapDef.monsters.length];
        spawned.push(makeMob(`m_boss_guard_${i}_${Date.now()}`, tmpl, i === 0 ? -9 : 9, -20, 1.15, false, i + 1));
      }
    }

    this.monsters = spawned;
    this.syncMonsterVisuals();
    this.callbacks.onBroadcastMonsters(this.monsters);
  }

  public syncRemotePlayers(list: RoomPlayerState[]) {
    const activeSet = new Set<string>();
    const otherPlayers = list.filter((p) => p.username !== this.profile.username);
    this.squadCount = Math.max(1, list.length);

    otherPlayers.forEach((rp, idx) => {
      activeSet.add(rp.username);
      const existing = this.remoteRigs.get(rp.username);
      const lobbyX = (idx + 1) * 2.1 - otherPlayers.length * 1.05;
      const lobbyZ = 2.6;

      if (!existing || existing.classType !== rp.active_class) {
        if (existing) this.scene.remove(existing.rig.root);
        const rig = createHeroCharacterRig(rp.active_class, 'Rare', this.shadowTex, false);
        const sx = this.mode === 'lobby' ? lobbyX : rp.pos_x;
        const sz = this.mode === 'lobby' ? lobbyZ : rp.pos_z;
        rig.root.position.set(sx, 0, sz);
        this.scene.add(rig.root);
        this.remoteRigs.set(rp.username, {
          rig,
          targetX: sx,
          targetZ: sz,
          targetRotY: this.mode === 'lobby' ? Math.PI : rp.rot_y,
          anim: rp.anim_state || 'idle',
          isDowned: rp.is_downed,
          classType: rp.active_class,
          prevX: sx,
          prevZ: sz,
        });
      } else if (this.mode === 'lobby') {
        existing.targetX = lobbyX;
        existing.targetZ = lobbyZ;
        existing.targetRotY = Math.PI;
        existing.anim = 'idle';
        existing.isDowned = false;
      } else {
        existing.targetX = rp.pos_x;
        existing.targetZ = rp.pos_z;
        existing.targetRotY = rp.rot_y;
        existing.anim = rp.anim_state || 'idle';
        existing.isDowned = rp.is_downed;
        existing.rig.shieldDome.visible = !!rp.shield_active;
        existing.rig.buffRing.visible = !!rp.buff_active;
      }
    });

    for (const [uname, entry] of this.remoteRigs.entries()) {
      if (!activeSet.has(uname)) {
        this.scene.remove(entry.rig.root);
        this.remoteRigs.delete(uname);
      }
    }
    if (this.mode === 'lobby') {
      this.rebuildLobbyCompanions();
    }
  }

  public applyRemoteMove(payload: {
    username: string;
    x: number;
    z: number;
    rotY: number;
    isDowned: boolean;
    anim: string;
    shieldActive?: boolean;
    buffActive?: boolean;
  }) {
    if (this.mode !== 'battle') return;
    const entry = this.remoteRigs.get(payload.username);
    if (entry) {
      entry.targetX = payload.x;
      entry.targetZ = payload.z;
      entry.targetRotY = payload.rotY;
      entry.anim = payload.anim;
      entry.isDowned = payload.isDowned;
      entry.rig.shieldDome.visible = !!payload.shieldActive;
      entry.rig.buffRing.visible = !!payload.buffActive;
    }
  }

  public applyRemoteMonsters(monsters: MonsterRuntime[]) {
    if (this.isHost || this.mode !== 'battle') return;
    this.monsters = monsters;
    this.syncMonsterVisuals();
  }

  public applyRemoteMonsterDamage(monsterId: string, damage: number, isCrit: boolean) {
    if (!this.isHost) return;
    const m = this.monsters.find((x) => x.id === monsterId && !x.dead);
    if (!m) return;
    this.damageMonsterInternal(m, damage, isCrit, false);
  }

  public applyRemoteDrops(drops: DropItemRuntime[]) {
    if (this.isHost || this.mode !== 'battle') return;
    this.drops = drops;
    this.syncDropVisuals();
  }

  public applyRemoteTeamEffect(payload: { kind: 'heal' | 'shield' | 'buff' | 'revive'; amount?: number; targetUser?: string }) {
    if (payload.kind === 'heal') {
      if (!this.isDowned) {
        const healAmt = payload.amount || Math.round(this.maxHp * 0.3);
        this.hp = Math.min(this.maxHp, this.hp + healAmt);
        this.spawnFloatingText(`+${healAmt} HP`, new THREE.Vector3(this.playerX, 2.2, this.playerZ), 'heal');
        soundEngine.playSfx('heal');
      }
    } else if (payload.kind === 'shield') {
      this.shieldTimer = 6.0;
    } else if (payload.kind === 'buff') {
      this.buffTimer = 8.0;
    } else if (payload.kind === 'revive' && payload.targetUser === this.profile.username) {
      this.isDowned = false;
      this.hp = Math.round(this.maxHp * 0.6);
      this.downedTimer = 0;
      soundEngine.playSfx('revive');
      this.spawnFloatingText('REVIVED!', new THREE.Vector3(this.playerX, 2.4, this.playerZ), 'heal');
    }
  }

  public setJoystick(x: number, y: number) {
    this.joyX = x;
    this.joyY = y;
  }

  public toggleLockOn() {
    if (this.mode !== 'battle' && !(this.mode === 'lobby' && this.nearTrainingDummy)) return;
    if (this.lockedMonsterId) {
      this.lockedMonsterId = null;
      this.lockReticle.visible = false;
      return;
    }
    this.findClosestLockTarget();
  }

  private findClosestLockTarget() {
    let best: MonsterRuntime | null = null;
    let bestDist = 28;
    for (const m of this.monsters) {
      if (m.dead) continue;
      const d = Math.hypot(m.x - this.playerX, m.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    this.lockedMonsterId = best ? best.id : null;
  }

  public triggerDash() {
    const canAct = this.mode === 'battle' || (this.mode === 'lobby' && this.nearTrainingDummy);
    if (!canAct || this.isDowned || this.skillCooldowns.dash > 0) return;
    this.skillCooldowns.dash = 1.6;
    this.dashTimer = this.dashDuration;
    this.dashAfterimageTimer = 0;
    this.staggerTimer = 0;
    this.invulnTimer = 0.52;
    this.dashDirX = Math.sin(this.playerRotY);
    this.dashDirZ = Math.cos(this.playerRotY);
    soundEngine.playSfx('dash');
    this.spawnRingVfx(this.playerX, this.playerZ, 1.45, 0x38bdf8, 0.35);
    this.spawnDashAfterimage();
  }

  public triggerUsePotion() {
    if (this.mode !== 'battle' || this.isDowned) return;
    if (this.profile.meta.healthPotions <= 0 || this.hp >= this.maxHp) return;
    const heal = Math.round(this.maxHp * 0.45);
    this.hp = Math.min(this.maxHp, this.hp + heal);
    this.spawnFloatingText(`+${heal} HP`, new THREE.Vector3(this.playerX, 2.2, this.playerZ), 'heal');
    soundEngine.playSfx('heal');
  }

  // 3-Hit Combo Attack WITHOUT freezing player movement (Upper-body split!)
  public triggerBasicAttack() {
    const canCombat = this.mode === 'battle' || (this.mode === 'lobby' && this.nearTrainingDummy);
    if (!canCombat || this.isDowned || this.staggerTimer > 0 || this.attackAnimTimer > 0.1) return;

    const cls = CLASS_DEFINITIONS[this.profile.active_class];
    const stats = computePlayerCombatStats(this.profile);

    this.comboStep = advanceComboStep(this.comboStep, this.comboResetTimer);
    this.comboResetTimer = 1.15;

    const step = this.comboStep;
    const dur = step === 3 ? 0.4 : step === 2 ? 0.29 : 0.28;
    this.attackAnimDuration = dur;
    this.attackAnimTimer = dur;
    this.upperAction = 'attack';
    this.faceTargetIfLocked();

    // Trail color blends weapon element with class signature color
    const hasCustomWeaponElem = Boolean(stats.weapon && ELEMENT_META[stats.weaponElement]);
    const trailColor = hasCustomWeaponElem ? ELEMENT_META[stats.weaponElement].cssHex : cls.trailColor;

    if (this.profile.active_class === 'Arcanist' || this.profile.active_class === 'Cleric') {
      soundEngine.playSfx('magic');
      const boltHex = ELEMENT_META[stats.weaponElement].hex;
      this.spawnBeamVfx(this.playerX, this.playerZ, this.playerRotY, cls.attackRange, boltHex, step === 3 ? 0.28 : 0.18);
      this.spawnComboSlashTrail(this.playerX, this.playerZ, this.playerRotY, step, trailColor, 1.05);
    } else {
      soundEngine.playSfx('slash', { comboStep: step });
      this.spawnComboSlashTrail(this.playerX, this.playerZ, this.playerRotY, step, trailColor, step === 3 ? 1.38 : 1.12);
    }

    const mult = step === 3 ? 1.4 : step === 2 ? 1.1 : 1.0;
    const hits = this.applyDamageInCone(
      cls.attackRange + (step === 3 ? 1.0 : 0.65),
      step === 2 ? Math.PI * 0.92 : Math.PI * 0.78,
      mult,
      stats.weaponElement,
      0,
      false,
      step === 3
    );

    if (hits > 0) {
      this.ultimateCharge = Math.min(100, this.ultimateCharge + computeUltimateChargeGain(step === 3, false, hits));
    }

    if (step === 3 && hits > 0) {
      const impactX = this.playerX + Math.sin(this.playerRotY) * 2.1;
      const impactZ = this.playerZ + Math.cos(this.playerRotY) * 2.1;
      this.spawnGroundBurstVfx(impactX, impactZ, ELEMENT_META[stats.weaponElement].hex);
      this.cameraShakeTimer = 0.22;
      this.cameraShakeIntensity = 0.26;
      soundEngine.playSfx('explosion');
    }
  }

  // Skills execute smoothly while player keeps running!
  public triggerSkill(key: 'Q' | 'E' | 'R') {
    const canCombat = this.mode === 'battle' || (this.mode === 'lobby' && this.nearTrainingDummy);
    if (!canCombat || this.isDowned || this.staggerTimer > 0) return;
    if (this.skillCooldowns[key] > 0) return;

    const cls = CLASS_DEFINITIONS[this.profile.active_class];
    const skill = cls.skills.find((s) => s.key === key);
    if (!skill || this.mp < skill.mpCost) return;

    this.mp -= skill.mpCost;
    this.skillCooldowns[key] = skill.cooldown;
    this.attackAnimDuration = 0.48;
    this.attackAnimTimer = 0.48;
    this.upperAction = key === 'Q' ? 'skill1' : key === 'E' ? 'skill2' : 'skill3';
    this.faceTargetIfLocked();

    const cx = this.playerX + Math.sin(this.playerRotY) * 3.0;
    const cz = this.playerZ + Math.cos(this.playerRotY) * 3.0;
    const elemHex = ELEMENT_META[skill.element].hex;
    const elemCss = ELEMENT_META[skill.element].cssHex;
    let skillHits = 0;

    if (this.profile.active_class === 'Paladin') {
      if (key === 'Q') {
        this.shieldTimer = 6.0;
        this.spawnRingVfx(this.playerX, this.playerZ, 6.5, elemHex, 0.7);
        if (this.mode === 'battle') this.callbacks.onBroadcastTeamEffect('shield');
        soundEngine.playSfx('shieldBlock');
        skillHits = 1;
      } else if (key === 'E') {
        this.spawnComboSlashTrail(this.playerX, this.playerZ, this.playerRotY, 1, elemCss, 1.85);
        skillHits = this.applyDamageInCone(4.8, Math.PI, 1.9, skill.element, 1.5, false, true);
        soundEngine.playSfx('slash', { comboStep: 2 });
      } else {
        this.spawnRingVfx(this.playerX, this.playerZ, 5.5, elemHex, 0.8);
        skillHits = this.applyDamageAoE(this.playerX, this.playerZ, 5.5, 2.5, skill.element, 0, true);
        const heal = Math.round(this.maxHp * 0.18);
        this.hp = Math.min(this.maxHp, this.hp + heal);
        this.spawnFloatingText(`+${heal} HP`, new THREE.Vector3(this.playerX, 2.2, this.playerZ), 'heal');
        soundEngine.playSfx('explosion');
      }
    } else if (this.profile.active_class === 'Shadowblade') {
      if (key === 'Q') {
        this.dashTimer = 0.22;
        this.invulnTimer = 0.35;
        this.dashDirX = Math.sin(this.playerRotY);
        this.dashDirZ = Math.cos(this.playerRotY);
        this.spawnComboSlashTrail(cx, cz, this.playerRotY, 1, elemCss, 1.65);
        skillHits = this.applyDamageInCone(5.0, Math.PI * 0.65, 2.1, skill.element, 0, true, true);
        soundEngine.playSfx('dash');
      } else if (key === 'E') {
        this.spawnRingVfx(this.playerX, this.playerZ, 4.4, elemHex, 0.55);
        this.spawnComboSlashTrail(this.playerX, this.playerZ, this.playerRotY, 2, elemCss, 1.75);
        skillHits = this.applyDamageAoE(this.playerX, this.playerZ, 4.5, 2.35, skill.element, 0, true);
        soundEngine.playSfx('slash', { comboStep: 2 });
      } else {
        this.spawnComboSlashTrail(cx, cz, this.playerRotY, 3, elemCss, 2.25);
        skillHits = this.applyDamageInCone(5.6, Math.PI, 3.2, skill.element, 0, true, true);
        this.cameraShakeTimer = 0.24;
        this.cameraShakeIntensity = 0.28;
        soundEngine.playSfx('explosion');
      }
    } else if (this.profile.active_class === 'Arcanist') {
      if (key === 'Q') {
        const tx = this.getLockedOrForwardX(7);
        const tz = this.getLockedOrForwardZ(7);
        this.spawnMeteorVfx(tx, tz);
        skillHits = this.applyDamageAoE(tx, tz, 5.2, 2.65, skill.element, 0, true);
        soundEngine.playSfx('explosion');
      } else if (key === 'E') {
        this.spawnBeamVfx(this.playerX, this.playerZ, this.playerRotY, 11.5, elemHex, 0.38);
        skillHits = this.applyDamageInCone(11.5, 0.55, 2.2, skill.element, 0, false, true);
        soundEngine.playSfx('magic');
      } else {
        this.spawnRingVfx(this.playerX, this.playerZ, 7.5, elemHex, 0.85);
        skillHits = this.applyDamageAoE(this.playerX, this.playerZ, 7.5, 3.0, skill.element, 4.0, true);
        soundEngine.playSfx('explosion');
      }
    } else {
      if (key === 'Q') {
        const healAmt = Math.round(this.maxHp * 0.42);
        this.hp = Math.min(this.maxHp, this.hp + healAmt);
        this.spawnRingVfx(this.playerX, this.playerZ, 7.0, 0x34d399, 0.85);
        this.spawnFloatingText(`+${healAmt} HP`, new THREE.Vector3(this.playerX, 2.2, this.playerZ), 'heal');
        if (this.mode === 'battle') this.callbacks.onBroadcastTeamEffect('heal', healAmt);
        soundEngine.playSfx('heal');
        skillHits = 1;
      } else if (key === 'E') {
        this.buffTimer = 8.0;
        this.spawnRingVfx(this.playerX, this.playerZ, 6.5, elemHex, 0.7);
        if (this.mode === 'battle') this.callbacks.onBroadcastTeamEffect('buff');
        soundEngine.playSfx('magic');
        skillHits = 1;
      } else {
        const tx = this.getLockedOrForwardX(6);
        const tz = this.getLockedOrForwardZ(6);
        this.spawnRingVfx(tx, tz, 4.5, elemHex, 0.75);
        skillHits = this.applyDamageAoE(tx, tz, 4.8, 2.4, skill.element, 0, true);
        this.mp = Math.min(this.maxMp, this.mp + 45);
        soundEngine.playSfx('explosion');
      }
    }

    if (skillHits > 0) {
      this.ultimateCharge = Math.min(100, this.ultimateCharge + computeUltimateChargeGain(false, true, skillHits));
    }
  }

  public triggerUltimate() {
    const canCombat = this.mode === 'battle' || (this.mode === 'lobby' && this.nearTrainingDummy);
    if (!canCombat || this.isDowned || this.ultimateCharge < 100) return;

    this.ultimateCharge = 0;
    this.cinematicTimer = 0.68;
    this.invulnTimer = Math.max(this.invulnTimer, 1.45);
    this.attackAnimDuration = 0.64;
    this.attackAnimTimer = 0.64;
    this.upperAction = 'skill3';
    this.cameraShakeTimer = 0.45;
    this.cameraShakeIntensity = 0.48;
    this.faceTargetIfLocked();
    soundEngine.playSfx('ultimate');

    const cls = this.profile.active_class;
    const tx = this.getLockedOrForwardX(4.8);
    const tz = this.getLockedOrForwardZ(4.8);

    if (cls === 'Paladin') {
      this.shieldTimer = Math.max(this.shieldTimer, 7.5);
      const healAmt = Math.round(this.maxHp * 0.3);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.spawnFloatingText(`HEAVEN'S JUDGMENT!`, new THREE.Vector3(this.playerX, 3.1, this.playerZ), 'crit');
      this.spawnFloatingText(`+${healAmt} HP`, new THREE.Vector3(this.playerX, 2.3, this.playerZ), 'heal');
      if (this.mode === 'battle') {
        this.callbacks.onBroadcastTeamEffect('shield');
        this.callbacks.onBroadcastTeamEffect('heal', healAmt);
      }
      this.spawnUltimateVfx('Paladin', tx, tz);
      this.applyDamageAoE(tx, tz, 8.8, 4.8, 'Light', 1.8, true, true);
    } else if (cls === 'Shadowblade') {
      this.spawnFloatingText(`PHANTOM EXECUTION!`, new THREE.Vector3(this.playerX, 3.1, this.playerZ), 'crit');
      this.spawnUltimateVfx('Shadowblade', tx, tz);
      this.applyDamageAoE(tx, tz, 8.0, 5.2, 'Lightning', 0, true, true);
    } else if (cls === 'Arcanist') {
      this.spawnFloatingText(`ASTRAL CATACLYSM!`, new THREE.Vector3(this.playerX, 3.1, this.playerZ), 'crit');
      this.spawnUltimateVfx('Arcanist', tx, tz);
      this.applyDamageAoE(tx, tz, 9.6, 5.5, 'Fire', 3.0, true, true);
    } else {
      const healAmt = Math.round(this.maxHp * 0.55);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.mp = Math.min(this.maxMp, this.mp + 85);
      this.buffTimer = Math.max(this.buffTimer, 9.0);
      this.spawnFloatingText(`DIVINE SANCTUARY!`, new THREE.Vector3(this.playerX, 3.1, this.playerZ), 'heal');
      this.spawnFloatingText(`+${healAmt} HP`, new THREE.Vector3(this.playerX, 2.3, this.playerZ), 'heal');
      if (this.mode === 'battle') {
        this.callbacks.onBroadcastTeamEffect('heal', healAmt);
        this.callbacks.onBroadcastTeamEffect('buff');
      }
      this.spawnUltimateVfx('Cleric', this.playerX, this.playerZ);
      this.applyDamageAoE(this.playerX, this.playerZ, 8.8, 4.3, 'Light', 0, true, true);
    }
  }

  private getLockedOrForwardX(dist: number): number {
    const locked = this.monsters.find((m) => m.id === this.lockedMonsterId && !m.dead);
    if (locked) return locked.x;
    return this.playerX + Math.sin(this.playerRotY) * dist;
  }

  private getLockedOrForwardZ(dist: number): number {
    const locked = this.monsters.find((m) => m.id === this.lockedMonsterId && !m.dead);
    if (locked) return locked.z;
    return this.playerZ + Math.cos(this.playerRotY) * dist;
  }

  private faceTargetIfLocked() {
    const target = this.monsters.find((m) => m.id === this.lockedMonsterId && !m.dead);
    if (target) {
      this.playerRotY = Math.atan2(target.x - this.playerX, target.z - this.playerZ);
      return;
    }
    if (this.settings.autoLockTarget) {
      const softYaw = computeSoftAutoTargetYaw(
        this.playerX,
        this.playerZ,
        this.playerRotY,
        this.monsters,
        12.0,
        Math.PI * 0.65
      );
      if (softYaw !== null) {
        this.playerRotY = softYaw;
      }
    }
  }

  private computeElementalHit(
    m: MonsterRuntime,
    baseMultiplier: number,
    element: ElementType,
    forceCrit: boolean
  ): { dmg: number; isCrit: boolean; isWeakness: boolean; lifesteal: number; atk: number; elemBoost: number } {
    const stats = computePlayerCombatStats(this.profile);
    const res = calculateElementalHit({
      atk: stats.atk,
      baseMultiplier,
      buffActive: this.buffTimer > 0,
      element,
      elementalBoost: stats.elementalBoost,
      critRate: stats.critRate,
      critDamage: stats.critDamage,
      forceCrit,
      targetWeakness: m.weaknessElement,
      targetIsDark: m.isDark,
    });
    return {
      dmg: res.damage,
      isCrit: res.isCrit,
      isWeakness: res.isWeakness,
      lifesteal: stats.lifesteal,
      atk: stats.atk,
      elemBoost: stats.elementalBoost,
    };
  }

  private applyElementalProc(
    m: MonsterRuntime,
    element: ElementType,
    hitDmg: number,
    atk: number,
    elemBoost: number,
    guaranteedProc: boolean
  ) {
    if (m.dead) return;
    if (element === 'Fire') {
      m.burnTimer = 3.0;
      m.burnTickTimer = m.burnTickTimer ?? 0.65;
      m.burnDps = Math.max(14, Math.round(atk * 0.28 * (1 + elemBoost)));
    } else if (element === 'Ice') {
      m.chillTimer = 3.0;
    } else if (element === 'Lightning') {
      if (guaranteedProc || Math.random() < 0.42) {
        let arcs = 0;
        for (const other of this.monsters) {
          if (other.dead || other.id === m.id) continue;
          const dist = Math.hypot(other.x - m.x, other.z - m.z);
          if (dist <= 6.4) {
            const sparkDmg = Math.max(10, Math.round(hitDmg * 0.35));
            this.spawnLightningArcVfx(m.x, 1.3, m.z, other.x, 1.3, other.z);
            this.deliverDamageToMonster(other, sparkDmg, false, false, 'spark', 'Lightning');
            arcs += 1;
            if (arcs >= 2) break;
          }
        }
      }
    }
  }

  private applyDamageInCone(
    range: number,
    halfAngle: number,
    multiplier: number,
    element: ElementType,
    stunSec = 0,
    forceCrit = false,
    guaranteedProc = false
  ): number {
    const fwdX = Math.sin(this.playerRotY);
    const fwdZ = Math.cos(this.playerRotY);
    let hitCount = 0;

    for (const m of this.monsters) {
      if (m.dead) continue;
      const dx = m.x - this.playerX;
      const dz = m.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > range + m.radius) continue;

      if (dist > 0.4) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (Math.acos(THREE.MathUtils.clamp(dot, -1, 1)) > halfAngle) continue;
      }

      const res = this.computeElementalHit(m, multiplier, element, forceCrit);
      if (stunSec > 0 && !m.isTrainingDummy) m.stunTimer = Math.max(m.stunTimer, stunSec);
      if ((m.isBoss || m.isMiniBoss) && !m.isTrainingDummy && m.maxStunGauge) {
        const stunGain = guaranteedProc ? 22 : multiplier >= 1.35 ? 16 : 7;
        const sg = applyStunGaugeHit(m.stunGauge || 0, m.maxStunGauge, stunGain);
        m.stunGauge = sg.nextGauge;
        if (sg.triggeredStunBreak) {
          m.stunTimer = Math.max(m.stunTimer, 2.6);
          m.telegraphTimer = 0;
          this.spawnRingVfx(m.x, m.z, 6.2, 0xfacc15, 0.7);
          this.spawnFloatingText('STUN BREAK!', new THREE.Vector3(m.x, 4.2, m.z), 'crit', false, element);
          soundEngine.playSfx('warning');
        }
      }
      this.deliverDamageToMonster(m, res.dmg, res.isCrit, res.isWeakness, undefined, element);
      this.applyElementalProc(m, element, res.dmg, res.atk, res.elemBoost, guaranteedProc);

      if (res.lifesteal > 0 && this.hp < this.maxHp) {
        const healAmt = Math.max(4, Math.round(res.dmg * res.lifesteal));
        this.hp = Math.min(this.maxHp, this.hp + healAmt);
      }
      hitCount += 1;
    }
    return hitCount;
  }

  private applyDamageAoE(
    cx: number,
    cz: number,
    radius: number,
    multiplier: number,
    element: ElementType,
    slowSec = 0,
    guaranteedProc = false,
    forceCrit = false
  ): number {
    let hitCount = 0;
    for (const m of this.monsters) {
      if (m.dead) continue;
      const dist = Math.hypot(m.x - cx, m.z - cz);
      if (dist <= radius + m.radius) {
        const res = this.computeElementalHit(m, multiplier, element, forceCrit);
        if (slowSec > 0 && !m.isTrainingDummy) m.slowTimer = Math.max(m.slowTimer, slowSec);
        if ((m.isBoss || m.isMiniBoss) && !m.isTrainingDummy && m.maxStunGauge) {
          const stunGain = guaranteedProc ? 24 : 10;
          const sg = applyStunGaugeHit(m.stunGauge || 0, m.maxStunGauge, stunGain);
          m.stunGauge = sg.nextGauge;
          if (sg.triggeredStunBreak) {
            m.stunTimer = Math.max(m.stunTimer, 2.6);
            m.telegraphTimer = 0;
            this.spawnRingVfx(m.x, m.z, 6.2, 0xfacc15, 0.7);
            this.spawnFloatingText('STUN BREAK!', new THREE.Vector3(m.x, 4.2, m.z), 'crit', false, element);
            soundEngine.playSfx('warning');
          }
        }
        this.deliverDamageToMonster(m, res.dmg, res.isCrit, res.isWeakness, undefined, element);
        this.applyElementalProc(m, element, res.dmg, res.atk, res.elemBoost, guaranteedProc);

        if (res.lifesteal > 0 && this.hp < this.maxHp) {
          const healAmt = Math.max(4, Math.round(res.dmg * res.lifesteal));
          this.hp = Math.min(this.maxHp, this.hp + healAmt);
        }
        hitCount += 1;
      }
    }
    return hitCount;
  }

  private recordTrainingDamage(dmg: number) {
    const now = performance.now();
    if (this.dummyFirstHitMs === 0 || now - this.dummyLastHitMs > 5000) {
      this.dummyTotalDamage = 0;
      this.dummyMaxHit = 0;
      this.dummyFirstHitMs = now;
      this.dummyRecentHits = [];
    }
    this.dummyTotalDamage += dmg;
    this.dummyMaxHit = Math.max(this.dummyMaxHit, dmg);
    this.dummyLastHitMs = now;
    this.dummyRecentHits.push({ timeMs: now, dmg });
    const cutoff = now - 5000;
    while (this.dummyRecentHits.length > 0 && this.dummyRecentHits[0].timeMs < cutoff) {
      this.dummyRecentHits.shift();
    }
  }

  private deliverDamageToMonster(
    m: MonsterRuntime,
    damage: number,
    isCrit: boolean,
    isWeakness = false,
    floatKindOverride?: FloatingDamageText['kind'],
    element?: ElementType
  ) {
    const sparkColor = element ? ELEMENT_META[element].hex : isCrit ? 0xfacc15 : 0xfef3c7;
    this.spawnHitSparksVfx(m.x, m.isBoss ? 1.8 : 1.1, m.z, sparkColor, isCrit ? 8 : 5);
    if (isCrit && floatKindOverride !== 'burn' && floatKindOverride !== 'spark') {
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.042);
    }

    if (m.isTrainingDummy) {
      m.hp = Math.max(1, m.hp - damage);
      if (m.hp < m.maxHp * 0.15) m.hp = m.maxHp;
      m.hitFlash = 0.16;
      this.recordTrainingDamage(damage);
      const kind = floatKindOverride || (isCrit ? 'crit' : 'damage');
      this.spawnFloatingText(
        `${damage}${isCrit ? '!' : ''}`,
        new THREE.Vector3(m.x, m.isBoss ? 2.8 : 2.1, m.z),
        kind,
        isWeakness,
        element
      );
      soundEngine.playSfx('hit');
      return;
    }

    if (this.isHost) {
      this.damageMonsterInternal(m, damage, isCrit, true, isWeakness, floatKindOverride, element);
    } else {
      const kind = floatKindOverride || (isCrit ? 'crit' : 'damage');
      this.spawnFloatingText(
        `${damage}${isCrit ? '!' : ''}`,
        new THREE.Vector3(m.x, m.isBoss ? 3.4 : 1.9, m.z),
        kind,
        isWeakness,
        element
      );
      soundEngine.playSfx('hit');
      this.callbacks.onBroadcastMonsterDamage(m.id, damage, isCrit);
    }
  }

  private damageMonsterInternal(
    m: MonsterRuntime,
    damage: number,
    isCrit: boolean,
    showFloat: boolean,
    isWeakness = false,
    floatKindOverride?: FloatingDamageText['kind'],
    element?: ElementType
  ) {
    m.hp = Math.max(0, m.hp - damage);
    m.hitFlash = 0.15;
    if (showFloat) {
      const kind = floatKindOverride || (isCrit ? 'crit' : 'damage');
      this.spawnFloatingText(
        `${damage}${isCrit ? '!' : ''}`,
        new THREE.Vector3(m.x, m.isBoss ? 3.4 : 1.9, m.z),
        kind,
        isWeakness,
        element
      );
      soundEngine.playSfx(isCrit ? 'critClang' : 'hit');
    }

    // Phase 2 Enrage trigger for Final Boss Malakor (<= 40% HP)
    if (shouldTriggerPhase2Enrage(m.isBoss, this.mapId, Boolean(m.enraged), m.hp, m.maxHp)) {
      m.enraged = true;
      m.enrageChainCount = 2;
      this.hitStopTimer = 0.08;
      this.spawnRingVfx(m.x, m.z, 10.5, 0xef4444, 0.95);
      this.spawnRingVfx(m.x, m.z, 6.2, 0xfb923c, 0.65);
      this.spawnHitSparksVfx(m.x, 2.2, m.z, 0xf97316, 14);
      this.cameraShakeTimer = 0.42;
      this.cameraShakeIntensity = 0.42;
      this.spawnFloatingText('FASE 2 - ENRAGED!', new THREE.Vector3(m.x, 4.9, m.z), 'crit');
      soundEngine.playSfx('warning');
    }

    if (m.hp <= 0 && !m.dead) {
      m.dead = true;
      if (this.lockedMonsterId === m.id) {
        this.lockedMonsterId = null;
        this.lockReticle.visible = false;
      }
      this.callbacks.onMonsterKilled(m.isBoss);

      const diff = DIFFICULTY_MULTIPLIERS[this.difficulty];
      const goldVal = Math.round((m.isBoss ? 380 : m.isMiniBoss ? 190 : 65) * this.mapId * diff.reward);
      const coinCount = m.isBoss ? 6 : m.isMiniBoss ? 4 : 2;
      for (let i = 0; i < coinCount; i++) {
        this.drops.push({
          id: `drop_g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'gold',
          amount: Math.round(goldVal / coinCount),
          x: m.x + (Math.random() - 0.5) * 2.5,
          z: m.z + (Math.random() - 0.5) * 2.5,
          createdAt: Date.now(),
        });
      }
      if (m.isBoss || m.isMiniBoss || Math.random() < 0.18) {
        this.drops.push({
          id: `drop_t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'ticket',
          amount: m.isBoss ? 2 : 1,
          x: m.x + (Math.random() - 0.5) * 1.8,
          z: m.z + (Math.random() - 0.5) * 1.8,
          createdAt: Date.now(),
        });
      }
      this.syncDropVisuals();
      this.callbacks.onBroadcastDrops(this.drops);
    }
  }

  private spawnFloatingText(
    text: string,
    worldPos: THREE.Vector3,
    kind: FloatingDamageText['kind'],
    isWeakness = false,
    element?: ElementType
  ) {
    if (!this.settings.showFloatingDamage && (kind === 'damage' || kind === 'crit' || kind === 'burn' || kind === 'spark')) {
      return;
    }
    this.floatingDamages.push({
      id: `fd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      screenX: 0,
      screenY: 0,
      kind,
      isWeakness,
      element,
      worldPos: worldPos.clone(),
      ttl: 0.9,
    });
  }

  private spawnRingVfx(x: number, z: number, radius: number, colorHex: number, life: number) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.4, radius * 0.52, 32),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.12, z);
    this.scene.add(ring);
    this.vfxList.push({ mesh: ring, life, maxLife: life, growSpeed: 2.2 });
  }

  // 3D Curved Luminous Slash Ribbon Mesh oriented along the combo swing plane (bloom-ready)
  private spawnComboSlashTrail(
    x: number,
    z: number,
    rotY: number,
    comboStep: 1 | 2 | 3,
    colorHex: string,
    scale = 1.18
  ) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.18, z);
    pivot.rotation.y = rotY;

    const swingPlane = new THREE.Group();
    if (comboStep === 1) {
      // Diagonal upper-right to lower-left slash
      swingPlane.rotation.z = -0.62;
      swingPlane.position.set(0, 0.08, 0.55);
    } else if (comboStep === 2) {
      // Horizontal backhand sweep
      swingPlane.rotation.z = 0.08;
      swingPlane.rotation.y = Math.PI;
      swingPlane.position.set(0, -0.02, 0.65);
    } else {
      // Heavy overhead vertical slam arc
      swingPlane.rotation.z = Math.PI / 2 - 0.05;
      swingPlane.position.set(0, 0.28, 0.72);
    }

    const outerArc = new THREE.Mesh(
      new THREE.RingGeometry(1.02 * scale, 1.94 * scale, 32, 1, -Math.PI * 0.42, Math.PI * 0.84),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    outerArc.rotation.x = -Math.PI / 2;
    outerArc.rotation.z = Math.PI / 2;

    const coreArc = new THREE.Mesh(
      new THREE.RingGeometry(1.42 * scale, 1.72 * scale, 32, 1, -Math.PI * 0.36, Math.PI * 0.74),
      new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coreArc.rotation.x = -Math.PI / 2;
    coreArc.rotation.z = Math.PI / 2;

    const rimArc = new THREE.Mesh(
      new THREE.RingGeometry(1.88 * scale, 1.98 * scale, 32, 1, -Math.PI * 0.34, Math.PI * 0.68),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    rimArc.rotation.x = -Math.PI / 2;
    rimArc.rotation.z = Math.PI / 2;

    swingPlane.add(outerArc, coreArc, rimArc);
    pivot.add(swingPlane);
    this.scene.add(pivot);
    this.vfxList.push({ mesh: pivot, life: 0.25, maxLife: 0.25, growSpeed: 1.55 });
  }

  private spawnGroundBurstVfx(x: number, z: number, colorHex: number) {
    this.spawnRingVfx(x, z, 3.1, colorHex, 0.42);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 })
      );
      shard.position.set(x + Math.cos(a) * 0.8, 0.25, z + Math.sin(a) * 0.8);
      this.scene.add(shard);
      this.vfxList.push({ mesh: shard, life: 0.36, maxLife: 0.36, riseSpeed: 3.4 });
    }
  }

  private spawnLightningArcVfx(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) {
    const midX = (x1 + x2) * 0.5 + (Math.random() - 0.5) * 0.9;
    const midY = (y1 + y2) * 0.5 + 0.45;
    const midZ = (z1 + z2) * 0.5 + (Math.random() - 0.5) * 0.9;
    const pts = [new THREE.Vector3(x1, y1, z1), new THREE.Vector3(midX, midY, midZ), new THREE.Vector3(x2, y2, z2)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0xd8b4fe, transparent: true, opacity: 0.95 })
    );
    this.scene.add(line);
    this.vfxList.push({ mesh: line, life: 0.22, maxLife: 0.22 });
  }

  private spawnBeamVfx(x: number, z: number, rotY: number, length: number, colorHex: number, radius = 0.18) {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.4, length, 8),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88 })
    );
    beam.rotation.x = Math.PI / 2;
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.15, z);
    pivot.rotation.y = rotY;
    beam.position.z = length * 0.5;
    pivot.add(beam);
    this.scene.add(pivot);
    this.vfxList.push({ mesh: pivot, life: 0.28, maxLife: 0.28 });
  }

  private spawnMeteorVfx(tx: number, tz: number) {
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.65, 0),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf97316 : 0xfbbf24 })
      );
      m.position.set(tx + (Math.random() - 0.5) * 4, 8 + i * 2.5, tz + (Math.random() - 0.5) * 4);
      this.scene.add(m);
      this.vfxList.push({ mesh: m, life: 0.55, maxLife: 0.55, riseSpeed: -16 });
    }
    this.spawnRingVfx(tx, tz, 5.0, 0xf97316, 0.7);
  }

  private spawnDustPuff(x: number, z: number) {
    const mat = new THREE.MeshBasicMaterial({
      color: this.mapId === 3 ? 0xe0f2fe : 0xa8a29e,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), mat);
    puff.position.set(x + (Math.random() - 0.5) * 0.3, 0.14, z + (Math.random() - 0.5) * 0.3);
    puff.scale.set(1.2, 0.6, 1.2);
    this.scene.add(puff);
    this.vfxList.push({ mesh: puff, life: 0.3, maxLife: 0.3, growSpeed: 1.4, riseSpeed: 0.45, fadeMat: mat });
  }

  private spawnUltimateVfx(cls: ClassType, tx: number, tz: number) {
    if (cls === 'Paladin') {
      this.spawnRingVfx(tx, tz, 9.2, 0xfde047, 0.95);
      this.spawnRingVfx(tx, tz, 5.6, 0xfbbf24, 0.85);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = i === 0 ? 0 : 4.2;
        const beam = new THREE.Mesh(
          new THREE.ConeGeometry(0.45, 5.5, 6),
          new THREE.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        beam.rotation.x = Math.PI;
        beam.position.set(tx + Math.cos(a) * r, 8.5 + (i % 2) * 1.5, tz + Math.sin(a) * r);
        this.scene.add(beam);
        this.vfxList.push({ mesh: beam, life: 0.65, maxLife: 0.65, riseSpeed: -14 });
      }
    } else if (cls === 'Shadowblade') {
      this.spawnRingVfx(tx, tz, 8.2, 0xa855f7, 0.78);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        this.spawnComboSlashTrail(
          tx + Math.cos(ang) * 1.6,
          tz + Math.sin(ang) * 1.6,
          ang,
          ((i % 3) + 1) as 1 | 2 | 3,
          i % 2 === 0 ? '#c084fc' : '#f43f5e',
          2.35
        );
      }
      this.spawnHitSparksVfx(tx, 1.8, tz, 0xc084fc, 16);
    } else if (cls === 'Arcanist') {
      this.spawnRingVfx(tx, tz, 10.2, 0xf97316, 1.0);
      this.spawnRingVfx(tx, tz, 6.8, 0xa855f7, 0.9);
      const meteor = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.75, 1),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      meteor.position.set(tx, 11.5, tz);
      this.scene.add(meteor);
      this.vfxList.push({ mesh: meteor, life: 0.6, maxLife: 0.6, riseSpeed: -19 });
      this.spawnHitSparksVfx(tx, 1.6, tz, 0xfbbf24, 18);
    } else {
      this.spawnRingVfx(tx, tz, 9.2, 0x34d399, 1.05);
      this.spawnRingVfx(tx, tz, 6.2, 0xfde047, 0.95);
      const domeMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(5.5, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      dome.position.set(tx, 0.05, tz);
      this.scene.add(dome);
      this.vfxList.push({ mesh: dome, life: 0.95, maxLife: 0.95, growSpeed: 0.85, fadeMat: domeMat });
    }
  }

  private spawnHitSparksVfx(x: number, y: number, z: number, colorHex: number, count = 6) {
    const cap = this.isSoftwareGl ? Math.min(4, count) : count;
    for (let i = 0; i < cap; i++) {
      const angle = (i / cap) * Math.PI * 2 + Math.random() * 0.7;
      const spd = 4.2 + Math.random() * 4.8;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : 0xfffbeb,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat);
      spark.position.set(x, y, z);
      spark.scale.set(0.6, 1.8, 0.6);
      this.scene.add(spark);
      this.vfxList.push({
        mesh: spark,
        life: 0.24,
        maxLife: 0.24,
        vx: Math.cos(angle) * spd,
        vy: 1.8 + Math.random() * 3.2,
        vz: Math.sin(angle) * spd,
        fadeMat: mat,
      });
    }
  }

  private spawnDashAfterimage() {
    const cls = CLASS_DEFINITIONS[this.profile.active_class];
    const ghostGroup = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: cls.accentColor,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.75, 4, 8), mat);
    body.position.y = 0.85;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), mat);
    head.position.y = 1.56;
    ghostGroup.add(body, head);
    ghostGroup.position.set(this.playerX, 0, this.playerZ);
    ghostGroup.rotation.y = this.playerRotY;
    this.scene.add(ghostGroup);
    this.vfxList.push({ mesh: ghostGroup, life: 0.22, maxLife: 0.22, fadeMat: mat });
  }

  private spawnEnemyProjectile(
    fromX: number,
    fromZ: number,
    dirX: number,
    dirZ: number,
    atk: number,
    kind: string,
    isBoss: boolean,
    enraged: boolean
  ) {
    const len = Math.max(0.01, Math.hypot(dirX, dirZ));
    const nx = dirX / len;
    const nz = dirZ / len;
    const speed = isBoss ? (enraged ? 17.5 : 14.5) : 13.0;
    const radius = isBoss ? 0.62 : 0.42;

    let colorHex = 0xf43f5e;
    if (kind === 'wyvern' || kind === 'valkyrie') colorHex = 0x38bdf8;
    else if (kind === 'leviathan' || (kind === 'witch' && this.mapId === 6)) colorHex = 0x2dd4bf;
    else if (kind === 'behemoth' || kind === 'demon' || kind === 'malakor') colorHex = 0xf97316;
    else if (kind === 'sentinel') colorHex = 0x67e8f9;

    const projGroup = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.72, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    const aura = new THREE.Mesh(
      new THREE.OctahedronGeometry(radius * 1.15, 0),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    projGroup.add(core, aura);
    const spawnX = fromX + nx * (isBoss ? 1.8 : 0.9);
    const spawnZ = fromZ + nz * (isBoss ? 1.8 : 0.9);
    const spawnY = isBoss ? 1.65 : 1.25;
    projGroup.position.set(spawnX, spawnY, spawnZ);
    this.scene.add(projGroup);

    this.enemyProjectiles.push({
      id: `ep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mesh: projGroup,
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      vx: nx * speed,
      vz: nz * speed,
      radius,
      atk,
      life: 2.6,
    });
  }

  private syncMonsterVisuals() {
    const aliveIds = new Set<string>();
    for (const m of this.monsters) {
      if (m.dead) continue;
      aliveIds.add(m.id);
      if (!this.monsterRigs.has(m.id)) {
        const rig = m.isTrainingDummy
          ? createTrainingDummyRig(m.isBoss, this.shadowTex)
          : createMonsterMeshRig(m.kind, m.isBoss, this.shadowTex, !this.isSoftwareGl, Boolean(m.isMiniBoss));
        rig.root.position.set(m.x, 0, m.z);
        rig.root.rotation.y = m.rotY;
        this.scene.add(rig.root);
        this.monsterRigs.set(m.id, rig);
      }
      if (m.telegraphTimer > 0) {
        if (!this.telegraphMeshes.has(m.id)) {
          const tGroup = new THREE.Group();
          tGroup.position.set(m.telegraphX, 0.06, m.telegraphZ);

          const runeDisc = new THREE.Mesh(
            new THREE.CircleGeometry(m.telegraphRadius, 48),
            new THREE.MeshBasicMaterial({
              map: this.runicTelegraphTex,
              transparent: true,
              opacity: 0.92,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          runeDisc.rotation.x = -Math.PI / 2;

          const outerRim = new THREE.Mesh(
            new THREE.RingGeometry(m.telegraphRadius * 0.94, m.telegraphRadius, 48),
            new THREE.MeshBasicMaterial({
              color: 0xff4444,
              transparent: true,
              opacity: 0.88,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          outerRim.rotation.x = -Math.PI / 2;

          const fillDisc = new THREE.Mesh(
            new THREE.CircleGeometry(m.telegraphRadius, 36),
            new THREE.MeshBasicMaterial({
              color: 0xef4444,
              transparent: true,
              opacity: 0.22,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          fillDisc.rotation.x = -Math.PI / 2;
          fillDisc.scale.setScalar(0.15);

          tGroup.add(runeDisc, outerRim, fillDisc);
          this.scene.add(tGroup);
          this.telegraphMeshes.set(m.id, tGroup);
        }
      } else {
        const tm = this.telegraphMeshes.get(m.id);
        if (tm) {
          this.scene.remove(tm);
          disposeObject3D(tm);
          this.telegraphMeshes.delete(m.id);
        }
      }
    }

    for (const [id, rig] of this.monsterRigs.entries()) {
      if (!aliveIds.has(id)) {
        const killed = this.monsters.some((x) => x.id === id && x.dead && !x.isTrainingDummy);
        if (killed) {
          this.beginMonsterDeath(rig);
        } else {
          this.scene.remove(rig.root);
          disposeObject3D(rig.root);
        }
        this.monsterRigs.delete(id);
      }
    }
    for (const [id, tm] of this.telegraphMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(tm);
        disposeObject3D(tm);
        this.telegraphMeshes.delete(id);
      }
    }
  }

  private beginMonsterDeath(rig: MonsterMeshRig) {
    if (this.dyingRigs.length >= 24) {
      const old = this.dyingRigs.shift();
      if (old) {
        this.scene.remove(old.rig.root);
        disposeObject3D(old.rig.root);
      }
    }
    const mats: Array<{ m: THREE.Material; base: number }> = [];
    const seen = new Set<THREE.Material>();
    rig.root.traverse((child) => {
      const raw = (child as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
      for (const mat of list) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        mats.push({ m: mat, base: mat.opacity });
        mat.transparent = true;
      }
    });
    if (rig.enrageAura) rig.enrageAura.visible = false;
    const x = rig.root.position.x;
    const z = rig.root.position.z;
    const big = rig.isBoss;
    this.spawnHitSparksVfx(x, big ? 2.2 : 1.1, z, 0xfef3c7, big ? 22 : 10);
    this.spawnRingVfx(x, z, big ? 7.5 : 3.2, big ? 0xfbbf24 : 0xe5e7eb, big ? 0.9 : 0.5);
    if (big) {
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.09);
      this.cameraShakeTimer = Math.max(this.cameraShakeTimer, 0.5);
      this.cameraShakeIntensity = Math.max(this.cameraShakeIntensity, 0.4);
    }
    this.dyingRigs.push({ rig, t: 0, dur: big ? 1.5 : 0.75, tilt: (Math.random() - 0.5) * 0.9, mats });
  }

  private updateDyingRigs(dt: number) {
    for (let i = this.dyingRigs.length - 1; i >= 0; i--) {
      const d = this.dyingRigs[i];
      d.t += dt;
      const p = Math.min(1, d.t / d.dur);
      const rig = d.rig;
      const fall = Math.min(1, p * 3);
      rig.body.rotation.x = -1.2 * fall;
      rig.body.rotation.z = d.tilt * fall;
      rig.body.position.y = -(rig.isBoss ? 0.9 : 0.45) * p * p;
      rig.leftLimb.rotation.x = -0.9 * fall;
      rig.rightLimb.rotation.x = -0.6 * fall;
      if (rig.wingsGroup) rig.wingsGroup.rotation.x = 0.6 * fall;
      rig.root.scale.setScalar(1 - 0.35 * p * p);
      const fade = p < 0.5 ? 0 : (p - 0.5) / 0.5;
      for (const e of d.mats) e.m.opacity = e.base * (1 - fade);
      if (p >= 1) {
        this.scene.remove(rig.root);
        disposeObject3D(rig.root);
        this.dyingRigs.splice(i, 1);
      }
    }
  }

  private applyMonsterHitFlash(rig: MonsterMeshRig, hitFlash: number) {
    for (const mat of [rig.mainMaterial, rig.accentMaterial]) {
      if (!mat) continue;
      if (hitFlash > 0) {
        if (!this.flashBase.has(mat)) this.flashBase.set(mat, { c: mat.emissive.clone(), i: mat.emissiveIntensity });
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = 0.5 + 1.6 * Math.min(1, hitFlash / 0.15);
      } else {
        const base = this.flashBase.get(mat);
        if (base) {
          mat.emissive.copy(base.c);
          mat.emissiveIntensity = base.i;
          this.flashBase.delete(mat);
        }
      }
    }
  }

  private tryPerfectDodge() {
    if (this.dashTimer <= 0 || this.perfectDodgeCd > 0 || this.isDowned) return;
    this.perfectDodgeCd = PERFECT_DODGE_COOLDOWN;
    this.ultimateCharge = Math.min(100, this.ultimateCharge + PERFECT_DODGE_ULT_GAIN);
    this.skillCooldowns.dash = Math.max(0, this.skillCooldowns.dash - 0.6);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.06);
    this.spawnRingVfx(this.playerX, this.playerZ, 3.4, 0x67e8f9, 0.5);
    this.spawnHitSparksVfx(this.playerX, 1.2, this.playerZ, 0x67e8f9, 8);
    this.spawnFloatingText('PERFECT DODGE!', new THREE.Vector3(this.playerX, 2.6, this.playerZ), 'crit');
    soundEngine.playSfx('critClang');
  }

  private disposeAmbientParticles() {
    if (this.ambientPoints) {
      this.scene.remove(this.ambientPoints);
      this.ambientPoints.geometry.dispose();
      (this.ambientPoints.material as THREE.Material).dispose();
      this.ambientPoints = null;
    }
    this.ambientVel = null;
    this.ambientSeed = null;
  }

  private rebuildAmbientParticles(mapId: number) {
    this.disposeAmbientParticles();
    const q = this.settings.graphicsQuality;
    if (this.isSoftwareGl || q === 'low') return;
    const count = q === 'high' ? 150 : 90;
    const cfg = AMBIENT_CONFIGS[mapId] ?? AMBIENT_CONFIGS[0];
    const R = 24;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = this.playerX + (Math.random() * 2 - 1) * R;
      pos[i * 3 + 1] = 0.3 + Math.random() * 8.7;
      pos[i * 3 + 2] = this.playerZ + (Math.random() * 2 - 1) * R;
      seed[i] = Math.random() * Math.PI * 2;
      if (cfg.kind === 'rise') {
        vel[i * 3] = (Math.random() - 0.5) * 0.5;
        vel[i * 3 + 1] = 0.4 + Math.random() * 0.7;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
      } else if (cfg.kind === 'fall') {
        vel[i * 3] = (Math.random() - 0.5) * 0.6;
        vel[i * 3 + 1] = -(0.8 + Math.random() * 0.8);
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
      } else {
        vel[i * 3] = (Math.random() - 0.5) * 0.7;
        vel[i * 3 + 1] = (Math.random() - 0.5) * 0.3;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.7;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: getSoftGlowParticleTexture(),
      color: cfg.color,
      size: cfg.size,
      sizeAttenuation: true,
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
      blending: cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.ambientPoints = pts;
    this.ambientVel = vel;
    this.ambientSeed = seed;
    this.ambientKind = cfg.kind;
  }

  private updateAmbientParticles(dt: number, elapsed: number) {
    const mapForAmbient = this.mode === 'lobby' ? 0 : this.mapId;
    const key = `${this.mode}:${mapForAmbient}:${this.settings.graphicsQuality}:${this.isSoftwareGl ? 1 : 0}`;
    if (key !== this.ambientKey) {
      this.ambientKey = key;
      this.rebuildAmbientParticles(mapForAmbient);
    }
    const pts = this.ambientPoints;
    const vel = this.ambientVel;
    const seed = this.ambientSeed;
    if (!pts || !vel || !seed) return;
    const attr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const R = 24;
    const H = 9;
    for (let i = 0; i < seed.length; i++) {
      const ix = i * 3;
      const flutter = Math.sin(elapsed * 1.3 + seed[i]) * 0.25;
      arr[ix] += (vel[ix] + flutter) * dt;
      arr[ix + 1] += vel[ix + 1] * dt;
      arr[ix + 2] += (vel[ix + 2] + Math.cos(elapsed * 1.1 + seed[i]) * 0.2) * dt;
      if (arr[ix + 1] > H) arr[ix + 1] = 0.3;
      else if (arr[ix + 1] < 0.3) arr[ix + 1] = H;
      const dx = arr[ix] - this.playerX;
      const dz = arr[ix + 2] - this.playerZ;
      if (dx > R) arr[ix] -= R * 2;
      else if (dx < -R) arr[ix] += R * 2;
      if (dz > R) arr[ix + 2] -= R * 2;
      else if (dz < -R) arr[ix + 2] += R * 2;
    }
    attr.needsUpdate = true;
  }

  private syncDropVisuals() {
    const active = new Set<string>();
    for (const d of this.drops) {
      active.add(d.id);
      if (!this.dropMeshes.has(d.id)) {
        const geo = d.type === 'gold'
          ? new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12)
          : new THREE.OctahedronGeometry(0.34, 0);
        const mat = new THREE.MeshStandardMaterial({
          color: d.type === 'gold' ? 0xfbbf24 : 0xc084fc,
          emissive: d.type === 'gold' ? 0xd97706 : 0x9333ea,
          emissiveIntensity: 0.9,
          metalness: 0.85,
          roughness: 0.18,
        });
        const mesh = new THREE.Mesh(geo, mat);
        if (d.type === 'gold') mesh.rotation.x = Math.PI / 2;
        mesh.position.set(d.x, 0.45, d.z);
        this.scene.add(mesh);
        this.dropMeshes.set(d.id, mesh);
      }
    }
    for (const [id, mesh] of this.dropMeshes.entries()) {
      if (!active.has(id)) {
        this.scene.remove(mesh);
        disposeObject3D(mesh);
        this.dropMeshes.delete(id);
      }
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      this.keys[e.code] = true;
      const canCombat = this.mode === 'battle' || (this.mode === 'lobby' && this.nearTrainingDummy);
      if (canCombat) {
        if (e.code === 'Space') {
          e.preventDefault();
          this.triggerDash();
        } else if (e.code === 'KeyQ') this.triggerSkill('Q');
        else if (e.code === 'KeyE') this.triggerSkill('E');
        else if (e.code === 'KeyR') this.triggerSkill('R');
        else if (e.code === 'KeyC') this.triggerUltimate();
        else if (e.code === 'Digit1' && this.mode === 'battle') this.triggerUsePotion();
        else if (e.code === 'Tab') {
          e.preventDefault();
          this.toggleLockOn();
        } else if (e.code === 'KeyF' && this.mode === 'battle') {
          this.tryReviveNearby();
        } else if (e.code === 'KeyJ') {
          this.triggerBasicAttack();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys[e.code] = false;
    };

    // Free camera drag: allows mouse drag anywhere on canvas, and touch drag on right 55% (or anywhere in Lobby)
    const onPointerDown = (e: PointerEvent) => {
      const isMouse = e.pointerType === 'mouse';
      const rightThreshold = this.mode === 'battle' && !isMouse ? window.innerWidth * 0.45 : 0;
      if (this.camPointerId === null && e.clientX >= rightThreshold) {
        this.camPointerId = e.pointerId;
        this.camUserDragPauseTimer = 1.8;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (this.camPointerId !== null && e.pointerId === this.camPointerId) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.camUserDragPauseTimer = 1.8;
        const sens = 0.0052 * this.settings.cameraSensitivity;
        this.camYaw -= dx * sens;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens, 0.06, 1.05);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === this.camPointerId) {
        this.camPointerId = null;
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 2 && this.mode === 'battle') {
        this.toggleLockOn();
      }
    };

    const onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      if (this.composer) this.composer.setSize(w, h);
      if (this.bloomPass) this.bloomPass.resolution.set(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('resize', onResize);

    this.unbindEvents = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('resize', onResize);
    };
  }

  private unbindEvents: () => void = () => {};

  public tryReviveNearby() {
    if (this.mode !== 'battle' || this.isDowned) return;
    for (const [uname, r] of this.remoteRigs.entries()) {
      if (!r.isDowned) continue;
      const dist = Math.hypot(r.rig.root.position.x - this.playerX, r.rig.root.position.z - this.playerZ);
      if (dist <= 3.5) {
        this.callbacks.onBroadcastTeamEffect('revive', 0, uname);
        soundEngine.playSfx('revive');
        this.spawnRingVfx(r.rig.root.position.x, r.rig.root.position.z, 2.2, 0x34d399, 0.7);
        break;
      }
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const nowMs = performance.now();
      if (!this.isSoftwareGl && this.settings.fpsLimit > 0) {
        const minDelta = 1000 / this.settings.fpsLimit;
        if (nowMs - this.lastFrameRenderMs < minDelta * 0.92) {
          this.frameId = requestAnimationFrame(tick);
          return;
        }
      }
      this.lastFrameRenderMs = nowMs;

      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.getElapsedTime();

      this.updateSimulation(dt, elapsed);
      if (this.composer && !this.isSoftwareGl && this.settings.graphicsQuality !== 'low') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private resolveCameraWallCollision(
    originX: number,
    originY: number,
    originZ: number,
    goalX: number,
    goalY: number,
    goalZ: number
  ) {
    const wallBoundary = this.mode === 'lobby' ? 22.8 : 50.2;
    let t = 1.0;

    // 1. Check outer castle/arena wall cylinder
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const frac = s / steps;
      const cx = THREE.MathUtils.lerp(originX, goalX, frac);
      const cz = THREE.MathUtils.lerp(originZ, goalZ, frac);
      if (Math.hypot(cx, cz) > wallBoundary) {
        t = Math.min(t, Math.max(0.28, (s - 0.5) / steps));
        break;
      }
      if (this.envHandle) {
        let hitCol = false;
        for (const c of this.envHandle.colliders) {
          if (Math.hypot(cx - c.x, cz - c.z) < c.radius + 0.45 && goalY < c.height) {
            hitCol = true;
            break;
          }
        }
        if (hitCol) {
          t = Math.min(t, Math.max(0.32, (s - 0.5) / steps));
          break;
        }
      }
    }

    _camGoal.set(
      THREE.MathUtils.lerp(originX, goalX, t),
      THREE.MathUtils.lerp(originY, goalY, t),
      THREE.MathUtils.lerp(originZ, goalZ, t)
    );
  }

  private snapCameraToHero() {
    const camDist = this.mode === 'lobby' ? 6.6 : 6.9;
    const shoulderOffset = this.mode === 'lobby' ? 0.55 : 0.92;
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const rawGoalX =
      this.playerX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * camDist + rightX * shoulderOffset;
    const rawGoalY = 1.65 + Math.sin(this.camPitch) * camDist;
    const rawGoalZ =
      this.playerZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * camDist + rightZ * shoulderOffset;

    this.resolveCameraWallCollision(this.playerX, 1.5, this.playerZ, rawGoalX, rawGoalY, rawGoalZ);
    this.camera.position.copy(_camGoal);
    _camLook.set(
      this.playerX + rightX * shoulderOffset * 0.55,
      1.48,
      this.playerZ + rightZ * shoulderOffset * 0.55
    );
    this.camera.lookAt(_camLook);
  }

  private getFootstepSurface(): FootstepSurface {
    if (this.mode === 'battle' && this.monsters.some((m) => m.isBoss && !m.dead)) {
      return 'boss';
    }
    if (this.mode === 'lobby') return 'stone';
    if (this.mapId === 3) return 'ice';
    if (this.mapId === 5 || this.mapId === 6) return 'water';
    if (this.mapId === 1) return 'grass';
    return 'stone';
  }

  private updateSimulation(dt: number, elapsed: number) {
    this.cinematicTimer = Math.max(0, this.cinematicTimer - dt);
    this.camUserDragPauseTimer = Math.max(0, this.camUserDragPauseTimer - dt);
    const simDt = this.cinematicTimer > 0.28 ? dt * 0.36 : dt;

    if (this.envHandle) {
      this.envHandle.update(elapsed, simDt);
    }

    this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - dt);

    // Hit-Stop micro-freeze on heavy crits / finishers: pauses combat motion briefly while letting VFX/camera settle
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      for (let i = this.vfxList.length - 1; i >= 0; i--) {
        const v = this.vfxList[i];
        v.life -= dt;
        if (v.fadeMat && 'opacity' in v.fadeMat) {
          v.fadeMat.opacity = Math.max(0, (v.life / v.maxLife) * 0.85);
        }
        if (v.life <= 0) {
          this.scene.remove(v.mesh);
          disposeObject3D(v.mesh);
          this.vfxList.splice(i, 1);
        }
      }
      return;
    }

    this.skillCooldowns.Q = Math.max(0, this.skillCooldowns.Q - simDt);
    this.skillCooldowns.E = Math.max(0, this.skillCooldowns.E - simDt);
    this.skillCooldowns.R = Math.max(0, this.skillCooldowns.R - simDt);
    this.skillCooldowns.dash = Math.max(0, this.skillCooldowns.dash - simDt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.perfectDodgeCd = Math.max(0, this.perfectDodgeCd - dt);
    this.staggerTimer = Math.max(0, this.staggerTimer - dt);
    this.shieldTimer = Math.max(0, this.shieldTimer - simDt);
    this.buffTimer = Math.max(0, this.buffTimer - simDt);
    this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.comboResetTimer <= 0) {
      this.comboStep = 1;
    }
    if (this.attackAnimTimer <= 0) {
      this.upperAction = 'none';
    }

    this.mp = Math.min(this.maxMp, this.mp + dt * (this.mode === 'lobby' ? 28 : 6.5));

    // Analog movement input (supports both analog Virtual Joystick magnitude and WASD)
    let moveX = this.joyX;
    let moveZ = this.joyY;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveZ -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveZ += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveX -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveX += 1;

    const rawMag = Math.hypot(moveX, moveZ);
    const speedFactor = rawMag > 0.08 ? Math.min(1.0, rawMag) : 0;

    const cls = CLASS_DEFINITIONS[this.profile.active_class];
    const hasIceFloor = Boolean(this.mode === 'battle' && this.envHandle?.hasIceFloor);

    if (this.isDowned) {
      this.downedTimer -= dt;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      if (this.squadCount === 1 && this.downedTimer <= 0 && !this.defeatSent) {
        this.defeatSent = true;
        this.callbacks.onAllPlayersDowned(
          this.gameMode === 'ranked',
          this.gameMode === 'ranked' ? Math.max(0, this.rankedStage - 1) : 0
        );
      }
    } else if (this.staggerTimer > 0) {
      this.playerX += this.staggerKnockX * dt;
      this.playerZ += this.staggerKnockZ * dt;
      this.staggerKnockX *= Math.exp(-8 * dt);
      this.staggerKnockZ *= Math.exp(-8 * dt);
    } else if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.playerX += this.dashDirX * 19.5 * dt;
      this.playerZ += this.dashDirZ * 19.5 * dt;
      this.playerVelX = this.dashDirX * cls.moveSpeed * 0.65;
      this.playerVelZ = this.dashDirZ * cls.moveSpeed * 0.65;
      this.dashAfterimageTimer -= dt;
      if (this.dashAfterimageTimer <= 0) {
        this.dashAfterimageTimer = 0.055;
        this.spawnDashAfterimage();
      }
    } else {
      let desiredVX = 0;
      let desiredVZ = 0;
      if (speedFactor > 0.08) {
        const nx = moveX / rawMag;
        const nz = moveZ / rawMag;
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        const worldMoveX = nx * cosY + nz * sinY;
        const worldMoveZ = -nx * sinY + nz * cosY;

        desiredVX = worldMoveX * cls.moveSpeed * speedFactor;
        desiredVZ = worldMoveZ * cls.moveSpeed * speedFactor;

        if (this.attackAnimTimer <= 0 || !this.lockedMonsterId) {
          this.playerRotY = Math.atan2(worldMoveX, worldMoveZ);
        }
      }

      if (hasIceFloor) {
        const iceGrip = speedFactor > 0.08 ? 3.2 : 1.9;
        this.playerVelX = THREE.MathUtils.damp(this.playerVelX, desiredVX, iceGrip, dt);
        this.playerVelZ = THREE.MathUtils.damp(this.playerVelZ, desiredVZ, iceGrip, dt);
        this.playerX += this.playerVelX * dt;
        this.playerZ += this.playerVelZ * dt;
      } else {
        this.playerVelX = desiredVX;
        this.playerVelZ = desiredVZ;
        this.playerX += desiredVX * dt;
        this.playerZ += desiredVZ * dt;
      }
    }

    // Obstacle & perimeter collision for player
    const maxR = this.mode === 'lobby' ? 21.2 : 49.5;
    const distFromCenter = Math.hypot(this.playerX, this.playerZ);
    if (distFromCenter > maxR) {
      this.playerX = (this.playerX / distFromCenter) * maxR;
      this.playerZ = (this.playerZ / distFromCenter) * maxR;
    }
    if (this.envHandle) {
      for (const c of this.envHandle.colliders) {
        const dx = this.playerX - c.x;
        const dz = this.playerZ - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.radius + 0.55;
        if (d < minD && d > 0.001) {
          this.playerX = c.x + (dx / d) * minD;
          this.playerZ = c.z + (dz / d) * minD;
        }
      }
    }

    // Lobby Training Dummy collision & proximity detection
    if (this.mode === 'lobby') {
      const distToRange = Math.hypot(this.playerX - 10.6, this.playerZ - 5.2);
      const wasNear = this.nearTrainingDummy;
      this.nearTrainingDummy = distToRange <= 7.2;
      if (wasNear && !this.nearTrainingDummy && this.lockedMonsterId) {
        this.lockedMonsterId = null;
        this.lockReticle.visible = false;
      }
      for (const d of this.monsters) {
        const dx = this.playerX - d.x;
        const dz = this.playerZ - d.z;
        const dist = Math.hypot(dx, dz);
        const minD = d.radius + 0.55;
        if (dist < minD && dist > 0.001) {
          this.playerX = d.x + (dx / dist) * minD;
          this.playerZ = d.z + (dz / dist) * minD;
        }
      }
    }

    // Animate local hero with Upper/Lower Body Split + 3-Hit Combo + Dodge Roll + Stagger Recoil
    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
      this.playerRig.root.rotation.y = this.playerRotY;
      this.playerRig.shieldDome.visible = this.shieldTimer > 0;
      this.playerRig.buffRing.visible = this.buffTimer > 0;
      this.playerRig.root.scale.setScalar(this.invulnTimer > 0 ? 1.04 : 1.0);

      const attackProgress =
        this.attackAnimDuration > 0 && this.attackAnimTimer > 0
          ? 1 - this.attackAnimTimer / this.attackAnimDuration
          : 0;
      const dashProgress =
        this.dashTimer > 0 ? THREE.MathUtils.clamp(1 - this.dashTimer / this.dashDuration, 0, 1) : 0;

      const stepped = animateHeroRig(
        this.playerRig,
        speedFactor,
        this.upperAction,
        attackProgress,
        this.dashTimer > 0,
        this.isDowned,
        elapsed,
        dt,
        this.comboStep,
        this.staggerTimer > 0,
        dashProgress
      );
      if (stepped) {
        soundEngine.playSfx('step', { surface: this.getFootstepSurface() });
        this.spawnDustPuff(this.playerX, this.playerZ);
      }
    }

    // Idle breathing animation for Lobby courtyard squad companions
    if (this.mode === 'lobby') {
      for (const compRig of this.lobbyCompanionRigs) {
        animateHeroRig(compRig, 0, 'none', 0, false, false, elapsed, dt);
      }
    }

    // Update remote squad members smoothly
    for (const remote of this.remoteRigs.values()) {
      const dx = remote.targetX - remote.rig.root.position.x;
      const dz = remote.targetZ - remote.rig.root.position.z;
      const moveAmt = Math.min(1, Math.hypot(dx, dz) * 3.5);
      remote.rig.root.position.x = THREE.MathUtils.damp(remote.rig.root.position.x, remote.targetX, 12, dt);
      remote.rig.root.position.z = THREE.MathUtils.damp(remote.rig.root.position.z, remote.targetZ, 12, dt);
      remote.rig.root.rotation.y = remote.targetRotY;
      const remAction = ['attack', 'skill1', 'skill2', 'skill3'].includes(remote.anim) ? remote.anim : 'none';
      const remProg = remAction !== 'none' ? (elapsed * 3) % 1 : 0;
      animateHeroRig(
        remote.rig,
        remote.anim === 'run' ? 1 : moveAmt,
        remAction,
        remProg,
        remote.anim === 'dash',
        remote.isDowned,
        elapsed,
        dt
      );
    }

    // Lock-On or gentle behind-hero chase follow (never fights manual screen drag!)
    const lockedTarget = this.monsters.find((m) => m.id === this.lockedMonsterId && !m.dead);
    if (lockedTarget && this.camPointerId === null && (this.mode === 'battle' || this.nearTrainingDummy)) {
      const targetYaw = Math.atan2(this.playerX - lockedTarget.x, this.playerZ - lockedTarget.z);
      const diff = normalizeAngleDelta(targetYaw - this.camYaw);
      this.camYaw += diff * (1 - Math.exp(-5.5 * dt));
    } else if (
      this.mode === 'battle' &&
      speedFactor > 0.2 &&
      this.camPointerId === null &&
      this.camUserDragPauseTimer <= 0
    ) {
      const desiredChaseYaw = this.playerRotY + Math.PI;
      const diff = normalizeAngleDelta(desiredChaseYaw - this.camYaw);
      this.camYaw += diff * Math.min(1, dt * 0.65);
    }

    // Third-person Over-the-Shoulder Camera + Ultimate Zoom Kick + Wall Collision
    const ultZoomKick =
      this.cinematicTimer > 0 ? Math.sin((this.cinematicTimer / 0.68) * Math.PI) * 1.45 : 0;
    const camDist = (this.mode === 'lobby' ? 6.9 : 6.9) - ultZoomKick;
    const shoulderOffset = this.mode === 'lobby' ? 0.52 : 0.92;
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const rawGoalX =
      this.playerX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * camDist + rightX * shoulderOffset;
    const rawGoalY = 1.65 + Math.sin(this.camPitch) * camDist;
    const rawGoalZ =
      this.playerZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * camDist + rightZ * shoulderOffset;

    this.resolveCameraWallCollision(
      this.playerX,
      1.5,
      this.playerZ,
      rawGoalX,
      rawGoalY,
      rawGoalZ
    );

    const shakeAmt =
      this.cameraShakeTimer > 0
        ? this.cameraShakeIntensity * (this.cameraShakeTimer / 0.24)
        : 0;
    const shakeX = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0;
    const shakeY = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt * 0.8 : 0;

    _camLook.set(
      this.playerX + rightX * shoulderOffset * 0.55 + shakeX * 0.4,
      1.48 + shakeY * 0.4,
      this.playerZ + rightZ * shoulderOffset * 0.55
    );

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 12, dt) + shakeX;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 12, dt) + shakeY;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 12, dt);
    this.camera.lookAt(_camLook);

    if (this.mode === 'battle') {
      this.updateBattleLogic(simDt, elapsed);
    } else {
      this.updateLobbyDummyLogic(simDt, elapsed);
    }

    // Update VFX
    this.updateDyingRigs(dt);
    this.updateAmbientParticles(dt, elapsed);
    for (let i = this.vfxList.length - 1; i >= 0; i--) {
      const v = this.vfxList[i];
      v.life -= dt;
      if (v.growSpeed) v.mesh.scale.addScalar(v.growSpeed * dt);
      if (v.riseSpeed) v.mesh.position.y += v.riseSpeed * dt;
      if (v.vx !== undefined) v.mesh.position.x += v.vx * dt;
      if (v.vy !== undefined) {
        v.mesh.position.y += v.vy * dt;
        v.vy -= 9.5 * dt;
      }
      if (v.vz !== undefined) v.mesh.position.z += v.vz * dt;
      if (v.fadeMat && 'opacity' in v.fadeMat) {
        v.fadeMat.opacity = Math.max(0, (v.life / v.maxLife) * 0.85);
      }
      if (v.life <= 0) {
        this.scene.remove(v.mesh);
        disposeObject3D(v.mesh);
        this.vfxList.splice(i, 1);
      }
    }

    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      const fd = this.floatingDamages[i];
      fd.ttl -= dt;
      fd.worldPos.y += dt * 1.1;
      if (fd.ttl <= 0) {
        this.floatingDamages.splice(i, 1);
      }
    }

    const netAnim =
      this.isDowned
        ? 'downed'
        : this.dashTimer > 0
        ? 'dash'
        : this.upperAction !== 'none'
        ? this.upperAction
        : speedFactor > 0.08
        ? 'run'
        : 'idle';

    this.netSyncTimer += dt;
    if (this.netSyncTimer >= 0.07) {
      this.netSyncTimer = 0;
      this.callbacks.onBroadcastMove({
        x: Number(this.playerX.toFixed(2)),
        z: Number(this.playerZ.toFixed(2)),
        rotY: Number(this.playerRotY.toFixed(2)),
        hp: Math.round(this.hp),
        maxHp: Math.round(this.maxHp),
        isDowned: this.isDowned,
        anim: netAnim,
        shieldActive: this.shieldTimer > 0,
        buffActive: this.buffTimer > 0,
      });
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private updateLobbyDummyLogic(dt: number, elapsed: number) {
    const now = performance.now();
    for (const m of this.monsters) {
      m.hitFlash = Math.max(0, m.hitFlash - dt);
      m.chillTimer = Math.max(0, (m.chillTimer || 0) - dt);
      if (m.burnTimer && m.burnTimer > 0) {
        m.burnTimer = Math.max(0, m.burnTimer - dt);
        m.burnTickTimer = (m.burnTickTimer ?? 0.65) - dt;
        if (m.burnTickTimer <= 0) {
          m.burnTickTimer = 0.75;
          const bDmg = m.burnDps || 24;
          m.hp = Math.max(1, m.hp - bDmg);
          if (m.hp < m.maxHp * 0.15) m.hp = m.maxHp;
          this.recordTrainingDamage(bDmg);
          this.spawnFloatingText(`${bDmg}`, new THREE.Vector3(m.x, m.isBoss ? 2.7 : 2.0, m.z), 'burn');
        }
      }
      if (this.dummyLastHitMs > 0 && now - this.dummyLastHitMs > 4500 && m.hp < m.maxHp) {
        m.hp = m.maxHp;
      }

      const rig = this.monsterRigs.get(m.id);
      if (rig) {
        // Subtle wobble when hit!
        const wobble = m.hitFlash > 0 ? Math.sin(elapsed * 48) * 0.14 : 0;
        rig.body.rotation.z = wobble;
        rig.body.position.y = m.hitFlash > 0 ? 0.06 : 0;
      }
    }

    const locked = this.monsters.find((m) => m.id === this.lockedMonsterId && !m.dead);
    if (locked && this.nearTrainingDummy) {
      this.lockReticle.visible = true;
      this.lockReticle.position.set(locked.x, 0.08, locked.z);
      this.lockReticle.rotation.y += dt * 2.4;
      this.lockReticle.scale.setScalar(locked.isBoss ? 1.35 : 1.0);
    } else if (this.mode === 'lobby') {
      this.lockReticle.visible = false;
    }
  }

  private updateBattleLogic(dt: number, elapsed: number) {
    if (this.envHandle && this.envHandle.poisonZones.length > 0 && !this.isDowned && this.invulnTimer <= 0) {
      this.poisonTickTimer += dt;
      if (this.poisonTickTimer >= 1.1) {
        this.poisonTickTimer = 0;
        for (const pz of this.envHandle.poisonZones) {
          if (Math.hypot(this.playerX - pz.x, this.playerZ - pz.z) <= pz.radius) {
            this.applyIncomingDamageToPlayer(computeHazardTickDamage(this.maxHp, 0.045, 1), false, pz.x, pz.z, true);
            break;
          }
        }
      }
    }

    // Map 7: Molten Lava Pool Hazards
    if (this.envHandle && this.envHandle.lavaZones.length > 0 && !this.isDowned && this.invulnTimer <= 0) {
      this.lavaTickTimer += dt;
      if (this.lavaTickTimer >= 0.85) {
        this.lavaTickTimer = 0;
        for (const lz of this.envHandle.lavaZones) {
          if (Math.hypot(this.playerX - lz.x, this.playerZ - lz.z) <= lz.radius) {
            const diff = DIFFICULTY_MULTIPLIERS[this.difficulty];
            this.applyIncomingDamageToPlayer(computeHazardTickDamage(this.maxHp, 0.06, diff.atk), true, lz.x, lz.z, true);
            this.spawnFloatingText('LAVA BURN!', new THREE.Vector3(this.playerX, 2.5, this.playerZ), 'burn');
            this.spawnHitSparksVfx(this.playerX, 0.45, this.playerZ, 0xf97316, 6);
            break;
          }
        }
      }
    }

    // Update Enemy Ranged Projectiles (dodgeable via Dash or lateral movement!)
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.y += dt * 7;
      p.mesh.rotation.x += dt * 4;

      let destroyed = p.life <= 0 || Math.hypot(p.x, p.z) > 51;
      if (!destroyed && this.envHandle) {
        for (const c of this.envHandle.colliders) {
          if (Math.hypot(p.x - c.x, p.z - c.z) <= c.radius + p.radius * 0.5) {
            destroyed = true;
            this.spawnHitSparksVfx(p.x, p.y, p.z, 0xfbbf24, 4);
            break;
          }
        }
      }
      if (!destroyed && !this.isDowned && this.invulnTimer > 0 && Math.hypot(this.playerX - p.x, this.playerZ - p.z) <= p.radius + 0.55) {
        this.tryPerfectDodge();
      }
      if (!destroyed && !this.isDowned && this.invulnTimer <= 0) {
        if (Math.hypot(this.playerX - p.x, this.playerZ - p.z) <= p.radius + 0.55) {
          this.applyIncomingDamageToPlayer(p.atk, true, p.x, p.z);
          this.spawnHitSparksVfx(this.playerX, 1.2, this.playerZ, 0xef4444, 6);
          destroyed = true;
        }
      }
      if (destroyed) {
        this.scene.remove(p.mesh);
        disposeObject3D(p.mesh);
        this.enemyProjectiles.splice(i, 1);
      }
    }

    if (this.isHost) {
      const aliveCount = this.monsters.filter((m) => !m.dead).length;
      if (aliveCount === 0 && !this.victorySent) {
        if (this.gameMode === 'ranked') {
          if (this.rankedStage < 10) {
            const cleared = this.rankedStage;
            this.callbacks.onRankedStageClear?.(cleared);
            this.loadRankedStage(cleared + 1, false);
          } else {
            this.victorySent = true;
            this.callbacks.onMapVictory(this.mapId, this.difficulty, true, 10);
          }
        } else if (this.wave < 5) {
          this.spawnWave(this.wave + 1);
        } else {
          this.victorySent = true;
          this.callbacks.onMapVictory(this.mapId, this.difficulty, false, 0);
        }
      }

      for (const m of this.monsters) {
        if (m.dead) continue;
        m.hitFlash = Math.max(0, m.hitFlash - dt);
        m.stunTimer = Math.max(0, m.stunTimer - dt);
        m.slowTimer = Math.max(0, m.slowTimer - dt);
        m.chillTimer = Math.max(0, (m.chillTimer || 0) - dt);
        m.attackAnimTimer = Math.max(0, (m.attackAnimTimer || 0) - dt);
        const chillMult = m.chillTimer > 0 ? 0.75 : 1.0;
        m.attackCooldown = Math.max(0, m.attackCooldown - dt * chillMult * (m.enraged ? 1.35 : 1.0));

        // Fire Burn DoT ticks
        if (m.burnTimer && m.burnTimer > 0) {
          m.burnTimer = Math.max(0, m.burnTimer - dt);
          m.burnTickTimer = (m.burnTickTimer ?? 0.65) - dt;
          if (m.burnTickTimer <= 0) {
            m.burnTickTimer = 0.75;
            const bDmg = m.burnDps || 20;
            this.damageMonsterInternal(m, bDmg, false, true, false, 'burn');
            if (m.dead) continue;
          }
        }

        if (m.stunTimer > 0) {
          m.comboHitsLeft = 0;
          m.chargeTargetX = undefined;
          m.chargeTargetZ = undefined;
          continue;
        }

        let targetX = this.playerX;
        let targetZ = this.playerZ;
        let bestDist = this.isDowned ? 999 : Math.hypot(this.playerX - m.x, this.playerZ - m.z);
        for (const r of this.remoteRigs.values()) {
          if (r.isDowned) continue;
          const d = Math.hypot(r.rig.root.position.x - m.x, r.rig.root.position.z - m.z);
          if (d < bestDist) {
            bestDist = d;
            targetX = r.rig.root.position.x;
            targetZ = r.rig.root.position.z;
          }
        }

        // Boss Active Charge Dash Execution
        if (m.attackPattern === 'charge' && m.telegraphTimer <= 0 && m.chargeTargetX !== undefined && m.chargeTargetZ !== undefined) {
          const cdx = m.chargeTargetX - m.x;
          const cdz = m.chargeTargetZ - m.z;
          const cdist = Math.hypot(cdx, cdz);
          if (cdist > 0.6) {
            const chargeSpd = m.speed * (m.enraged ? 4.3 : 3.5);
            const step = Math.min(cdist, chargeSpd * dt);
            m.x += (cdx / cdist) * step;
            m.z += (cdz / cdist) * step;
            m.rotY = Math.atan2(cdx, cdz);
            if (!this.isDowned && this.invulnTimer > 0 && Math.hypot(this.playerX - m.x, this.playerZ - m.z) <= m.radius + 1.35) {
              this.tryPerfectDodge();
            }
            if (!this.isDowned && this.invulnTimer <= 0 && Math.hypot(this.playerX - m.x, this.playerZ - m.z) <= m.radius + 1.35) {
              this.applyIncomingDamageToPlayer(Math.round(m.atk * (m.enraged ? 1.7 : 1.45)), true, m.x, m.z);
              this.spawnHitSparksVfx(this.playerX, 1.2, this.playerZ, 0xef4444, 8);
              m.chargeTargetX = undefined;
              m.chargeTargetZ = undefined;
              m.attackPattern = 'slam';
            }
          } else {
            this.spawnRingVfx(m.x, m.z, 3.6, 0xf97316, 0.45);
            m.chargeTargetX = undefined;
            m.chargeTargetZ = undefined;
            m.attackPattern = 'slam';
          }
          continue;
        }

        // Boss / Mini-Boss Telegraph Resolution
        if (m.telegraphTimer > 0) {
          m.telegraphTimer -= dt;
          if (m.telegraphTimer <= 0) {
            m.attackAnimTimer = 0.44;
            if (m.attackPattern === 'charge' && m.chargeTargetX !== undefined && m.chargeTargetZ !== undefined) {
              soundEngine.playSfx('dash');
              this.spawnRingVfx(m.x, m.z, 2.8, 0xf97316, 0.4);
            } else {
              this.spawnRingVfx(m.telegraphX, m.telegraphZ, m.telegraphRadius, m.enraged ? 0xdc2626 : 0xef4444, 0.55);
              soundEngine.playSfx('explosion');
              const playerDist = Math.hypot(this.playerX - m.telegraphX, this.playerZ - m.telegraphZ);
              if (playerDist <= m.telegraphRadius && this.invulnTimer > 0 && !this.isDowned) {
                this.tryPerfectDodge();
              }
              if (playerDist <= m.telegraphRadius && this.invulnTimer <= 0 && !this.isDowned) {
                this.applyIncomingDamageToPlayer(Math.round(m.atk * (m.enraged ? 1.85 : 1.62)), true, m.telegraphX, m.telegraphZ);
              }
              // Nova Pattern: Fires radial dodgeable energy bolts around Boss!
              if (m.attackPattern === 'nova') {
                const boltCount = m.enraged ? 8 : 6;
                for (let bIdx = 0; bIdx < boltCount; bIdx++) {
                  const a = (bIdx / boltCount) * Math.PI * 2;
                  this.spawnEnemyProjectile(m.x, m.z, Math.sin(a), Math.cos(a), Math.round(m.atk * 0.9), m.kind, true, Boolean(m.enraged));
                }
              }
              // Malakor Enrage Phase 2: Consecutive Multi-Zone AoE Chain!
              if (m.enraged && (m.enrageChainCount || 0) > 0) {
                m.enrageChainCount = (m.enrageChainCount || 1) - 1;
                m.telegraphTimer = 0.95;
                m.telegraphX = targetX + (Math.random() - 0.5) * 3.0;
                m.telegraphZ = targetZ + (Math.random() - 0.5) * 3.0;
                m.telegraphRadius = 5.4;
                soundEngine.playSfx('warning');
              }
            }
          }
          continue;
        }

        // Boss Active 3-Hit Rapid Slash Combo
        if (m.isBoss && (m.comboHitsLeft || 0) > 0) {
          if (m.attackCooldown <= 0) {
            const dxC = targetX - m.x;
            const dzC = targetZ - m.z;
            const distC = Math.max(0.01, Math.hypot(dxC, dzC));
            m.rotY = Math.atan2(dxC, dzC);
            const lunge = Math.min(1.65, Math.max(0, distC - m.radius));
            m.x += (dxC / distC) * lunge;
            m.z += (dzC / distC) * lunge;
            m.attackAnimTimer = 0.34;
            this.spawnComboSlashTrail(m.x, m.z, m.rotY, ((4 - (m.comboHitsLeft || 1)) as 1 | 2 | 3), m.enraged ? '#ef4444' : '#f59e0b', 2.05);
            soundEngine.playSfx('slash');
            if (!this.isDowned && this.invulnTimer > 0 && Math.hypot(this.playerX - m.x, this.playerZ - m.z) <= m.attackRange + 1.05) {
              this.tryPerfectDodge();
            }
            if (!this.isDowned && this.invulnTimer <= 0 && Math.hypot(this.playerX - m.x, this.playerZ - m.z) <= m.attackRange + 1.05) {
              this.applyIncomingDamageToPlayer(Math.round(m.atk * (m.enraged ? 1.15 : 0.95)), (m.comboHitsLeft || 1) === 1, m.x, m.z);
            }
            m.comboHitsLeft = (m.comboHitsLeft || 1) - 1;
            m.attackCooldown = m.comboHitsLeft > 0 ? (m.enraged ? 0.3 : 0.38) : (m.enraged ? 1.65 : 2.25);
          }
          continue;
        }

        const dx = targetX - m.x;
        const dz = targetZ - m.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.1) {
          m.rotY = Math.atan2(dx, dz);
        }

        const slowMult = m.slowTimer > 0 ? 0.5 : chillMult;
        const enrageSpd = m.enraged ? 1.35 : 1.0;
        const spd = m.speed * slowMult * enrageSpd;

        // Flanking Approach & Soft Separation (prevents enemies stacking in one blob)
        if (m.isRanged) {
          if (dist > m.attackRange) {
            const slotAngle = (((m.flankSlot ?? 0) % 5) - 2) * 0.38;
            const c = Math.cos(slotAngle);
            const s = Math.sin(slotAngle);
            const fx = (dx * c - dz * s) / Math.max(0.01, dist);
            const fz = (dx * s + dz * c) / Math.max(0.01, dist);
            m.x += fx * spd * dt;
            m.z += fz * spd * dt;
          } else if (dist < 4.6) {
            // Backstep kite away from melee player
            m.x -= (dx / Math.max(0.01, dist)) * spd * 0.72 * dt;
            m.z -= (dz / Math.max(0.01, dist)) * spd * 0.72 * dt;
          } else if (m.attackCooldown <= 0) {
            m.attackAnimTimer = 0.44;
            m.attackCooldown = 1.85 + Math.random() * 0.45;
            this.spawnEnemyProjectile(m.x, m.z, dx, dz, Math.round(m.atk * 0.96), m.kind, false, false);
            soundEngine.playSfx('magic');
          }
        } else if (dist > m.attackRange) {
          let moveDirX = dx / Math.max(0.01, dist);
          let moveDirZ = dz / Math.max(0.01, dist);
          if (!m.isBoss && dist > 2.8 && dist < 17) {
            const slotAngle = (((m.flankSlot ?? 0) % 5) - 2) * 0.55;
            const blend = Math.min(1, (dist - 2.6) / 6.0);
            const ang = slotAngle * blend;
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const rx = moveDirX * c - moveDirZ * s;
            const rz = moveDirX * s + moveDirZ * c;
            moveDirX = rx;
            moveDirZ = rz;
          }
          m.x += moveDirX * spd * dt;
          m.z += moveDirZ * spd * dt;

          // Boss long-range Charge Trigger when player stays at mid-distance
          if (m.isBoss && m.attackCooldown <= 0 && dist >= 4.8 && dist <= 15.5 && Math.random() < 0.38) {
            const dirLen = Math.max(0.01, dist);
            m.attackPattern = 'charge';
            m.chargeTargetX = THREE.MathUtils.clamp(m.x + (dx / dirLen) * (dist + 4.0), -44, 44);
            m.chargeTargetZ = THREE.MathUtils.clamp(m.z + (dz / dirLen) * (dist + 4.0), -44, 44);
            m.telegraphTimer = m.enraged ? 0.75 : 0.95;
            m.telegraphX = m.chargeTargetX;
            m.telegraphZ = m.chargeTargetZ;
            m.telegraphRadius = 2.6;
            m.attackCooldown = m.enraged ? 2.2 : 3.0;
            soundEngine.playSfx('warning');
          }
        } else if (m.attackCooldown <= 0) {
          if (m.isBoss) {
            const roll = Math.random();
            if (roll < 0.36) {
              // 3-Hit Rapid Boss Slash Combo!
              m.attackPattern = 'combo3';
              m.comboHitsLeft = 3;
              m.attackCooldown = 0.22;
              m.attackAnimTimer = 0.44;
              soundEngine.playSfx('warning');
            } else {
              m.attackPattern = roll < 0.66 ? 'nova' : 'slam';
              m.telegraphTimer = m.enraged ? 0.98 : 1.32;
              m.telegraphX = targetX;
              m.telegraphZ = targetZ;
              m.telegraphRadius = m.enraged ? 5.8 : 4.9;
              m.attackCooldown = m.enraged ? 2.0 : 2.9;
              if (m.enraged) m.enrageChainCount = 2;
              soundEngine.playSfx('warning');
            }
          } else if (m.isMiniBoss && Math.random() < 0.55) {
            m.attackPattern = 'slam';
            m.telegraphTimer = 1.25;
            m.telegraphX = targetX;
            m.telegraphZ = targetZ;
            m.telegraphRadius = 4.0;
            m.attackCooldown = 2.8;
            soundEngine.playSfx('warning');
          } else {
            m.attackAnimTimer = 0.42;
            m.attackCooldown = m.isMiniBoss ? 1.55 : 1.45;
            soundEngine.playSfx('slash');
            if (bestDist <= m.attackRange + 0.75 && !this.isDowned && this.invulnTimer > 0 && Math.hypot(this.playerX - m.x, this.playerZ - m.z) <= m.attackRange + 0.95) {
              this.tryPerfectDodge();
            }
            if (bestDist <= m.attackRange + 0.75 && !this.isDowned && this.invulnTimer <= 0) {
              if (Math.hypot(this.playerX - m.x, this.playerZ - m.z) <= m.attackRange + 0.95) {
                this.applyIncomingDamageToPlayer(m.atk, Boolean(m.isMiniBoss), m.x, m.z);
              }
            }
          }
        }

        // Soft enemy-enemy separation so mobs surround cleanly without stacking
        for (const other of this.monsters) {
          if (other.dead || other.id === m.id) continue;
          const sdx = m.x - other.x;
          const sdz = m.z - other.z;
          const sd = Math.hypot(sdx, sdz);
          const minSep = m.radius + other.radius + 0.35;
          if (sd < minSep && sd > 0.001) {
            const push = (minSep - sd) * 0.35;
            m.x += (sdx / sd) * push;
            m.z += (sdz / sd) * push;
          }
        }
        const mDist = Math.hypot(m.x, m.z);
        if (mDist > 48.5) {
          m.x = (m.x / mDist) * 48.5;
          m.z = (m.z / mDist) * 48.5;
        }
      }

      this.hostMonsterSyncTimer += dt;
      if (this.hostMonsterSyncTimer >= 0.1) {
        this.hostMonsterSyncTimer = 0;
        this.callbacks.onBroadcastMonsters(this.monsters);
      }
      this.syncMonsterVisuals();
    }

    const locked = this.monsters.find((m) => m.id === this.lockedMonsterId && !m.dead);
    if (locked) {
      this.lockReticle.visible = true;
      this.lockReticle.position.set(locked.x, 0.08, locked.z);
      this.lockReticle.rotation.y += dt * 2.4;
      this.lockReticle.scale.setScalar(locked.isBoss ? 2.25 : locked.isMiniBoss ? 1.55 : 1.0);
    } else {
      this.lockReticle.visible = false;
    }

    for (const m of this.monsters) {
      if (m.dead) continue;
      const rig = this.monsterRigs.get(m.id);
      if (!rig) continue;
      const prevX = rig.root.position.x;
      const prevZ = rig.root.position.z;
      rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, m.x, 14, dt);
      rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, m.z, 14, dt);
      rig.root.rotation.y = m.rotY;
      const isMoving = Math.hypot(rig.root.position.x - prevX, rig.root.position.z - prevZ) > 0.012;
      animateMonsterRig(
        rig,
        isMoving,
        m.attackAnimTimer || 0,
        m.telegraphTimer,
        Boolean(m.enraged),
        elapsed,
        dt,
        m.kind
      );
      if (m.hitFlash > 0) {
        rig.body.position.y += 0.08;
        rig.body.rotation.x -= 0.1 * Math.min(1, m.hitFlash / 0.15);
      }

      // Animate Runic AoE Telegraph Circle if active
      const tGroup = this.telegraphMeshes.get(m.id);
      if (tGroup && m.telegraphTimer > 0) {
        tGroup.position.set(m.telegraphX, 0.06, m.telegraphZ);
        if (tGroup.children[0]) tGroup.children[0].rotation.z += dt * 1.15;
        if (tGroup.children[2]) {
          const maxTele = m.enraged ? 1.05 : 1.45;
          const prog = THREE.MathUtils.clamp(1 - m.telegraphTimer / maxTele, 0.12, 1.0);
          tGroup.children[2].scale.setScalar(prog);
        }
      }

      // Enrage Phase 2 visual aura & pulsing dark crimson-obsidian lava glow
      if (m.enraged && rig.enrageAura) {
        rig.enrageAura.visible = true;
        const mat = rig.enrageAura.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.62 + Math.sin(elapsed * 8) * 0.28;
        rig.enrageAura.rotation.z += dt * 2.8;
        if (rig.mainMaterial) {
          rig.mainMaterial.emissive.setHex(0xff3b00);
          rig.mainMaterial.emissiveIntensity = 2.6 + Math.sin(elapsed * 7) * 0.7;
        }
        if (rig.accentMaterial) {
          rig.accentMaterial.emissive.setHex(0xef4444);
          rig.accentMaterial.emissiveIntensity = 1.9 + Math.sin(elapsed * 9) * 0.55;
        }
        if (rig.coreMaterial) {
          rig.coreMaterial.emissiveIntensity = 3.2 + Math.sin(elapsed * 10) * 0.8;
        }
        if (rig.wingMaterial) {
          rig.wingMaterial.emissiveIntensity = 1.35 + Math.sin(elapsed * 7) * 0.4;
        }
        if (rig.bladeMaterial) {
          rig.bladeMaterial.emissiveIntensity = 2.9 + Math.sin(elapsed * 8) * 0.6;
        }
      }
      this.applyMonsterHitFlash(rig, m.hitFlash);
    }

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const mesh = this.dropMeshes.get(d.id);
      const dist = Math.hypot(this.playerX - d.x, this.playerZ - d.z);
      if (dist < 6.0 && !this.isDowned) {
        d.x = THREE.MathUtils.damp(d.x, this.playerX, 8, dt);
        d.z = THREE.MathUtils.damp(d.z, this.playerZ, 8, dt);
      }
      if (mesh) {
        mesh.position.set(d.x, 0.45 + Math.sin(elapsed * 4 + i) * 0.12, d.z);
        mesh.rotation.y += dt * 3.0;
      }
      if (dist < 1.35 && !this.isDowned) {
        this.callbacks.onPickupDrop(d);
        this.spawnFloatingText(
          d.type === 'gold' ? `+${d.amount} Gold` : `+${d.amount} Ticket`,
          new THREE.Vector3(this.playerX, 2.0, this.playerZ),
          'gold'
        );
        soundEngine.playSfx('coin');
        this.drops.splice(i, 1);
        this.syncDropVisuals();
      }
    }
  }

  private applyIncomingDamageToPlayer(
    rawAtk: number,
    triggerHeavyStagger = false,
    srcX?: number,
    srcZ?: number,
    trueDamage = false
  ) {
    const stats = computePlayerCombatStats(this.profile);
    const mitigation = 100 / (100 + stats.def * 1.35);
    const shieldMult = this.shieldTimer > 0 ? 0.45 : 1.0;
    const dmg = Math.max(6, Math.round(rawAtk * (trueDamage ? 1 : mitigation) * shieldMult));
    this.hp = Math.max(0, this.hp - dmg);
    this.spawnFloatingText(`-${dmg}`, new THREE.Vector3(this.playerX, 2.0, this.playerZ), 'playerHit');

    if (triggerHeavyStagger || dmg >= this.maxHp * 0.18) {
      this.staggerTimer = 0.24;
      const kx = srcX !== undefined ? this.playerX - srcX : -Math.sin(this.playerRotY);
      const kz = srcZ !== undefined ? this.playerZ - srcZ : -Math.cos(this.playerRotY);
      const kLen = Math.max(0.01, Math.hypot(kx, kz));
      this.staggerKnockX = (kx / kLen) * 6.5;
      this.staggerKnockZ = (kz / kLen) * 6.5;
      this.cameraShakeTimer = 0.2;
      this.cameraShakeIntensity = 0.24;
      soundEngine.playSfx('hit');
    }

    if (this.hp <= 0 && !this.isDowned) {
      this.isDowned = true;
      this.downedTimer = this.squadCount === 1 ? 4.0 : 25.0;
      this.lockedMonsterId = null;
      this.lockReticle.visible = false;
    }
  }

  private emitHudSnapshot() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    const projectedDamages: FloatingDamageText[] = [];
    for (const fd of this.floatingDamages) {
      _vec3A.copy(fd.worldPos).project(this.camera);
      if (_vec3A.z > 1) continue;
      projectedDamages.push({
        id: fd.id,
        text: fd.text,
        kind: fd.kind,
        isWeakness: fd.isWeakness,
        element: fd.element,
        screenX: ((_vec3A.x + 1) / 2) * w,
        screenY: ((-_vec3A.y + 1) / 2) * h,
      });
    }

    const locked = this.monsters.find((m) => m.id === this.lockedMonsterId && !m.dead);
    const boss = this.mode === 'battle' ? this.monsters.find((m) => m.isBoss && !m.dead) : undefined;
    soundEngine.setBossOrchestra(Boolean(boss), Boolean(boss?.enraged));
    const mapDef = MAP_DEFINITIONS.find((m) => m.id === this.mapId) || MAP_DEFINITIONS[0];

    const projectAnchor = (wx: number, wy: number, wz: number) => {
      if (this.mode !== 'lobby') return { x: 0, y: 0, visible: false };
      _vec3A.set(wx, wy, wz).project(this.camera);
      if (_vec3A.z > 1 || _vec3A.z < -1) return { x: 0, y: 0, visible: false };
      const sx = ((_vec3A.x + 1) / 2) * w;
      const sy = ((-_vec3A.y + 1) / 2) * h;
      const visible = sx > w * 0.06 && sx < w * 0.94 && sy > h * 0.14 && sy < h * 0.72;
      return { x: Math.round(sx), y: Math.round(sy), visible };
    };

    const lobbyAnchors = {
      blacksmith: projectAnchor(-11, 3.05, -7),
      gacha: projectAnchor(11, 3.35, -7),
    };

    let nearbyDownedUser: string | null = null;
    if (this.mode === 'battle' && !this.isDowned) {
      for (const [uname, r] of this.remoteRigs.entries()) {
        if (!r.isDowned) continue;
        if (Math.hypot(r.rig.root.position.x - this.playerX, r.rig.root.position.z - this.playerZ) <= 3.5) {
          nearbyDownedUser = uname;
          break;
        }
      }
    }

    const stats = computePlayerCombatStats(this.profile);
    const now = performance.now();
    const cutoff = now - 5000;
    let recentSum = 0;
    for (const entry of this.dummyRecentHits) {
      if (entry.timeMs >= cutoff) recentSum += entry.dmg;
    }
    const elapsedDummySec =
      this.dummyFirstHitMs > 0
        ? Math.max(0.5, Math.min(5, (Math.max(this.dummyLastHitMs, now) - this.dummyFirstHitMs) / 1000))
        : 0;
    const dps = elapsedDummySec > 0 ? Math.round(recentSum / elapsedDummySec) : 0;

    const alliesRadar: { username: string; x: number; z: number; classType: ClassType }[] = [];
    for (const [uname, rem] of this.remoteRigs.entries()) {
      alliesRadar.push({
        username: uname,
        x: rem.rig.root.position.x,
        z: rem.rig.root.position.z,
        classType: rem.classType,
      });
    }

    const enemiesRadar = this.monsters
      .filter((m) => !m.dead)
      .map((m) => ({
        x: m.x,
        z: m.z,
        isBoss: m.isBoss,
        isMiniBoss: m.isMiniBoss,
      }));

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      mp: Math.round(this.mp),
      maxMp: Math.round(this.maxMp),
      isDowned: this.isDowned,
      downedTimer: Math.max(0, this.downedTimer),
      skillCooldowns: { ...this.skillCooldowns },
      lockedTarget: locked
        ? {
            id: locked.id,
            name: locked.name,
            hp: locked.hp,
            maxHp: locked.maxHp,
            isBoss: locked.isBoss,
            weaknessElement: locked.weaknessElement,
            burnActive: (locked.burnTimer || 0) > 0,
            chillActive: (locked.chillTimer || 0) > 0,
          }
        : null,
      bossInfo: boss
        ? {
            name: boss.name,
            title: mapDef.boss.title,
            hp: boss.hp,
            maxHp: boss.maxHp,
            enraged: Boolean(boss.enraged),
            weaknessElement: boss.weaknessElement,
            stunGauge: boss.stunGauge || 0,
            maxStunGauge: boss.maxStunGauge || 100,
            burnActive: (boss.burnTimer || 0) > 0,
            chillActive: (boss.chillTimer || 0) > 0,
          }
        : null,
      waveText:
        this.gameMode === 'ranked'
          ? this.rankedStage === 10
            ? 'STAGE 10 / 10 (FINAL BOSS)'
            : this.rankedStage === 5
            ? 'STAGE 5 / 10 (MINI-BOSS)'
            : `STAGE ${this.rankedStage} / 10`
          : this.wave === 5
          ? 'GELOMBANG 5 / 5 (FINAL BOSS)'
          : this.wave === 3
          ? 'MINI-BOSS · GELOMBANG 3 / 5'
          : `GELOMBANG ${this.wave} / 5`,
      monstersAlive: this.monsters.filter((m) => !m.dead && !m.isTrainingDummy).length,
      nearbyDownedUser,
      reviveProgress: this.reviveProgress,
      floatingDamages: projectedDamages,
      shieldRemaining: this.shieldTimer,
      buffRemaining: this.buffTimer,
      comboStep: this.comboStep,
      ultimateCharge: Math.round(this.ultimateCharge),
      cinematicActive: this.cinematicTimer > 0,
      gameMode: this.gameMode,
      rankedStage: this.rankedStage,
      nearTrainingDummy: this.nearTrainingDummy,
      activeWeaponElement: stats.weaponElement,
      lobbyAnchors,
      trainingDps: {
        dps,
        totalDamage: this.dummyTotalDamage,
        maxHit: this.dummyMaxHit,
        activeSeconds:
          this.dummyFirstHitMs > 0 ? Number(((Math.max(this.dummyLastHitMs, now) - this.dummyFirstHitMs) / 1000).toFixed(1)) : 0,
      },
      radarData: {
        arenaRadius: this.mode === 'lobby' ? 23 : 52,
        player: { x: this.playerX, z: this.playerZ, rotY: this.playerRotY },
        allies: alliesRadar,
        enemies: enemiesRadar,
      },
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.clearLobbyCompanions();
    this.clearBattleEntities();
    if (this.envHandle) this.envHandle.dispose();
    this.disposeAmbientParticles();
    this.shadowTex.dispose();
    this.runicTelegraphTex.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
