// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Core 3D Gameplay, Combat, Base-Building, Wave Director & Camera Engine
// ============================================================================

import * as THREE from 'three';
import {
  ACHIEVEMENTS,
  BIOME_LIST,
  DIFFICULTIES,
  ELITE_AFFIXES,
  ELITE_AFFIX_LIST,
  ENEMIES,
  EQUIPMENT_LIST,
  FIELD_LOGS,
  GAME_CONSTANTS,
  MECHS,
  POWER_CONSTANTS,
  SUPERWEAPON_CONSTANTS,
  SYNERGY_BONUSES,
  TOTAL_CAMPAIGN_WAVES,
  TOWERS,
  TOWER_LIST,
  TOWER_SELL_REFUND_COMBAT,
  TOWER_SELL_REFUND_PREP,
  WEAPON_MODES,
  WEAPON_MODE_LIST,
  WORLD_RELAYS,
  WORLD_VAULTS,
  computeMutatorChronoMult,
  getDailyTrialConfig,
  getEvolutionTierForLevel,
  getWaveConfig,
  getXpForNextLevel,
  rollWaveGearDrop,
  type AchievementConfig,
  type AchievementId,
  type BiomeId,
  type DailyTrialConfig,
  type DifficultyId,
  type EliteAffixId,
  type EnemyId,
  type GearConfig,
  type GearId,
  type GearSlot,
  type MechId,
  type MetaUpgradeId,
  type MutatorId,
  type SpawnDirection,
  type TowerId,
  type TowerTargetPriority,
  type WaveConfig,
  type WeaponModeId,
} from '../data';
import { createArkBeaconMesh, createSurvivorMesh } from '../art/charactersAndBeacon';
import {
  OrbitalRocketSystem,
  PowerGridVisuals,
  createCosmicSkyDome,
  createOrbitalArkRing,
} from '../art/dysonTitle';
import { createWastelandEnvironment, type WastelandEnvironment } from '../art/environment';
import { PostFXPipeline, createWastelandEnvironmentMap } from '../art/postfx';
import { createRangeRingMesh } from '../art/rangeRing';
import type { ArkBeaconRig, BuildPreviewRig, SurvivorRig } from '../art/rigTypes';
import { createHoloShieldMaterial, createTacticalAuraMaterial } from '../art/shaders';
import { getGlowSpriteTexture } from '../art/textures';
import { createTowerMesh } from '../art/towers';
import { TacticalTelegraphSystem } from '../art/tacticalTelegraph';
import { VFXSystem } from '../art/vfx';

type CombatArtModule = typeof import('../art/combatArt');
import type {
  CosmicSkyDomeRig,
  IOrbitalRocketSystem,
  IPowerGridVisuals,
  IWastelandWeatherSystem,
  OrbitalArkRingRig,
  PowerLinkEndpoint,
  SynergyLinkEndpoint,
  WeatherState,
} from '../art/dysonTypes';
import { audioEngine } from '../audio/AudioEngine';
import type { IGameController, SnapshotListener } from './GameController';
import { metaStore } from './MetaStore';
import { NarrativeManager } from './NarrativeManager';
import { UpgradeSystem, type DraftSource } from './UpgradeSystem';
import type {
  ActiveSynergyStatus,
  AudioSettings,
  BossHudSnapshot,
  BossIntroSnapshot,
  BossLocatorSnapshot,
  BountyCompletionToast,
  BountyType,
  BuildPreviewHintSnapshot,
  ComputedStats,
  DamageContributionEntry,
  DamageSourceKey,
  DraftState,
  FeverStateSnapshot,
  FloatingTextEvent,
  GameScreen,
  GameStateSnapshot,
  GoldenLootSnapshot,
  GraphicsQuality,
  MinimapBlip,
  OnboardingProgressSnapshot,
  PoiLocatorSnapshot,
  RunStats,
  SelectedTowerSnapshot,
  TelemetrySnapshot,
  TopTowerRecord,
  TowerSynergyTag,
  WaveClearGrade,
  WaveGradeBannerSnapshot,
  WaveLaneEnemySummary,
  WaveLaneIntel,
  WavePhase,
} from './types';
import type {
  ActiveSpawnGroup,
  AutonomousDroneEntity,
  EnemyEntity,
  NapalmZone,
  PendingOrbitalStrike,
  PendingRocketSalvo,
  PendingTitanAftershock,
  PickupEntity,
  ProjectileEntity,
  ResourceNodeEntity,
  TowerEntity,
  WorldRelayEntity,
  WorldVaultEntity,
} from './entities';
import {
  clamp,
  directionToVector,
  disposeObject3D,
  dist2D,
  distSq2D,
  getBiomeAt,
  lerp,
  lerpAngle,
  resolveCircleCollisions,
  snapToBuildGrid,
  type CircleCollider,
} from './spatial';

const ARENA_PLAYABLE_LIMIT = 86;
const BEACON_COLLISION_RADIUS = 3.8;
const BEACON_BUILD_CLEARANCE = 5.2;
const PLAYER_RADIUS = 0.65;
const MAX_FLOATING_TEXTS = 40;
const SNAPSHOT_BROADCAST_INTERVAL = 1 / 18; // ~18Hz smooth HUD updates
const COMBO_DURATION = 4.0;
const GUARDIAN_SAFE_RADIUS = 34;
const GUARDIAN_AGGRO_RADIUS = 16;
const GUARDIAN_LEASH_RADIUS = 38;
const WAVE_WARNING_RADIUS = 25.5;
const WAVE_LANE_MARKER_RADIUS = 28.0;
const SYNERGY_BRITTLE_RANGE = 15.5;
const SYNERGY_THERMAL_RANGE = 17.0;
const SYNERGY_BRITTLE_RANGE_SQ = SYNERGY_BRITTLE_RANGE * SYNERGY_BRITTLE_RANGE;
const SYNERGY_THERMAL_RANGE_SQ = SYNERGY_THERMAL_RANGE * SYNERGY_THERMAL_RANGE;
const SYNERGY_TEXT_COOLDOWN_SEC = 1.2;
const SUPERWEAPON_LOCK_DURATION = 0.5;
const SUPERWEAPON_CAM_BIAS_MAX = 26.0;
const TOWER_SPAWN_ANIM_DURATION = 0.28;
const RESOURCE_NODE_CULL_DIST_SQ = 44 * 44;
const PICKUP_CULL_DIST_SQ = 48 * 48;
const HURT_ARC_DURATION = 0.55;

const WAVE_ENEMY_SHORT_LABELS: Partial<Record<EnemyId, string>> = {
  skitterling: '虫群',
  spore_spitter: '吐酸',
  carapace_brute: '重甲',
  phase_stalker: '刺客',
  void_carrier: '母巢',
  rift_behemoth: '巨兽BOSS',
  overlord_leviathan: '主宰BOSS',
  void_sovereign: '君主BOSS',
};

const SPAWN_DIRECTION_LABELS: Record<SpawnDirection, string> = {
  north: '正北',
  south: '正南',
  east: '正东',
  west: '正西',
  northeast: '东北',
  northwest: '西北',
  southeast: '东南',
  southwest: '西南',
};

const QUICK_BLUEPRINT_SLOTS: ReadonlyArray<{ towerId: TowerId; x: number; z: number }> = [
  { towerId: 'pulse_turret', x: 0, z: -11 },
  { towerId: 'pulse_turret', x: -11, z: 0 },
  { towerId: 'pulse_turret', x: 11, z: 0 },
  { towerId: 'pulse_turret', x: 0, z: 11 },
  { towerId: 'solar_collector', x: -9, z: -9 },
  { towerId: 'solar_collector', x: 9, z: -9 },
];

const DAY_SKY = new THREE.Color('#3b2c25');
const NIGHT_SKY = new THREE.Color('#131124');
const BOSS_SKY = new THREE.Color('#1f0e1c');

const DAY_SUN_COLOR = new THREE.Color('#ffdfb0');
const NIGHT_SUN_COLOR = new THREE.Color('#7f9cf5');
const BOSS_SUN_COLOR = new THREE.Color('#f87171');

const DAY_HEMI_SKY = new THREE.Color('#ffe8cc');
const DAY_HEMI_GROUND = new THREE.Color('#664a3a');
const NIGHT_HEMI_SKY = new THREE.Color('#4c5c8a');
const NIGHT_HEMI_GROUND = new THREE.Color('#1d1528');

const TEMP_VEC3 = new THREE.Vector3();
const TEMP_VEC3_B = new THREE.Vector3();
const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// Cinematic Title Screen (frames Hero Mech + Ark Beacon in open right 56% viewport)
const TITLE_CAM_BASE_X = -6.0;
const TITLE_CAM_BASE_Y = 5.4;
const TITLE_CAM_BASE_Z = 20.6;
const TITLE_LOOK_BASE_X = -4.0;
const TITLE_LOOK_BASE_Y = 4.1;
const TITLE_LOOK_BASE_Z = 4.2;
const TITLE_HERO_YAW = -0.24;

// Armory 3D Showcase (low 3/4 hero portrait in open left 52%, facing away from Beacon)
const ARMORY_CAM_X = -5.08;
const ARMORY_CAM_Y = 2.55;
const ARMORY_CAM_Z = 4.94;
const ARMORY_LOOK_X = -1.23;
const ARMORY_LOOK_Y = 1.35;
const ARMORY_LOOK_Z = 10.26;
const ARMORY_HERO_YAW = -1.94;

function createEmptyRunStats(): RunStats {
  return {
    score: 0,
    wavesCleared: 0,
    enemiesKilled: 0,
    bossesKilled: 0,
    towersBuilt: 0,
    scrapHarvested: 0,
    crystalHarvested: 0,
    relicsOpened: 0,
    logsDiscovered: 0,
    damageDealtPlayer: 0,
    damageDealtTowers: 0,
    elapsedSeconds: 0,
    chronoShardsEarned: 0,
    damageBySource: {},
    synergyTriggers: 0,
    earlyLaunchCount: 0,
    vaultsOpened: 0,
    perfectWaves: 0,
    isNewBestScore: false,
    isNewBestWave: false,
  };
}

export class GameEngine implements IGameController {
  // DOM & Three.js Core
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private envMap!: THREE.Texture;
  private postFX!: PostFXPipeline;
  private readonly fog: THREE.FogExp2;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly beaconLight: THREE.PointLight;
  private readonly playerLight: THREE.PointLight;
  private readonly armoryKeyLight: THREE.PointLight;
  private readonly armoryRimLight: THREE.PointLight;

  // World Groups & Art Systems
  private environment!: WastelandEnvironment;
  private skyDome!: CosmicSkyDomeRig;
  private orbitalArkRing!: OrbitalArkRingRig;
  private powerGridVisuals!: IPowerGridVisuals;
  private tacticalTelegraph!: TacticalTelegraphSystem;
  private orbitalRocketSystem!: IOrbitalRocketSystem;
  private weatherSystem: IWastelandWeatherSystem | null = null;
  private combatArt: CombatArtModule | null = null;
  private combatArtPromise: Promise<CombatArtModule | null> | null = null;
  private startingRunPending = false;
  private beaconRig!: ArkBeaconRig;
  private survivorRig!: SurvivorRig;
  private vfx!: VFXSystem;
  private readonly entitiesRoot: THREE.Group;
  private readonly dioramaGroup: THREE.Group;
  private readonly waveWarningGroup: THREE.Group;
  private waveWarningChevrons: Array<{
    group: THREE.Group;
    dirX: number;
    dirZ: number;
    materials: THREE.MeshBasicMaterial[];
  }> = [];
  private dustPoints!: THREE.Points;
  private dustBasePositions!: Float32Array;

  // Shared Projectile Geometries & Materials (Zero per-shot GPU allocation)
  private readonly playerBulletGeo: THREE.BufferGeometry;
  private readonly mortarShellGeo: THREE.SphereGeometry;
  private readonly acidGlobGeo: THREE.DodecahedronGeometry;
  private readonly playerBulletMat: THREE.MeshBasicMaterial;
  private readonly playerCritBulletMat: THREE.MeshBasicMaterial;
  private readonly shotgunPelletMat: THREE.MeshBasicMaterial;
  private readonly turretBulletMat: THREE.MeshBasicMaterial;
  private readonly mortarShellMat: THREE.MeshBasicMaterial;
  private readonly acidGlobMat: THREE.MeshBasicMaterial;
  private readonly voidOrbMat: THREE.MeshBasicMaterial;
  private readonly napalmGeo: THREE.CircleGeometry;

  // Tactical Selection & Aiming Visuals
  private buildPreview: BuildPreviewRig | null = null;
  private buildPreviewTowerId: TowerId | null = null;
  private buildPreviewHint: BuildPreviewHintSnapshot | null = null;
  private lastBuildPreviewSig = '';
  private lastBrittleTextTime = -10;
  private lastThermalTextTime = -10;
  private selectedRangeRing: THREE.Mesh | null = null;
  private upgradePreviewRing: THREE.Mesh | null = null;
  private upgradeRangePreviewActive = false;
  private orbitalAimReticle!: THREE.Mesh;
  private titanDomeMesh!: THREE.Mesh;
  private solarisMatrixGroup!: THREE.Group;
  private solarisMatrixRingA!: THREE.Mesh;
  private solarisMatrixRingB!: THREE.Mesh;
  private solarisMatrixCrystal!: THREE.Mesh;
  private solarisMatrixFieldMat!: THREE.ShaderMaterial;

  // Subsystems
  private readonly upgradeSystem: UpgradeSystem;
  private readonly narrative: NarrativeManager;
  private readonly listeners = new Set<SnapshotListener>();

  // Lifecycle & Timing
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private lastFrameMs = 0;
  private simTime = 0;
  private dioramaAngle = 0;
  private nightFactor = 0.15;
  private broadcastAccum = 0;
  private fpsSmoothed = 60;
  private uidCounter = 1;
  private activeQuality: GraphicsQuality = 'high';
  private shadowFrameTick = 0;

  // Camera State
  private zoomHeight = 22.5;
  private readonly cameraTarget = new THREE.Vector3(0, 0, 8.5);
  private readonly titleCamLookAt = new THREE.Vector3(
    TITLE_LOOK_BASE_X,
    TITLE_LOOK_BASE_Y,
    TITLE_LOOK_BASE_Z
  );
  private armoryShowcaseYaw = TITLE_HERO_YAW;
  private cameraShake = 0;

  // Input State
  private readonly keysDown = new Set<string>();
  private readonly mouseNdc = new THREE.Vector2(0, 0);
  private readonly mouseWorld = new THREE.Vector3(0, 0, 10);
  private readonly raycaster = new THREE.Raycaster();
  private mouseLeftDown = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;

  // Core Game Mode & Wave State
  private screen: GameScreen = 'title';
  private difficulty: DifficultyId = 'normal';
  private phase: WavePhase = 'day';
  private waveNumber = 1;
  private currentWaveConfig: WaveConfig = getWaveConfig(1);
  private isEndless = false;
  private prepTimeRemaining = 35;
  private lastPrepTickSec = 6;
  private hurtArcTimer = 0;
  private hurtArcAngleDeg = 0;
  private prepTimeTotal = 35;
  private activeSpawnGroups: ActiveSpawnGroup[] = [];
  private enemiesTotalInWave = 0;
  private waveSpawnElapsed = 0;

  // Economy & Progression
  private scrap = 0;
  private crystal = 0;
  private level = 1;
  private xp = 0;
  private xpToNext = getXpForNextLevel(1);
  private runStats: RunStats = createEmptyRunStats();
  private campaignResultRecorded = false;
  private chronoAlreadyCommitted = 0;

  // Beacon State
  private beaconHp: number = GAME_CONSTANTS.beaconBaseMaxHp;
  private beaconMaxHp: number = GAME_CONSTANTS.beaconBaseMaxHp;
  private beaconLow50Warned = false;
  private beaconLow25Warned = false;
  private arkAegisPulseTimer = 8.0;

  // Survivor "Echo-7" State
  private playerX = 0;
  private playerZ = 8.5;
  private playerVx = 0;
  private playerVz = 0;
  private playerAimAngle = 0;
  private playerHp: number = GAME_CONSTANTS.player.baseMaxHp;
  private playerMaxHp: number = GAME_CONSTANTS.player.baseMaxHp;
  private playerShield: number = GAME_CONSTANTS.player.baseShield;
  private playerMaxShield: number = GAME_CONSTANTS.player.baseShield;
  private playerLastDamagedTime = -10;
  private playerHitFlash = 0;
  private playerRecoil = 0;
  private playerFireCooldown = 0;
  private playerShotCounter = 0;
  private playerInvulnTimer = 0;
  private playerStunTimer = 0;
  private dashTimer = 0;
  private dashGhostAccum = 0;
  private pendingLootReturnName: string | null = null;
  private lootReturnBoostTimer = 0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private dashCooldownRemaining = 0;
  private orbitalCooldownRemaining = 0;
  private orbitalAiming = false;
  private overclockCooldownRemaining = 0;
  private autoAimEnabled = true;
  private phoenixAvailable = false;
  private phoenixConsumedThisRun = false;
  private weaponMode: WeaponModeId = 'carbine';
  private beamRampTimer = 0;
  private beamLastTargetUid: number | null = null;

  // V5 Mechs, Visual Evolutions, Equipment Perks & Armory Showcase
  private evolutionTier: 0 | 1 | 2 | 3 = 0;
  private isArmoryPreviewing = false;
  private armoryPreviewEvoTier: 0 | 1 | 2 | 3 = 0;
  private armoryPreviewYaw = 0;
  private armoryDragActive = false;
  private armoryDragLastX = 0;
  private activeGearDropToast: GearConfig | null = null;
  private gearDropToastTimer = 0;
  private equippedBackUnit: GearId | undefined = undefined;
  private funnelBitsTimer = 0.6;
  private missilePodTimer = 2.0;
  private titanDomeTimer = 0;
  private titanDomeThornsAccum = 0;
  private valkyrieOverdriveTimer = 0;
  private pendingTitanAftershocks: PendingTitanAftershock[] = [];

  // V6.0 Solaris-0 Dyson Matrix, 4 Set Bonuses & Orbital Array
  private solarisMatrixTimer = 0;
  private solarisMatrixX = 0;
  private solarisMatrixZ = 0;
  private solarisMatrixPulseAccum = 0;
  private solarisMatrixMidNovaFired = false;
  private usedSolarisMatrixThisRun = false;
  private dysonAutoFlareTimer = 12.0;
  private orbitalArrayTimer = 1.6;
  private voidNovaDepth = 0;
  private cryoShatterDepth = 0;
  private loggedFrameErrors = new Set<string>();
  private webglContextLost = false;

  // V9.0 Boss Arrival Cinematic Camera Cutscene & Off-Screen Locator
  private bossIntroTimer = 0;
  private bossIntroDuration = 2.6;
  private bossIntroBossUid: number | null = null;
  private bossIntroStartX = 0;
  private bossIntroStartZ = 0;
  private bossIntroTargetX = 0;
  private bossIntroTargetZ = 0;
  private bossIntroMeta: {
    enemyId: EnemyId;
    name: string;
    callsign: string;
    tip: string;
    accentColor: string;
  } | null = null;
  private readonly tempBossProjVec = new THREE.Vector3();

  // V9.1 Interactive 4-Step Beginner Onboarding Progress
  private onboardingMoved = false;
  private onboardingBuiltTower = false;
  private onboardingUsedSkill = false;
  private onboardingStartedWave = false;
  private onboardingRewardGranted = false;

  // Dyson Power Grid, Megastructure, Relays, Drones & Weather (V4)
  private powerProducedMw: number = POWER_CONSTANTS.beaconBasePowerMw;
  private powerConsumedMw = 0;
  private powerEfficiency = 1.0;
  private powerOverdrive = true;
  private weatherState: WeatherState = 'clear';
  private solarRocketTimer = 7.0;
  private solarRocketCursor = 0;
  private titleRocketTimer = 6.0;
  private capturingRelay: { id: string; name: string; progress: number } | null = null;

  // Building, Selection & Draft
  private buildModeTowerId: TowerId | null = null;
  private selectedTowerUid: number | null = null;
  private activeDraft: DraftState | null = null;
  private pendingDraftQueue: Array<{ source: DraftSource; forceJackpot?: boolean }> = [];
  private prevSynergyTiers: Record<string, number> = {};

  // V12.1 Golden Loot Scarab & Field Bounties Toast
  private goldenLootSpawnedThisWave = false;
  private activeBountyToast: BountyCompletionToast | null = null;
  private bountyToastTimer = 0;

  // Banner
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerAccent = '#38bdf8';
  private bannerTimer = 0;

  // Combat Combo, Adrenaline & Micro-Hitstop (V3 / V12.0 Fever Overdrive & Wave Grading)
  private comboCount = 0;
  private comboTimer = 0;
  private feverTimer = 0;
  private feverDuration = 8.0;
  private feverBonusAdded = 0;
  private feverSurgeCount = 0;
  private feverCooldownLock = 0;
  private lastComboMilestone = 0;
  private waveBeaconDamageTaken = 0;
  private activeWaveGrade: WaveGradeBannerSnapshot | null = null;
  private waveGradeTimer = 0;
  private hitStopTimer = 0;
  private hitStopCooldown = 0;
  private dashCameraImpulseX = 0;
  private dashCameraImpulseZ = 0;
  private isDebugKill = false;

  // Permanent Achievement Medals & Toast Queue (V3)
  private achievementToastQueue: AchievementConfig[] = [];
  private activeAchievementToast: AchievementConfig | null = null;
  private achievementToastTimer = 0;
  private earlyLaunchScrapEarnedThisRun = 0;
  private lastOrbitalStrikeKills = 0;

  // V7.0 Orbital Ark Superweapon, Elite Variants & Live Tactical Telemetry
  private superweaponCharge = 0;
  private superweaponLockTimer = 0;
  private readonly superweaponLockDuration = SUPERWEAPON_LOCK_DURATION;
  private superweaponActiveTimer = 0;
  private superweaponTargetX = 0;
  private superweaponTargetZ = 0;
  private superweaponElapsed = 0;
  private superweaponBaseDamage = 0;
  private superweaponPulseStage = 0;
  private isSuperweaponDamage = false;
  private elitesKilledThisRun = 0;
  private playerDmgSamples: Array<{ t: number; dmg: number }> = [];
  private towerDmgSamples: Array<{ t: number; dmg: number }> = [];
  private runDamageBySource: Partial<Record<DamageSourceKey, { damage: number; kills: number }>> = {};
  private waveDamageBySource: Partial<Record<DamageSourceKey, { damage: number; kills: number }>> = {};

  // V8.0 Tactical Mutators, Daily Seeded Protocol & Ancient Star-Vaults
  private activeMutators: MutatorId[] = [];
  private isDailyTrial = false;
  private dailyTrialDateKey: string | null = null;

  // World Entities
  private towers: TowerEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private resourceNodes: ResourceNodeEntity[] = [];
  private pickups: PickupEntity[] = [];
  private worldRelays: WorldRelayEntity[] = [];
  private worldVaults: WorldVaultEntity[] = [];
  private drones: AutonomousDroneEntity[] = [];
  private pendingOrbitalStrikes: PendingOrbitalStrike[] = [];
  private pendingRocketSalvos: PendingRocketSalvo[] = [];
  private napalmZones: NapalmZone[] = [];
  private floatingTexts: FloatingTextEvent[] = [];
  private readonly floatingTextSlotOffsets = new Map<number, number>();

  // Cached Snapshot
  private latestSnapshot!: GameStateSnapshot;

  public static async createAsync(
    container: HTMLElement,
    onProgress?: (pct: number, label: string) => void
  ): Promise<GameEngine> {
    const yieldFrame = (): Promise<void> =>
      new Promise((resolve) => window.requestAnimationFrame(() => resolve()));

    onProgress?.(40, '正在初始化渲染器与大气光照...');
    const engine = new GameEngine(container, true);
    await yieldFrame();

    onProgress?.(54, '正在烘焙金属反射与星空穹顶...');
    engine.initEnvironmentMapAndPostFX();
    await yieldFrame();

    onProgress?.(68, '正在装配前哨信标与出战机甲...');
    engine.initCoreActorsAndEffects();
    await yieldFrame();

    onProgress?.(82, '正在构建废土战场地形与掩体...');
    engine.initWastelandTerrain();
    await yieldFrame();

    onProgress?.(92, '正在连接方舟轨环与能源电网...');
    engine.initMegastructuresAndDiorama();
    await yieldFrame();

    onProgress?.(97, '正在预热画面着色器...');
    engine.finalizeBoot(true);

    onProgress?.(100, '前哨信号已连通！');
    return engine;
  }

  constructor(container: HTMLElement, deferInit = false) {
    this.container = container;
    const profile = metaStore.getProfile();

    // Sync AudioEngine from saved profile
    audioEngine.setMasterVolume(profile.audio.masterVolume);
    audioEngine.setSfxVolume(profile.audio.sfxVolume);
    audioEngine.setMusicVolume(profile.audio.musicVolume);
    audioEngine.setMuted(profile.audio.muted);
    audioEngine.setGameIntensity('title');

    this.upgradeSystem = new UpgradeSystem(
      profile.metaLevels,
      profile.selectedMechId,
      profile.equippedGear,
      1,
      profile.equipmentRanks
    );
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.activeMutators = [...profile.selectedMutators];
    const initStats = this.upgradeSystem.getStats();
    this.playerMaxHp = initStats.playerMaxHp;
    this.playerHp = initStats.playerMaxHp;
    this.playerMaxShield = initStats.playerMaxShield;
    this.playerShield = initStats.playerMaxShield;
    this.beaconMaxHp = initStats.beaconMaxHp;
    this.beaconHp = initStats.beaconMaxHp;
    this.narrative = new NarrativeManager();

    // Initialize Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    // Graceful WebGL context loss/restore guard so driver hiccups never freeze the game blank
    this.renderer.domElement.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      this.webglContextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.webglContextLost = false;
      const rw = this.container.clientWidth || window.innerWidth || 1280;
      const rh = this.container.clientHeight || window.innerHeight || 720;
      this.renderer.setSize(rw, rh);
      this.postFX?.setSize(rw, rh);
    });

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = DAY_SKY.clone();
    this.fog = new THREE.FogExp2(DAY_SKY.getHex(), 0.0038);
    this.scene.fog = this.fog;

    // Camera
    const width = this.container.clientWidth || window.innerWidth || 1280;
    const height = this.container.clientHeight || window.innerHeight || 720;
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 950);
    this.camera.position.set(TITLE_CAM_BASE_X, TITLE_CAM_BASE_Y, TITLE_CAM_BASE_Z + 0.85);
    this.camera.lookAt(TITLE_LOOK_BASE_X, TITLE_LOOK_BASE_Y, TITLE_LOOK_BASE_Z);

    // Lights
    this.hemiLight = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(DAY_SUN_COLOR, 2.35);
    this.sunLight.position.set(36, 56, 28);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 165;
    const shadowBound = 54;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.beaconLight = new THREE.PointLight('#38bdf8', 6.5, 34, 1.4);
    this.beaconLight.position.set(0, 7.2, 0);
    this.scene.add(this.beaconLight);

    this.playerLight = new THREE.PointLight('#7dd3fc', 2.4, 18, 1.5);
    this.playerLight.position.set(0, 2.6, 8.5);
    this.scene.add(this.playerLight);

    // Dedicated Armory Mech-Bay Studio Lights (warm golden key + crisp cool cyan rim)
    // Intensity remains 0 outside Armory to avoid WebGL shader recompiles on mode toggle.
    this.armoryKeyLight = new THREE.PointLight('#ffe4b5', 0, 15, 1.35);
    this.armoryKeyLight.position.set(-2.5, 3.65, 5.2);
    this.scene.add(this.armoryKeyLight);

    this.armoryRimLight = new THREE.PointLight('#38bdf8', 0, 14, 1.35);
    this.armoryRimLight.position.set(2.8, 3.15, 10.7);
    this.scene.add(this.armoryRimLight);

    // Shared Projectile Resources (HDR-boosted for crisp UnrealBloom glow)
    const bulletGeo = new THREE.CapsuleGeometry(0.11, 0.52, 4, 8);
    bulletGeo.rotateX(Math.PI / 2);
    this.playerBulletGeo = bulletGeo;
    this.mortarShellGeo = new THREE.SphereGeometry(0.42, 10, 10);
    this.acidGlobGeo = new THREE.DodecahedronGeometry(0.34, 1);
    this.napalmGeo = new THREE.CircleGeometry(1, 24);
    this.napalmGeo.rotateX(-Math.PI / 2);

    this.playerBulletMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7dd3fc').multiplyScalar(1.85),
      toneMapped: false,
    });
    this.playerCritBulletMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047').multiplyScalar(2.1),
      toneMapped: false,
    });
    this.shotgunPelletMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fb923c').multiplyScalar(2.0),
      toneMapped: false,
    });
    this.turretBulletMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8').multiplyScalar(1.9),
      toneMapped: false,
    });
    this.mortarShellMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fb923c').multiplyScalar(2.0),
      toneMapped: false,
    });
    this.acidGlobMat = new THREE.MeshBasicMaterial({ color: '#a3e635' });
    this.voidOrbMat = new THREE.MeshBasicMaterial({ color: '#ec4899' });

    this.entitiesRoot = new THREE.Group();
    this.entitiesRoot.name = 'EntitiesRoot';
    this.scene.add(this.entitiesRoot);

    this.dioramaGroup = new THREE.Group();
    this.dioramaGroup.name = 'TitleDioramaGroup';
    this.scene.add(this.dioramaGroup);

    this.waveWarningGroup = new THREE.Group();
    this.waveWarningGroup.name = 'WaveWarningGroup';
    this.scene.add(this.waveWarningGroup);

    if (!deferInit) {
      this.initEnvironmentMapAndPostFX();
      this.initCoreActorsAndEffects();
      this.initWastelandTerrain();
      this.initMegastructuresAndDiorama();
      this.finalizeBoot(false);
    }
  }

  private initEnvironmentMapAndPostFX(): void {
    const profile = metaStore.getProfile();
    const width = this.container.clientWidth || window.innerWidth || 1280;
    const height = this.container.clientHeight || window.innerHeight || 720;

    this.envMap = createWastelandEnvironmentMap(this.renderer);
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.95;

    this.postFX = new PostFXPipeline(
      this.renderer,
      this.scene,
      this.camera,
      width,
      height,
      profile.graphicsQuality
    );

    this.applyGraphicsQuality(profile.graphicsQuality);
    this.handleResize();

    this.skyDome = createCosmicSkyDome();
    this.scene.add(this.skyDome.mesh);
  }

  private initCoreActorsAndEffects(): void {
    const profile = metaStore.getProfile();

    this.beaconRig = createArkBeaconMesh();
    this.scene.add(this.beaconRig.group);

    this.survivorRig = createSurvivorMesh();
    this.survivorRig.setLoadout(profile.selectedMechId, profile.equippedGear, profile.equipmentRanks);
    this.survivorRig.setEvolutionTier(0);
    this.survivorRig.group.position.set(this.playerX, 0, this.playerZ);
    this.scene.add(this.survivorRig.group);

    // Titan-X E-Skill 3D Hexagonal Fortress Dome (hidden until activated)
    this.titanDomeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(6.5, 18, 12),
      createHoloShieldMaterial('#38bdf8', 0.34)
    );
    this.titanDomeMesh.visible = false;
    this.titanDomeMesh.renderOrder = 4;
    this.scene.add(this.titanDomeMesh);

    // Solaris-0 E-Skill 3D Stellar Resonator Pylon (golden obelisk + spinning double rings + 14m aura)
    this.solarisMatrixGroup = new THREE.Group();
    this.solarisMatrixGroup.name = 'SolarisMatrixPylon';
    const pylonBaseMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.82,
      roughness: 0.28,
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
    });
    const pylonBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.48, 0.45, 8), pylonBaseMat);
    pylonBase.position.y = 0.225;
    this.solarisMatrixGroup.add(pylonBase);

    const obeliskMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      metalness: 0.55,
      roughness: 0.18,
      emissive: new THREE.Color('#facc15'),
      emissiveIntensity: 1.8,
    });
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 4.3, 6), obeliskMat);
    obelisk.position.y = 2.4;
    this.solarisMatrixGroup.add(obelisk);

    const crystalMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047').multiplyScalar(2.1),
      toneMapped: false,
    });
    this.solarisMatrixCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), crystalMat);
    this.solarisMatrixCrystal.position.y = 5.1;
    this.solarisMatrixGroup.add(this.solarisMatrixCrystal);

    const ringAMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#facc15').multiplyScalar(1.9),
      toneMapped: false,
    });
    this.solarisMatrixRingA = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.08, 10, 36), ringAMat);
    this.solarisMatrixRingA.position.y = 3.2;
    this.solarisMatrixGroup.add(this.solarisMatrixRingA);

    const ringBMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8').multiplyScalar(1.8),
      toneMapped: false,
    });
    this.solarisMatrixRingB = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.065, 10, 40), ringBMat);
    this.solarisMatrixRingB.position.y = 3.2;
    this.solarisMatrixGroup.add(this.solarisMatrixRingB);

    // Procedural GLSL 14m Solaris Dyson Matrix harmonic domain field
    this.solarisMatrixFieldMat = createTacticalAuraMaterial('#facc15', '#38bdf8', 0.85, 1);
    const matrixFieldGeo = new THREE.PlaneGeometry(29.8, 29.8);
    matrixFieldGeo.rotateX(-Math.PI / 2);
    const matrixField = new THREE.Mesh(matrixFieldGeo, this.solarisMatrixFieldMat);
    matrixField.position.y = 0.11;
    matrixField.renderOrder = 3;
    this.solarisMatrixGroup.add(matrixField);

    this.solarisMatrixGroup.visible = false;
    this.scene.add(this.solarisMatrixGroup);

    this.vfx = new VFXSystem(this.scene);

    // Orbital Aim Reticle
    this.orbitalAimReticle = createRangeRingMesh(GAME_CONSTANTS.player.orbitalBaseRadius, '#ef4444');
    this.orbitalAimReticle.visible = false;
    this.scene.add(this.orbitalAimReticle);

    // Atmospheric Dust Motes
    const dustCount = 240;
    const dustPos = new Float32Array(dustCount * 3);
    this.dustBasePositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const x = (Math.random() - 0.5) * 95;
      const y = 0.6 + Math.random() * 14;
      const z = (Math.random() - 0.5) * 95;
      dustPos[i * 3] = x;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = z;
      this.dustBasePositions[i * 3] = x;
      this.dustBasePositions[i * 3 + 1] = y;
      this.dustBasePositions[i * 3 + 2] = z;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      map: getGlowSpriteTexture(),
      color: '#fde68a',
      size: 0.72,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
  }

  private initWastelandTerrain(): void {
    this.environment = createWastelandEnvironment();
    this.scene.add(this.environment.group);
  }

  private initMegastructuresAndDiorama(): void {
    this.orbitalArkRing = createOrbitalArkRing();
    this.scene.add(this.orbitalArkRing.group);

    this.powerGridVisuals = new PowerGridVisuals();
    this.scene.add(this.powerGridVisuals.group);

    this.tacticalTelegraph = new TacticalTelegraphSystem();
    this.scene.add(this.tacticalTelegraph.group);

    this.orbitalRocketSystem = new OrbitalRocketSystem();
    this.scene.add(this.orbitalRocketSystem.group);

    // Build Title Screen Showcase Diorama
    this.buildTitleDiorama();
  }

  private preloadCombatArt(): Promise<CombatArtModule | null> {
    if (this.disposed) return Promise.resolve(null);
    if (this.combatArt) return Promise.resolve(this.combatArt);
    if (!this.combatArtPromise) {
      this.combatArtPromise = import('../art/combatArt')
        .then((mod) => {
          if (this.disposed) return null;
          this.combatArt = mod;
          return mod;
        })
        .catch(() => null);
    }
    return this.combatArtPromise;
  }

  private ensureWeatherSystem(): void {
    if (!this.weatherSystem && this.combatArt) {
      this.weatherSystem = new this.combatArt.WastelandWeatherSystem();
      this.scene.add(this.weatherSystem.group);
    }
  }

  private finalizeBoot(warmRender: boolean): void {
    // Build initial snapshot
    this.latestSnapshot = this.buildSnapshot();

    // Attach Input & Resize Listeners
    this.bindEvents();
    this.installDebugHook();

    // Optional warm first render while splash is still covering so title reveals with 0 shader hitch
    if (warmRender) {
      this.updateFrame(0.016);
      this.postFX.render();
    }

    // Start Animation Loop
    this.lastFrameMs = performance.now();
    this.rafId = window.requestAnimationFrame(this.frameLoop);

    // Background idle preload of non-title chunks (combat 3D art + audio synth)
    window.setTimeout(() => {
      if (!this.disposed) {
        void this.preloadCombatArt();
        void audioEngine.preload();
      }
    }, 45);
  }

  // ==========================================================================
  // Public IGameController Implementation
  // ==========================================================================

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.latestSnapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): GameStateSnapshot {
    return this.latestSnapshot;
  }

  public startRun(difficulty: DifficultyId): void {
    this.startRunInternal(difficulty);
  }

  public startDailyTrial(): void {
    const daily = getDailyTrialConfig();
    this.startRunInternal('normal', daily);
  }

  private startRunInternal(difficulty: DifficultyId, dailyOverride?: DailyTrialConfig): void {
    audioEngine.unlock();
    audioEngine.playUiClick();

    if (!this.combatArt) {
      if (this.startingRunPending) return;
      this.startingRunPending = true;
      void this.preloadCombatArt().then((mod) => {
        this.startingRunPending = false;
        if (mod && !this.disposed && this.screen === 'title') {
          this.startRunInternal(difficulty, dailyOverride);
        }
      });
      return;
    }

    this.ensureWeatherSystem();
    this.clearTitleDiorama();
    this.clearRunEntities();

    this.difficulty = difficulty;
    const diffCfg = DIFFICULTIES[difficulty];
    const profile = metaStore.getProfile();

    if (dailyOverride) {
      this.isDailyTrial = true;
      this.dailyTrialDateKey = dailyOverride.dateKey;
      this.activeMutators = [...dailyOverride.mutators];
    } else {
      this.isDailyTrial = false;
      this.dailyTrialDateKey = null;
      this.activeMutators = [...profile.selectedMutators];
    }

    this.upgradeSystem.reset(
      profile.metaLevels,
      profile.selectedMechId,
      profile.equippedGear,
      1,
      profile.equipmentRanks
    );
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.narrative.reset();

    const stats = this.upgradeSystem.getStats();

    // Reset Run State
    this.screen = 'playing';
    this.phase = 'day';
    this.waveNumber = 1;
    this.isEndless = false;
    this.evolutionTier = 0;
    this.isArmoryPreviewing = false;
    this.armoryPreviewYaw = 0;
    this.armoryDragActive = false;
    this.armoryKeyLight.intensity = 0;
    this.armoryRimLight.intensity = 0;
    this.activeGearDropToast = null;
    this.gearDropToastTimer = 0;
    this.funnelBitsTimer = 0.6;
    this.missilePodTimer = 2.0;
    this.titanDomeTimer = 0;
    this.titanDomeThornsAccum = 0;
    this.titanDomeMesh.visible = false;
    this.valkyrieOverdriveTimer = 0;
    this.solarisMatrixTimer = 0;
    this.solarisMatrixPulseAccum = 0;
    this.solarisMatrixMidNovaFired = false;
    this.solarisMatrixGroup.visible = false;
    this.usedSolarisMatrixThisRun = false;
    this.dysonAutoFlareTimer = 12.0;
    this.orbitalArrayTimer = 1.6;
    this.voidNovaDepth = 0;
    this.cryoShatterDepth = 0;
    this.bossIntroTimer = 0;
    this.bossIntroBossUid = null;
    this.bossIntroMeta = null;
    this.onboardingMoved = false;
    this.onboardingBuiltTower = false;
    this.onboardingUsedSkill = false;
    this.onboardingStartedWave = false;
    this.onboardingRewardGranted = false;
    this.pendingTitanAftershocks = [];
    this.currentWaveConfig = getWaveConfig(1);
    this.prepTimeTotal = this.computePrepDuration(this.currentWaveConfig);
    this.prepTimeRemaining = this.prepTimeTotal;
    this.lastPrepTickSec = 6;
    this.hurtArcTimer = 0;
    this.hurtArcAngleDeg = 0;
    this.activeSpawnGroups = [];
    this.enemiesTotalInWave = this.countWaveGroupEnemies(this.currentWaveConfig);
    this.waveSpawnElapsed = 0;

    // Resources
    this.scrap =
      GAME_CONSTANTS.startingScrap +
      diffCfg.startingScrapBonus +
      Math.round(stats.flags['starting_scrap_bonus'] ?? 0);
    this.crystal =
      GAME_CONSTANTS.startingCrystal +
      diffCfg.startingCrystalBonus +
      Math.round(stats.flags['starting_crystal_bonus'] ?? 0);
    this.level = 1;
    this.xp = 0;
    this.xpToNext = getXpForNextLevel(1);
    this.runStats = createEmptyRunStats();
    this.campaignResultRecorded = false;
    this.chronoAlreadyCommitted = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.feverTimer = 0;
    this.feverDuration = 8.0;
    this.feverBonusAdded = 0;
    this.feverSurgeCount = 0;
    this.feverCooldownLock = 0;
    this.lastComboMilestone = 0;
    this.waveBeaconDamageTaken = 0;
    this.activeWaveGrade = null;
    this.waveGradeTimer = 0;
    this.goldenLootSpawnedThisWave = false;
    this.activeBountyToast = null;
    this.bountyToastTimer = 0;
    this.hitStopTimer = 0;
    this.hitStopCooldown = 0;
    this.dashCameraImpulseX = 0;
    this.dashCameraImpulseZ = 0;
    this.earlyLaunchScrapEarnedThisRun = 0;
    this.lastOrbitalStrikeKills = 0;
    this.superweaponCharge = 0;
    this.superweaponLockTimer = 0;
    this.hurtArcTimer = 0;
    this.lastPrepTickSec = 6;
    this.superweaponActiveTimer = 0;
    this.superweaponTargetX = 0;
    this.superweaponTargetZ = 0;
    this.superweaponElapsed = 0;
    this.superweaponBaseDamage = 0;
    this.superweaponPulseStage = 0;
    this.isSuperweaponDamage = false;
    this.elitesKilledThisRun = 0;
    this.playerDmgSamples = [];
    this.towerDmgSamples = [];
    this.runDamageBySource = {};
    this.waveDamageBySource = {};
    this.lastBrittleTextTime = -10;
    this.lastThermalTextTime = -10;
    this.buildPreviewHint = null;
    this.lastBuildPreviewSig = '';
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.achievementToastQueue = [];
    this.activeAchievementToast = null;
    this.achievementToastTimer = 0;

    // Beacon
    this.beaconMaxHp = this.getEffectiveBeaconMaxHp(stats);
    this.beaconHp = this.beaconMaxHp;
    this.beaconLow50Warned = false;
    this.beaconLow25Warned = false;
    this.arkAegisPulseTimer = 8.0;

    // Survivor
    this.playerX = 0;
    this.playerZ = 9.0;
    this.playerVx = 0;
    this.playerVz = 0;
    this.playerAimAngle = 0;
    this.playerMaxHp = this.getEffectivePlayerMaxHp(stats);
    this.playerHp = this.playerMaxHp;
    this.playerMaxShield = stats.playerMaxShield;
    this.playerShield = this.playerMaxShield;
    this.playerLastDamagedTime = -10;
    this.playerHitFlash = 0;
    this.playerRecoil = 0;
    this.playerFireCooldown = 0;
    this.playerShotCounter = 0;
    this.playerInvulnTimer = 0;
    this.playerStunTimer = 0;
    this.dashTimer = 0;
    this.dashGhostAccum = 0;
    this.pendingLootReturnName = null;
    this.lootReturnBoostTimer = 0;
    this.dashCooldownRemaining = 0;
    this.orbitalCooldownRemaining = 0;
    this.orbitalAiming = false;
    this.overclockCooldownRemaining = 0;
    this.phoenixConsumedThisRun = false;
    this.phoenixAvailable = false;
    this.weaponMode = 'carbine';
    this.beamRampTimer = 0;
    this.beamLastTargetUid = null;
    this.weatherState = 'clear';
    this.solarRocketTimer = 7.0;
    this.solarRocketCursor = 0;
    this.capturingRelay = null;
    this.pendingRocketSalvos = [];
    this.survivorRig.setLoadout(profile.selectedMechId, profile.equippedGear, profile.equipmentRanks);
    this.survivorRig.setEvolutionTier(0);
    this.survivorRig.group.position.set(this.playerX, 0, this.playerZ);
    this.survivorRig.setShieldRatio(this.playerMaxShield > 0 ? 1 : 0);
    this.survivorRig.setHitFlash(0);

    // Selection & Draft
    this.selectBuildTower(null);
    this.setSelectedTower(null);
    this.orbitalAimReticle.visible = false;
    this.activeDraft = null;
    this.pendingDraftQueue = [];
    this.prevSynergyTiers = {};
    for (const s of this.upgradeSystem.getSynergyStatuses()) {
      this.prevSynergyTiers[s.id] = s.activeTier;
    }

    // Snap camera directly behind player
    this.cameraTarget.set(this.playerX, 0, this.playerZ);
    this.camera.position.set(
      this.playerX,
      this.zoomHeight,
      this.playerZ + this.zoomHeight * 0.88
    );
    this.camera.lookAt(this.cameraTarget);

    // Populate Wasteland Biomes (Scrap, Crystal, Relics, 8 Field Logs, Day Guardians)
    this.populateWastelandNodes();
    // Spawn 2 Capturable Ancient World Relays, 2 Ancient Star-Vaults & 2 Permanent Ark Builder Drones
    this.spawnWorldRelays();
    this.spawnWorldVaults();
    this.spawnArkBuilderDrones();
    this.recomputePowerGrid();
    this.rebuildWaveWarningChevrons();

    // Audio & Intro Narrative (Mech-Specific Deployment Voice + A.R.I.A. Tactical Brief)
    audioEngine.setGameIntensity('day');
    const activeMechId = metaStore.getProfile().selectedMechId;
    this.narrative.triggerMechDeployment(activeMechId);
    if (dailyOverride) {
      this.showBanner(
        `今日星穹试炼 · ${dailyOverride.title}`,
        `${dailyOverride.subtitle} · 胜出额外奖励 +${dailyOverride.bonusChronoShards} 时空碎片`,
        '#fde047',
        4.6
      );
    } else {
      this.showBanner(
        `第 1 波 · ${this.currentWaveConfig.title}`,
        this.activeMutators.length > 0
          ? `星穹契约激活 ×${this.activeMutators.length} · 碎片收益 ×${this.getMutatorChronoMult().toFixed(2)}`
          : '白昼整备阶段 · 建造防线并探索废土',
        this.activeMutators.length > 0 ? '#f97316' : '#38bdf8',
        3.8
      );
    }

    if (diffCfg.freeStartingDraft) {
      this.enqueueDraft('starting_bonus');
    }

    this.broadcastSnapshot();
  }

  public continueEndless(): void {
    if (this.screen !== 'victory') return;
    audioEngine.unlock();
    audioEngine.playWaveStart(false);

    this.isEndless = true;
    this.screen = 'playing';
    this.advanceToNextDayWave();
    this.narrative.trigger('endless_milestone', this.waveNumber);
    this.showBanner(
      '无尽余烬协议激活',
      `第 ${this.waveNumber} 波整备开始 · 敌军将持续进化`,
      '#c084fc',
      4.0
    );
    this.broadcastSnapshot();
  }

  public restartRun(): void {
    if (this.isDailyTrial) {
      this.startDailyTrial();
    } else {
      this.startRun(this.difficulty);
    }
  }

  public returnToTitle(): void {
    audioEngine.playUiClick();
    this.clearRunEntities();
    this.selectBuildTower(null);
    this.setSelectedTower(null);
    this.upgradeRangePreviewActive = false;
    this.clearUpgradePreviewRing();
    this.pendingLootReturnName = null;
    this.lootReturnBoostTimer = 0;
    this.dashGhostAccum = 0;
    this.orbitalAiming = false;
    this.orbitalAimReticle.visible = false;
    this.activeDraft = null;
    this.pendingDraftQueue = [];
    this.bannerText = null;
    this.bannerSubtext = null;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.feverTimer = 0;
    this.feverDuration = 8.0;
    this.feverBonusAdded = 0;
    this.feverSurgeCount = 0;
    this.feverCooldownLock = 0;
    this.lastComboMilestone = 0;
    this.waveBeaconDamageTaken = 0;
    this.activeWaveGrade = null;
    this.waveGradeTimer = 0;
    this.goldenLootSpawnedThisWave = false;
    this.activeBountyToast = null;
    this.bountyToastTimer = 0;
    this.hitStopTimer = 0;
    this.hitStopCooldown = 0;
    this.dashCameraImpulseX = 0;
    this.dashCameraImpulseZ = 0;
    this.earlyLaunchScrapEarnedThisRun = 0;
    this.lastOrbitalStrikeKills = 0;
    this.superweaponCharge = 0;
    this.superweaponLockTimer = 0;
    this.hurtArcTimer = 0;
    this.lastPrepTickSec = 6;
    this.superweaponActiveTimer = 0;
    this.superweaponTargetX = 0;
    this.superweaponTargetZ = 0;
    this.superweaponElapsed = 0;
    this.superweaponBaseDamage = 0;
    this.superweaponPulseStage = 0;
    this.isSuperweaponDamage = false;
    this.elitesKilledThisRun = 0;
    this.playerDmgSamples = [];
    this.towerDmgSamples = [];
    this.runDamageBySource = {};
    this.waveDamageBySource = {};
    this.lastBrittleTextTime = -10;
    this.lastThermalTextTime = -10;
    this.buildPreviewHint = null;
    this.lastBuildPreviewSig = '';
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.achievementToastQueue = [];
    this.activeAchievementToast = null;
    this.achievementToastTimer = 0;
    this.narrative.reset();

    const profile = metaStore.getProfile();
    this.screen = 'title';
    this.phase = 'day';
    this.isDailyTrial = false;
    this.dailyTrialDateKey = null;
    this.activeMutators = [...profile.selectedMutators];
    this.weaponMode = 'carbine';
    this.beamRampTimer = 0;
    this.beamLastTargetUid = null;
    this.weatherState = 'clear';
    this.capturingRelay = null;
    this.pendingRocketSalvos = [];
    this.evolutionTier = 0;
    this.isArmoryPreviewing = false;
    this.armoryPreviewYaw = 0;
    this.armoryDragActive = false;
    this.armoryKeyLight.intensity = 0;
    this.armoryRimLight.intensity = 0;
    this.activeGearDropToast = null;
    this.gearDropToastTimer = 0;
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.titanDomeTimer = 0;
    this.titanDomeThornsAccum = 0;
    this.titanDomeMesh.visible = false;
    this.valkyrieOverdriveTimer = 0;
    this.solarisMatrixTimer = 0;
    this.solarisMatrixPulseAccum = 0;
    this.solarisMatrixMidNovaFired = false;
    this.solarisMatrixGroup.visible = false;
    this.usedSolarisMatrixThisRun = false;
    this.dysonAutoFlareTimer = 12.0;
    this.orbitalArrayTimer = 1.6;
    this.voidNovaDepth = 0;
    this.pendingTitanAftershocks = [];
    this.solarisMatrixTimer = 0;
    this.solarisMatrixPulseAccum = 0;
    this.solarisMatrixMidNovaFired = false;
    this.solarisMatrixGroup.visible = false;
    this.usedSolarisMatrixThisRun = false;
    this.dysonAutoFlareTimer = 12.0;
    this.orbitalArrayTimer = 1.6;
    this.voidNovaDepth = 0;
    this.cryoShatterDepth = 0;
    this.bossIntroTimer = 0;
    this.bossIntroBossUid = null;
    this.bossIntroMeta = null;
    this.upgradeSystem.reset(
      profile.metaLevels,
      profile.selectedMechId,
      profile.equippedGear,
      1,
      profile.equipmentRanks
    );
    this.playerX = 0;
    this.playerZ = 8.5;
    this.playerAimAngle = 0;
    this.dioramaAngle = 0;
    this.armoryShowcaseYaw = TITLE_HERO_YAW;
    this.titleCamLookAt.set(TITLE_LOOK_BASE_X, TITLE_LOOK_BASE_Y, TITLE_LOOK_BASE_Z);
    this.camera.position.set(TITLE_CAM_BASE_X, TITLE_CAM_BASE_Y, TITLE_CAM_BASE_Z + 0.85);
    this.camera.lookAt(this.titleCamLookAt);
    this.survivorRig.setLoadout(profile.selectedMechId, profile.equippedGear, profile.equipmentRanks);
    this.survivorRig.setEvolutionTier(0);
    this.survivorRig.group.position.set(this.playerX, 0, this.playerZ);
    this.survivorRig.setShieldRatio(1);
    this.buildTitleDiorama();
    audioEngine.setGameIntensity('title');
    this.broadcastSnapshot();
  }

  public togglePause(): void {
    if (this.screen === 'playing') {
      this.setPaused(true);
    } else if (this.screen === 'paused') {
      this.setPaused(false);
    }
  }

  public setPaused(paused: boolean): void {
    if (paused && this.screen === 'playing') {
      this.screen = 'paused';
      this.keysDown.clear();
      this.mouseLeftDown = false;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      audioEngine.playUiClick();
      this.broadcastSnapshot();
    } else if (!paused && this.screen === 'paused') {
      this.screen = 'playing';
      audioEngine.playUiClick();
      this.broadcastSnapshot();
    }
  }

  public selectBuildTower(towerId: TowerId | null): void {
    if (towerId && this.screen !== 'playing') return;

    // Toggle off if pressing the same tower again
    if (towerId !== null && this.buildModeTowerId === towerId) {
      towerId = null;
    }

    this.buildModeTowerId = towerId;
    if (towerId) {
      this.orbitalAiming = false;
      this.orbitalAimReticle.visible = false;
      this.setSelectedTower(null);
      audioEngine.playUiClick();
    }

    this.rebuildBuildPreviewMesh();
    this.broadcastSnapshot();
  }

  public cancelBuildOrSelection(): void {
    let changed = false;
    if (this.buildModeTowerId !== null) {
      this.buildModeTowerId = null;
      this.rebuildBuildPreviewMesh();
      changed = true;
    }
    if (this.orbitalAiming) {
      this.orbitalAiming = false;
      this.orbitalAimReticle.visible = false;
      changed = true;
    }
    if (this.selectedTowerUid !== null) {
      this.setSelectedTower(null);
      changed = true;
    }
    if (changed) {
      audioEngine.playUiClick();
      this.broadcastSnapshot();
    }
  }

  private applyTowerUpgradeLevel(
    tower: TowerEntity,
    nextLevel: 2 | 3,
    cost: { scrap: number; crystal: number }
  ): void {
    const cfg = TOWERS[tower.towerId];
    const nextStats = cfg.levels[nextLevel - 1];

    this.scrap -= cost.scrap;
    this.crystal -= cost.crystal;
    tower.investedScrap += cost.scrap;
    tower.investedCrystal += cost.crystal;
    tower.level = nextLevel;

    const stats = this.upgradeSystem.getStats();
    const newMaxHp = Math.round(nextStats.maxHp * stats.towerMaxHpMult);
    const hpDiff = Math.max(0, newMaxHp - tower.maxHp);
    tower.maxHp = newMaxHp;
    tower.hp = Math.min(tower.maxHp, tower.hp + hpDiff + Math.round(tower.maxHp * 0.25));
    tower.maxShield = nextStats.shieldHp ?? 0;
    tower.shield = tower.maxShield;

    // Replace visual rig cleanly
    this.entitiesRoot.remove(tower.rig.group);
    disposeObject3D(tower.rig.group);
    const newRig = createTowerMesh(tower.towerId, tower.level);
    newRig.group.position.set(tower.x, 0, tower.z);
    newRig.setHealthRatio(tower.hp / tower.maxHp);
    this.entitiesRoot.add(newRig.group);
    tower.rig = newRig;
    tower.spawnAnimTimer = TOWER_SPAWN_ANIM_DURATION;
    this.syncDroneHubDrones(tower);
  }

  public upgradeSelectedTower(): boolean {
    if (this.screen !== 'playing' || this.selectedTowerUid === null) return false;
    const tower = this.towers.find((t) => t.uid === this.selectedTowerUid);
    if (!tower || tower.level >= 3) return false;

    const cfg = TOWERS[tower.towerId];
    const nextLevel = (tower.level + 1) as 2 | 3;
    const nextStats = cfg.levels[nextLevel - 1];
    const cost = this.upgradeSystem.getDiscountedTowerCost(
      nextStats.scrapCost,
      nextStats.crystalCost
    );

    if (this.scrap < cost.scrap || this.crystal < cost.crystal) {
      audioEngine.playError();
      return false;
    }

    this.applyTowerUpgradeLevel(tower, nextLevel, cost);

    this.updateSelectedRangeRing(tower);
    this.refreshUpgradePreviewRing(tower);
    this.recomputePowerGrid();
    this.dispatchBuilderDrone(tower.x, 1.5, tower.z);
    audioEngine.playUpgrade();
    this.vfx.spawnShockwave(new THREE.Vector3(tower.x, 0.2, tower.z), 3.6, cfg.accentColor, 0.45);
    this.vfx.spawnBurst(new THREE.Vector3(tower.x, 1.4, tower.z), cfg.accentColor, 14, 7, 0.24);
    this.vfx.spawnBurst(TEMP_VEC3.set(tower.x, 1.35, tower.z), '#fde047', 14, 8, 0.24);
    this.spawnFloatingText(tower.x, 2.5, tower.z, `LV.${tower.level} 升级!`, '#fde047', 1.15);
    if (tower.level === 3) {
      this.tryUnlockAchievement('ach_master_engineer');
    }
    this.broadcastSnapshot();
    return true;
  }

  public upgradeAllSameTypeTowers(): number {
    if (this.screen !== 'playing' || this.selectedTowerUid === null) return 0;
    const selected = this.towers.find((t) => t.uid === this.selectedTowerUid);
    if (!selected || selected.level >= 3) return 0;

    const cfg = TOWERS[selected.towerId];
    const targetLevel = selected.level;
    const nextLevel = (targetLevel + 1) as 2 | 3;
    const nextStats = cfg.levels[nextLevel - 1];
    const cost = this.upgradeSystem.getDiscountedTowerCost(
      nextStats.scrapCost,
      nextStats.crystalCost
    );

    const candidates = this.towers
      .filter((t) => t.towerId === selected.towerId && t.level === targetLevel)
      .sort((a, b) => {
        if (a.uid === selected.uid) return -1;
        if (b.uid === selected.uid) return 1;
        const da = Math.hypot(a.x - selected.x, a.z - selected.z);
        const db = Math.hypot(b.x - selected.x, b.z - selected.z);
        return da - db;
      });

    let upgradedCount = 0;
    for (const tower of candidates) {
      if (this.scrap < cost.scrap || this.crystal < cost.crystal) {
        break;
      }
      this.applyTowerUpgradeLevel(tower, nextLevel, cost);
      if (upgradedCount < 4) {
        this.dispatchBuilderDrone(tower.x, 1.5, tower.z);
      }
      this.vfx.spawnShockwave(new THREE.Vector3(tower.x, 0.2, tower.z), 3.6, '#fde047', 0.45);
      this.vfx.spawnBurst(new THREE.Vector3(tower.x, 1.4, tower.z), cfg.accentColor, 12, 7, 0.24);
      this.vfx.spawnBurst(new THREE.Vector3(tower.x, 1.35, tower.z), '#fde047', 12, 8, 0.24);
      if (tower.level === 3) {
        this.tryUnlockAchievement('ach_master_engineer');
      }
      upgradedCount++;
    }

    if (upgradedCount === 0) {
      audioEngine.playError();
      return 0;
    }

    this.recomputePowerGrid();
    this.updateSelectedRangeRing(selected);
    this.refreshUpgradePreviewRing(selected);
    audioEngine.playUpgrade();
    this.spawnFloatingText(
      selected.x,
      2.65,
      selected.z,
      `批量升级 ×${upgradedCount} Lv.${nextLevel}!`,
      '#fde047',
      1.22
    );
    this.broadcastSnapshot();
    return upgradedCount;
  }

  public setUpgradeRangePreview(active: boolean): void {
    this.upgradeRangePreviewActive = active;
    if (!active || this.screen !== 'playing' || this.selectedTowerUid === null) {
      this.clearUpgradePreviewRing();
      return;
    }
    const tower = this.towers.find((t) => t.uid === this.selectedTowerUid) ?? null;
    this.refreshUpgradePreviewRing(tower);
  }

  public repairSelectedTower(): boolean {
    if (this.screen !== 'playing' || this.selectedTowerUid === null) return false;
    const tower = this.towers.find((t) => t.uid === this.selectedTowerUid);
    if (!tower || tower.hp >= tower.maxHp) return false;

    const repairCost = this.computeTowerRepairCost(tower);
    if (this.scrap < repairCost) {
      audioEngine.playError();
      return false;
    }

    this.scrap -= repairCost;
    tower.hp = tower.maxHp;
    tower.rig.setHealthRatio(1);
    this.dispatchBuilderDrone(tower.x, 1.3, tower.z);
    audioEngine.playBuild();
    this.vfx.spawnBurst(new THREE.Vector3(tower.x, 1.2, tower.z), '#4ade80', 10, 5, 0.2);
    this.spawnFloatingText(tower.x, 2.2, tower.z, '已修复', '#4ade80', 1.0);
    this.broadcastSnapshot();
    return true;
  }

  public repairAllTowers(): boolean {
    if (this.screen !== 'playing') return false;
    const damaged = this.towers
      .filter((t) => t.hp < t.maxHp)
      .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp));
    if (damaged.length === 0) return false;

    let totalCost = 0;
    for (const t of damaged) {
      totalCost += this.computeTowerRepairCost(t);
    }

    let repairedCount = 0;
    if (this.scrap >= totalCost) {
      this.scrap -= totalCost;
      for (const tower of damaged) {
        tower.hp = tower.maxHp;
        tower.rig.setHealthRatio(1);
        this.vfx.spawnBurst(new THREE.Vector3(tower.x, 1.2, tower.z), '#4ade80', 10, 5, 0.2);
        repairedCount++;
      }
    } else {
      for (const tower of damaged) {
        const cost = this.computeTowerRepairCost(tower);
        if (this.scrap >= cost) {
          this.scrap -= cost;
          tower.hp = tower.maxHp;
          tower.rig.setHealthRatio(1);
          this.vfx.spawnBurst(new THREE.Vector3(tower.x, 1.2, tower.z), '#4ade80', 10, 5, 0.2);
          repairedCount++;
        }
      }
    }

    if (repairedCount === 0) {
      audioEngine.playError();
      return false;
    }

    audioEngine.playUpgrade();
    if (damaged.length > 0) {
      this.dispatchBuilderDrone(damaged[0].x, 1.3, damaged[0].z);
    }
    this.spawnFloatingText(
      this.playerX,
      2.5,
      this.playerZ,
      `+REPAIRED (${repairedCount}座)`,
      '#4ade80',
      1.15
    );
    this.broadcastSnapshot();
    return true;
  }

  public sellSelectedTower(): boolean {
    if (this.screen !== 'playing' || this.selectedTowerUid === null) return false;
    const idx = this.towers.findIndex((t) => t.uid === this.selectedTowerUid);
    if (idx < 0) return false;

    const tower = this.towers[idx];
    const ratio = this.phase === 'day' ? TOWER_SELL_REFUND_PREP : TOWER_SELL_REFUND_COMBAT;
    const scrapRefund = Math.round(tower.investedScrap * ratio);
    const crystalRefund = Math.round(tower.investedCrystal * ratio);

    this.scrap += scrapRefund;
    this.crystal += crystalRefund;
    this.entitiesRoot.remove(tower.rig.group);
    disposeObject3D(tower.rig.group);
    this.removeTowerDrones(tower.uid);
    this.towers.splice(idx, 1);
    this.setSelectedTower(null);
    this.recomputePowerGrid();

    audioEngine.playSell();
    this.vfx.spawnBurst(new THREE.Vector3(tower.x, 1.0, tower.z), '#fb923c', 12, 6, 0.22);
    this.spawnFloatingText(
      tower.x,
      2.0,
      tower.z,
      `+${scrapRefund}废料${crystalRefund > 0 ? ` +${crystalRefund}晶核` : ''}`,
      '#fb923c',
      1.0
    );
    this.broadcastSnapshot();
    return true;
  }

  public setSelectedTowerPriority(priority: TowerTargetPriority): void {
    if (this.screen !== 'playing' || this.selectedTowerUid === null) return;
    const tower = this.towers.find((t) => t.uid === this.selectedTowerUid);
    if (!tower || tower.targetPriority === priority) return;
    tower.targetPriority = priority;
    audioEngine.playUiClick();
    this.broadcastSnapshot();
  }

  public repairBeacon(): boolean {
    if (this.screen !== 'playing') return false;
    if (this.beaconHp >= this.beaconMaxHp) return false;

    const cost = GAME_CONSTANTS.beaconManualRepairScrapCost;
    if (this.scrap < cost) {
      audioEngine.playError();
      return false;
    }

    this.scrap -= cost;
    const heal = GAME_CONSTANTS.beaconManualRepairHp;
    this.beaconHp = Math.min(this.beaconMaxHp, this.beaconHp + heal);
    this.beaconRig.triggerPulse();
    this.dispatchBuilderDrone(0, 3.5, 0);
    audioEngine.playUpgrade();
    this.vfx.spawnShockwave(new THREE.Vector3(0, 0.3, 0), 6.5, '#38bdf8', 0.55);
    this.spawnFloatingText(0, 5.2, 0, `+${heal} 信标耐久`, '#38bdf8', 1.2);
    this.broadcastSnapshot();
    return true;
  }

  public launchWaveEarly(): void {
    if (this.screen !== 'playing' || this.phase !== 'day') return;

    this.runStats.earlyLaunchCount = (this.runStats.earlyLaunchCount ?? 0) + 1;
    const bonus = this.computeEarlyLaunchBonus();
    const crystalBonus = this.computeEarlyLaunchCrystalBonus();
    if (bonus > 0 || crystalBonus > 0) {
      if (bonus > 0) {
        this.scrap += bonus;
        this.runStats.scrapHarvested += bonus;
        this.earlyLaunchScrapEarnedThisRun += bonus;
      }
      if (crystalBonus > 0) {
        this.crystal += crystalBonus;
        this.runStats.crystalHarvested += crystalBonus;
      }
      this.spawnFloatingText(
        this.playerX,
        2.5,
        this.playerZ,
        crystalBonus > 0
          ? `提前迎战 +${bonus}废料 +${crystalBonus}晶核!`
          : `提前迎战 +${bonus} 废料!`,
        '#fde047',
        1.2
      );
      audioEngine.playPickup(crystalBonus > 0 ? 'crystal' : 'scrap');
      if (this.earlyLaunchScrapEarnedThisRun >= 120) {
        this.tryUnlockAchievement('ach_vanguard_rush');
      }
    }
    this.startNightWave();
  }

  public toggleAutoAim(): void {
    this.autoAimEnabled = !this.autoAimEnabled;
    audioEngine.playUiClick();
    if (this.screen === 'playing') {
      this.spawnFloatingText(
        this.playerX,
        2.4,
        this.playerZ,
        this.autoAimEnabled ? '自动瞄准: 开启' : '自动瞄准: 手动',
        '#7dd3fc',
        1.0
      );
    }
    this.broadcastSnapshot();
  }

  public setWeaponMode(mode: WeaponModeId): void {
    if (this.weaponMode === mode) return;
    this.weaponMode = mode;
    this.beamRampTimer = 0;
    this.beamLastTargetUid = null;
    audioEngine.playWeaponSwitch();
    if (this.screen === 'playing') {
      const wCfg = WEAPON_MODES[mode];
      this.spawnFloatingText(
        this.playerX,
        2.5,
        this.playerZ,
        `武器切换 · ${wCfg.name}`,
        wCfg.accentColor,
        1.15
      );
    }
    this.broadcastSnapshot();
  }

  public cycleWeaponMode(): void {
    const idx = WEAPON_MODE_LIST.findIndex((w) => w.id === this.weaponMode);
    const next = WEAPON_MODE_LIST[(idx + 1) % WEAPON_MODE_LIST.length];
    if (next) {
      this.setWeaponMode(next.id);
    }
  }

  public triggerDashAction(): void {
    this.triggerDash();
  }

  public adjustCameraZoom(delta: number): void {
    this.zoomHeight = clamp(this.zoomHeight + delta, 15, 36);
  }

  public triggerOrbitalStrikeMode(): void {
    if (this.screen !== 'playing') return;
    if (this.orbitalCooldownRemaining > 0) {
      audioEngine.playError();
      return;
    }

    const mechId = this.upgradeSystem.getMechId();
    if (mechId === 'titan_x') {
      this.selectBuildTower(null);
      this.setSelectedTower(null);
      this.executeTitanSeismicHammer();
      return;
    }
    if (mechId === 'valkyrie_9') {
      this.selectBuildTower(null);
      this.setSelectedTower(null);
      this.executeValkyriePhotonBarrage();
      return;
    }
    if (mechId === 'solaris_0') {
      this.selectBuildTower(null);
      this.setSelectedTower(null);
      this.executeSolarisSolarLance();
      return;
    }

    // Echo-7: 天基轨道打击 (Orbital Strike targeting or double-press auto-lock)
    if (this.orbitalAiming) {
      // Pressing Q a second time immediately drops Orbital Strike on densest enemy cluster or cursor
      const target = this.findBestOrbitalTarget();
      this.launchOrbitalStrikeAt(target.x, target.z);
      return;
    }

    this.selectBuildTower(null);
    this.setSelectedTower(null);
    this.orbitalAiming = true;
    const stats = this.upgradeSystem.getStats();
    this.orbitalAimReticle.scale.set(stats.orbitalRadius, 1, stats.orbitalRadius);
    this.orbitalAimReticle.visible = true;
    audioEngine.playUiClick();
    this.broadcastSnapshot();
  }

  public triggerOverclockPulse(): void {
    if (this.screen !== 'playing') return;
    if (this.overclockCooldownRemaining > 0) {
      audioEngine.playError();
      return;
    }

    const mechId = this.upgradeSystem.getMechId();
    if (mechId === 'titan_x') {
      this.executeTitanFortressDome();
      return;
    }
    if (mechId === 'valkyrie_9') {
      this.executeValkyrieQuantumOverdrive();
      return;
    }
    if (mechId === 'solaris_0') {
      this.executeSolarisDysonMatrix();
      return;
    }

    // Echo-7: 脉冲超频 (Overclock Pulse + Lv.4 echo7_e_shield_burst)
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;
    this.overclockCooldownRemaining = stats.overclockCooldown;

    const hasShieldBurst = (stats.flags['echo7_e_shield_burst'] ?? 0) > 0;
    const radius = pCfg.overclockRadius + (hasShieldBurst ? 3.5 : 0);
    const power = stats.overclockPower;
    const duration = pCfg.overclockDurationSec;
    const healRatio = pCfg.overclockHealRatio * power;

    // Heal Echo-7
    const playerHeal = Math.round(this.playerMaxHp * healRatio);
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + playerHeal);
    const shieldRestoreRatio = hasShieldBurst ? 0.5 : 0.4;
    this.playerShield = Math.min(
      this.playerMaxShield,
      this.playerShield + Math.round(this.playerMaxShield * shieldRestoreRatio)
    );

    // Lv.4 Echo-7 Evolution: Shield Burst knocks back & damages enemies within 9m
    if (hasShieldBurst) {
      const burstRadius = 9.0;
      const burstDmg = Math.round(stats.playerDamage * 3.2);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        if (!enemy || enemy.hp <= 0) continue;
        const d = dist2D(this.playerX, this.playerZ, enemy.x, enemy.z);
        if (d <= burstRadius) {
          const push = ENEMIES[enemy.enemyId].isBoss ? 0.9 : 4.2;
          const inv = 1 / Math.max(0.01, d);
          const dirX = d > 0.01 ? (enemy.x - this.playerX) * inv : 1;
          const dirZ = d > 0.01 ? (enemy.z - this.playerZ) * inv : 0;
          enemy.x = clamp(enemy.x + dirX * push, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
          enemy.z = clamp(enemy.z + dirZ * push, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
          this.damageEnemy(enemy, burstDmg, 'player', false, undefined, '#22d3ee');
        }
      }
      this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.35, this.playerZ), burstRadius, '#22d3ee', 0.55);
      this.addCameraShake(0.45);
    }

    // Heal & Overclock nearby towers
    let buffedCount = 0;
    for (const tower of this.towers) {
      if (dist2D(this.playerX, this.playerZ, tower.x, tower.z) <= radius) {
        const heal = Math.round(tower.maxHp * healRatio);
        tower.hp = Math.min(tower.maxHp, tower.hp + heal);
        tower.overclockTimer = Math.max(tower.overclockTimer, duration);
        tower.rig.setHealthRatio(tower.hp / tower.maxHp);
        buffedCount++;
      }
    }

    // Heal Beacon if nearby
    if (dist2D(this.playerX, this.playerZ, 0, 0) <= radius + 4.5 && this.beaconHp < this.beaconMaxHp) {
      const beaconHeal = Math.min(
        Math.round(pCfg.overclockBeaconHealCap * power),
        Math.round(this.beaconMaxHp * healRatio)
      );
      this.beaconHp = Math.min(this.beaconMaxHp, this.beaconHp + beaconHeal);
      this.beaconRig.triggerPulse();
      this.spawnFloatingText(0, 5.4, 0, `+${beaconHeal} 信标抢修`, '#4ade80', 1.2);
    }

    audioEngine.playOverclock();
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.2, this.playerZ), radius, '#38bdf8', 0.65);
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.25, this.playerZ), radius * 0.72, '#fde047', 0.45);
    this.vfx.spawnBurst(new THREE.Vector3(this.playerX, 1.2, this.playerZ), '#38bdf8', 18, 10, 0.26);
    this.spawnFloatingText(
      this.playerX,
      2.6,
      this.playerZ,
      hasShieldBurst
        ? `脉冲超频·护盾震荡! (${buffedCount}座炮塔)`
        : buffedCount > 0
          ? `脉冲超频! (${buffedCount}座炮塔)`
          : '脉冲超频!',
      '#fde047',
      1.2
    );
    this.broadcastSnapshot();
  }

  public triggerSuperweapon(): boolean {
    if (
      this.screen !== 'playing' ||
      this.superweaponCharge < SUPERWEAPON_CONSTANTS.maxCharge ||
      this.superweaponLockTimer > 0 ||
      this.superweaponActiveTimer > 0
    ) {
      return false;
    }

    this.superweaponCharge = 0;
    this.superweaponLockTimer = this.superweaponLockDuration;
    this.superweaponActiveTimer = 0;
    this.superweaponElapsed = 0;
    this.superweaponPulseStage = 0;

    const target = this.findBestSuperweaponTarget();
    const tx = clamp(target.x, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
    const tz = clamp(target.z, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
    this.superweaponTargetX = tx;
    this.superweaponTargetZ = tz;
    this.superweaponBaseDamage = Math.round(
      SUPERWEAPON_CONSTANTS.baseDamage * (1 + this.waveNumber * 0.14)
    );

    this.vfx.spawnSuperlaserLockon(
      new THREE.Vector3(tx, 0, tz),
      SUPERWEAPON_CONSTANTS.beamRadius,
      this.superweaponLockDuration
    );
    audioEngine.playSuperlaserLockon();
    this.addCameraShake(0.24);
    this.showBanner(
      '天基恒星裂解炮 · 轨道锁定',
      '0.5秒后降下毁灭级恒星光束',
      '#fde047',
      2.6
    );
    this.tryUnlockAchievement('ach_ark_superlaser');
    this.broadcastSnapshot();
    return true;
  }

  public skipBossIntro(): void {
    if (this.bossIntroTimer <= 0) return;
    this.bossIntroTimer = 0;
    this.bossIntroBossUid = null;
    this.bossIntroMeta = null;
    this.broadcastSnapshot();
  }

  public setTouchMoveVector(dx: number, dz: number): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dz)) {
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      return;
    }
    const len = Math.hypot(dx, dz);
    if (len > 1) {
      this.touchMoveX = dx / len;
      this.touchMoveZ = dz / len;
    } else if (len < 0.01) {
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
    } else {
      this.touchMoveX = dx;
      this.touchMoveZ = dz;
    }
  }

  private findBestSuperweaponTarget(): { x: number; z: number } {
    // 1. Highest-HP Boss if any alive
    let bestBoss: EnemyEntity | null = null;
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (ENEMIES[enemy.enemyId].isBoss) {
        if (!bestBoss || enemy.hp > bestBoss.hp) {
          bestBoss = enemy;
        }
      }
    }
    if (bestBoss) {
      return { x: bestBoss.x, z: bestBoss.z };
    }

    // 2. Densest / strongest enemy cluster
    if (this.enemies.length > 0) {
      const rSq = SUPERWEAPON_CONSTANTS.beamRadius * SUPERWEAPON_CONSTANTS.beamRadius;
      let bestEnemy: EnemyEntity | null = null;
      let bestScore = -1;
      for (const candidate of this.enemies) {
        if (candidate.hp <= 0) continue;
        let score = 0;
        for (const other of this.enemies) {
          if (other.hp <= 0) continue;
          if (distSq2D(candidate.x, candidate.z, other.x, other.z) <= rSq) {
            score += 1 + (other.eliteAffix ? 2.5 : 0) + other.hp / 300;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestEnemy = candidate;
        }
      }
      if (bestEnemy) {
        return { x: bestEnemy.x, z: bestEnemy.z };
      }
    }

    // 3. Fallback: 10m ahead of player along aim angle
    return {
      x: clamp(this.playerX + Math.sin(this.playerAimAngle) * 10, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT),
      z: clamp(this.playerZ + Math.cos(this.playerAimAngle) * 10, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT),
    };
  }

  private executeSuperweaponImpact(damage: number, isInitial: boolean): void {
    const tx = this.superweaponTargetX;
    const tz = this.superweaponTargetZ;
    const radius = SUPERWEAPON_CONSTANTS.beamRadius;
    const burnDps = Math.round(65 + this.waveNumber * 8);

    if (!isInitial) {
      this.vfx.spawnShockwave(new THREE.Vector3(tx, 0.28, tz), radius * 1.12, '#fde047', 0.62);
      this.vfx.spawnBurst(new THREE.Vector3(tx, 1.3, tz), '#facc15', 18, 12, 0.28);
      this.addCameraShake(0.6);
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!enemy || enemy.hp <= 0) continue;
      const hitRadius = radius + ENEMIES[enemy.enemyId].collisionRadius;
      if (dist2D(tx, tz, enemy.x, enemy.z) <= hitRadius) {
        if (enemy.shield > 0) {
          enemy.shield = 0;
        }
        this.applyBurnToEnemy(enemy, burnDps, 5.0);
        this.isSuperweaponDamage = true;
        try {
          this.damageEnemy(enemy, damage, 'player', true, undefined, '#fde047', false, 0.5);
        } finally {
          this.isSuperweaponDamage = false;
        }
      }
    }
  }

  private updateSuperweapon(dt: number): void {
    const chargeMult = this.hasMutator('mut_dyson_overload') ? 1.4 : 1.0;
    const chargeRate =
      (SUPERWEAPON_CONSTANTS.passiveChargePerSec +
        (this.powerOverdrive ? SUPERWEAPON_CONSTANTS.overdriveBonusChargePerSec : 0)) *
      chargeMult;
    if (
      this.superweaponCharge < SUPERWEAPON_CONSTANTS.maxCharge &&
      this.superweaponLockTimer <= 0 &&
      this.superweaponActiveTimer <= 0
    ) {
      this.superweaponCharge = Math.min(
        SUPERWEAPON_CONSTANTS.maxCharge,
        this.superweaponCharge + chargeRate * dt
      );
    }

    if (this.superweaponLockTimer > 0) {
      this.superweaponLockTimer = Math.max(0, this.superweaponLockTimer - dt);
      if (this.superweaponLockTimer <= 0) {
        this.superweaponActiveTimer = SUPERWEAPON_CONSTANTS.durationSec;
        this.superweaponElapsed = 0;
        this.superweaponPulseStage = 0;

        this.vfx.spawnSuperlaserStrike(
          new THREE.Vector3(this.superweaponTargetX, 0, this.superweaponTargetZ),
          SUPERWEAPON_CONSTANTS.beamRadius,
          SUPERWEAPON_CONSTANTS.durationSec
        );
        audioEngine.playSuperlaserFire();
        this.addCameraShake(1.35);
        this.triggerHitStop(0.05);
        this.showBanner(
          '天基恒星裂解炮 · 轨道裁决',
          '毁灭级恒星光束贯通地表',
          '#fde047',
          3.2
        );
        this.tryUnlockAchievement('ach_ark_superlaser');

        this.executeSuperweaponImpact(this.superweaponBaseDamage, true);
        this.broadcastSnapshot();
      }
      return;
    }

    if (this.superweaponActiveTimer > 0) {
      this.superweaponActiveTimer = Math.max(0, this.superweaponActiveTimer - dt);
      this.superweaponElapsed += dt;

      if (this.superweaponPulseStage === 0 && this.superweaponElapsed >= 0.85) {
        this.superweaponPulseStage = 1;
        this.executeSuperweaponImpact(Math.round(this.superweaponBaseDamage * 0.35), false);
      }
      if (this.superweaponPulseStage === 1 && this.superweaponElapsed >= 1.7) {
        this.superweaponPulseStage = 2;
        this.executeSuperweaponImpact(Math.round(this.superweaponBaseDamage * 0.35), false);
      }
    }
  }

  private computeTelemetrySnapshot(stats: ComputedStats): TelemetrySnapshot {
    const windowSec = 5.0;
    const cutoff = this.simTime - windowSec;

    let pHead = 0;
    while (pHead < this.playerDmgSamples.length && this.playerDmgSamples[pHead].t < cutoff) {
      pHead++;
    }
    if (pHead > 0) {
      this.playerDmgSamples.splice(0, pHead);
    }

    let tHead = 0;
    while (tHead < this.towerDmgSamples.length && this.towerDmgSamples[tHead].t < cutoff) {
      tHead++;
    }
    if (tHead > 0) {
      this.towerDmgSamples.splice(0, tHead);
    }

    let playerSum = 0;
    for (let i = 0; i < this.playerDmgSamples.length; i++) {
      playerSum += this.playerDmgSamples[i].dmg;
    }
    let towerSum = 0;
    for (let i = 0; i < this.towerDmgSamples.length; i++) {
      towerSum += this.towerDmgSamples[i].dmg;
    }

    const playerDps = Math.round(playerSum / windowSec);
    const towerDps = Math.round(towerSum / windowSec);
    const totalDps = playerDps + towerDps;

    const topTowers: TopTowerRecord[] = this.towers
      .filter(
        (t) =>
          t.towerId !== 'solar_collector' &&
          !(t.towerId === 'alloy_wall' && t.totalDamage === 0)
      )
      .sort((a, b) => b.totalDamage - a.totalDamage || b.kills - a.kills)
      .slice(0, 5)
      .map((t) => ({
        uid: t.uid,
        towerId: t.towerId,
        level: t.level,
        kills: t.kills,
        totalDamage: t.totalDamage,
      }));

    const liveFireRate =
      stats.playerFireRate *
      this.getComboFireRateMultiplier() *
      (this.valkyrieOverdriveTimer > 0 ? 1.35 : 1.0) *
      (this.feverTimer > 0 ? 1.25 : 1.0);
    const liveMoveSpeed =
      stats.playerMoveSpeed *
      (this.valkyrieOverdriveTimer > 0 ? 1.3 : 1.0) *
      (this.lootReturnBoostTimer > 0 ? 1.18 : 1.0);
    const liveCritChance =
      this.feverTimer > 0
        ? Math.min(0.98, stats.playerCritChance + 0.25)
        : clamp(stats.playerCritChance, 0, 1);

    return {
      playerDps,
      towerDps,
      totalDps,
      topTowers,
      playerAttack: Math.round(
        stats.playerDamage * (this.hasMutator('mut_glass_cannon') ? 1.45 : 1.0)
      ),
      playerFireRate: Number(liveFireRate.toFixed(2)),
      playerCritChance: Number(liveCritChance.toFixed(3)),
      playerMoveSpeed: Number(liveMoveSpeed.toFixed(1)),
      elitesKilled: this.elitesKilledThisRun,
    };
  }

  public pickDraftCard(index: number): boolean {
    if (this.screen !== 'draft' || !this.activeDraft) return false;
    const pickedIndices = this.activeDraft.pickedIndices ?? [];
    if (
      index < 0 ||
      index >= this.activeDraft.choices.length ||
      pickedIndices.includes(index)
    ) {
      return false;
    }
    const card = this.activeDraft.choices[index];
    if (!card) return false;

    const prevStats = this.upgradeSystem.getStats();
    const added = this.upgradeSystem.addUpgrade(card.id);
    if (!added) return false;

    const nextStats = this.upgradeSystem.getStats();
    audioEngine.playCardPick();

    // Scale HP/Shield/Beacon/Tower Max HP cleanly without losing HP ratio
    const nextPlayerMaxHp = this.getEffectivePlayerMaxHp(nextStats);
    if (nextPlayerMaxHp > this.playerMaxHp) {
      const delta = nextPlayerMaxHp - this.playerMaxHp;
      this.playerMaxHp = nextPlayerMaxHp;
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + delta);
    }
    if (nextStats.playerMaxShield > this.playerMaxShield) {
      const delta = nextStats.playerMaxShield - this.playerMaxShield;
      this.playerMaxShield = nextStats.playerMaxShield;
      this.playerShield = Math.min(this.playerMaxShield, this.playerShield + delta);
    }
    const nextBeaconMaxHp = this.getEffectiveBeaconMaxHp(nextStats);
    if (nextBeaconMaxHp > this.beaconMaxHp) {
      const delta = nextBeaconMaxHp - this.beaconMaxHp;
      this.beaconMaxHp = nextBeaconMaxHp;
      this.beaconHp = Math.min(this.beaconMaxHp, this.beaconHp + delta);
    }
    if (nextStats.towerMaxHpMult !== prevStats.towerMaxHpMult) {
      const ratio = nextStats.towerMaxHpMult / Math.max(0.1, prevStats.towerMaxHpMult);
      for (const tower of this.towers) {
        const nextMax = Math.round(
          TOWERS[tower.towerId].levels[tower.level - 1].maxHp * nextStats.towerMaxHpMult
        );
        const delta = Math.max(0, nextMax - tower.maxHp);
        tower.maxHp = nextMax;
        tower.hp = Math.min(tower.maxHp, Math.round(tower.hp * ratio + delta * 0.25));
        tower.rig.setHealthRatio(tower.hp / tower.maxHp);
      }
    }

    // Handle one-time special flags
    if (card.id === 'quantum_printer') {
      this.scrap += 120;
      this.crystal += 25;
      this.runStats.scrapHarvested += 120;
      this.runStats.crystalHarvested += 25;
      this.spawnFloatingText(this.playerX, 2.7, this.playerZ, '+120废料 +25晶核!', '#fde047', 1.25);
    }
    if (card.id === 'phoenix_protocol' && !this.phoenixConsumedThisRun) {
      this.phoenixAvailable = true;
    }

    // Check newly unlocked Synergy Evolutions
    const synergies = this.upgradeSystem.getSynergyStatuses();
    for (const syn of synergies) {
      const oldTier = this.prevSynergyTiers[syn.id] ?? 0;
      if (syn.activeTier > oldTier) {
        this.prevSynergyTiers[syn.id] = syn.activeTier;
        const synCfg = SYNERGY_BONUSES[syn.id];
        const tierLabel = syn.activeTier === 4 ? synCfg.tiers[1].tierName : synCfg.tiers[0].tierName;
        this.showBanner(
          `羁绊激活 · ${synCfg.name}`,
          tierLabel,
          synCfg.accentColor,
          3.8
        );
        this.spawnFloatingText(this.playerX, 3.1, this.playerZ, `SYNERGY! ${synCfg.name}`, synCfg.accentColor, 1.35);
        this.vfx.spawnLevelUpPillar(new THREE.Vector3(this.playerX, 0, this.playerZ));
        audioEngine.playUpgrade();
      }
      if (syn.activeTier >= 2) {
        this.tryUnlockAchievement('ach_synergy_awakened');
      }
      if (syn.activeTier >= 4) {
        this.tryUnlockAchievement('ach_legendary_evolution');
      }
    }

    // V12.1 Multi-Pick Jackpot Draft: keep draft open if additional picks remain
    const nextPickedIndices = [...pickedIndices, index];
    const nextPicksRemaining = Math.max(0, (this.activeDraft.picksRemaining ?? 1) - 1);
    if (
      nextPicksRemaining > 0 &&
      nextPickedIndices.length < this.activeDraft.choices.length
    ) {
      this.activeDraft = {
        ...this.activeDraft,
        pickedIndices: nextPickedIndices,
        picksRemaining: nextPicksRemaining,
        subtitle: '已拿下 1 项！请继续挑选第 2 项强化！',
      };
      this.broadcastSnapshot();
      return true;
    }

    // Pop next queued draft or return to playing
    const nextQueued = this.pendingDraftQueue.shift();
    if (nextQueued) {
      const allowJackpotRoll =
        nextQueued.source === 'level_up' || nextQueued.source === 'relic';
      const nextDraft = this.upgradeSystem.rollDraftChoices(
        nextQueued.source,
        undefined,
        { forceJackpot: nextQueued.forceJackpot, allowJackpotRoll }
      );
      if (nextDraft.choices.length > 0) {
        this.activeDraft = nextDraft;
        this.screen = 'draft';
        if (nextDraft.isJackpot) {
          audioEngine.playJackpotFanfare();
        }
      } else {
        this.activeDraft = null;
        this.screen = 'playing';
      }
    } else {
      this.activeDraft = null;
      this.screen = 'playing';
    }

    this.broadcastSnapshot();
    return true;
  }

  public rerollDraft(): boolean {
    if (this.screen !== 'draft' || !this.activeDraft) return false;
    if ((this.activeDraft.pickedIndices?.length ?? 0) > 0) {
      audioEngine.playError();
      return false;
    }
    const rerolled = this.upgradeSystem.rerollDraft(this.activeDraft);
    if (!rerolled) {
      audioEngine.playError();
      return false;
    }
    this.activeDraft = rerolled;
    audioEngine.playUiClick();
    this.broadcastSnapshot();
    return true;
  }

  public dismissTransmission(): void {
    this.narrative.dismissTransmission();
    audioEngine.playUiClick();
    this.broadcastSnapshot();
  }

  public purchaseMetaUpgrade(id: MetaUpgradeId): boolean {
    const res = metaStore.purchaseMetaUpgrade(id);
    if (!res.ok) {
      audioEngine.playError();
      return false;
    }
    audioEngine.playUpgrade();
    this.broadcastSnapshot();
    return true;
  }

  public refundAllMetaUpgrades(): void {
    metaStore.refundAllMetaUpgrades();
    audioEngine.playSell();
    this.broadcastSnapshot();
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    metaStore.setGraphicsQuality(q);
    this.applyGraphicsQuality(q);
    audioEngine.playUiClick();
    this.broadcastSnapshot();
  }

  public setAudioSettings(partial: Partial<AudioSettings>): void {
    metaStore.setAudioSettings(partial);
    const audio = metaStore.getProfile().audio;
    audioEngine.setMasterVolume(audio.masterVolume);
    audioEngine.setSfxVolume(audio.sfxVolume);
    audioEngine.setMusicVolume(audio.musicVolume);
    audioEngine.setMuted(audio.muted);
    this.broadcastSnapshot();
  }

  public dismissTutorial(): void {
    metaStore.dismissTutorial();
    this.broadcastSnapshot();
  }

  // ==========================================================================
  // V5 & V6 Mechs, Equipment Armory, Star-Tier Forging & Live 3D Orbit
  // ==========================================================================

  private computeTitlePowerProducedMw(): number {
    const stats = this.upgradeSystem.getStats();
    return (
      POWER_CONSTANTS.beaconBasePowerMw +
      45 +
      (this.equippedBackUnit === 'gear_b_dyson_halo' ? 15 : 0) +
      Math.round(
        (stats.flags['solaris_grid_mw_bonus'] ?? 0) +
          (stats.flags['gear_dyson_plate_mw'] ?? 0) +
          (stats.flags['set_dyson_grid_mw'] ?? 0)
      )
    );
  }

  public selectMech(id: MechId): void {
    metaStore.selectMech(id);
    const profile = metaStore.getProfile();
    const prevStats = this.upgradeSystem.getStats();
    this.upgradeSystem.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.survivorRig.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.applyStatDeltasFromUpgradeSystem(prevStats);

    if (this.screen !== 'title') {
      this.recomputePowerGrid();
    } else {
      this.powerProducedMw = this.computeTitlePowerProducedMw();
      // Immediately orient newly selected Mech toward the active Title or Armory camera
      if (this.isArmoryPreviewing) {
        this.armoryShowcaseYaw = ARMORY_HERO_YAW;
        this.armoryPreviewYaw = 0;
      } else {
        this.armoryShowcaseYaw = TITLE_HERO_YAW;
      }
      const accent = MECHS[id]?.accentColor ?? '#38bdf8';
      this.survivorRig.group.position.set(0, 0, 8.5);
      this.survivorRig.update(this.simTime, 0, 0, this.armoryShowcaseYaw, false, 0);
      this.survivorRig.group.rotation.y = this.armoryShowcaseYaw;
      this.vfx.spawnShockwave(new THREE.Vector3(0, 0.24, 8.5), 3.9, accent, 0.44);
      this.vfx.spawnBurst(new THREE.Vector3(0, 1.35, 8.5), accent, 14, 6.5, 0.22);
    }
    audioEngine.playWeaponSwitch();
    this.broadcastSnapshot();
  }

  public equipGear(id: GearId): void {
    const ok = metaStore.equipGear(id);
    if (!ok) {
      audioEngine.playError();
      return;
    }
    const profile = metaStore.getProfile();
    const prevStats = this.upgradeSystem.getStats();
    this.upgradeSystem.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.survivorRig.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.applyStatDeltasFromUpgradeSystem(prevStats);

    if (this.screen !== 'title') {
      this.recomputePowerGrid();
    } else {
      this.powerProducedMw = this.computeTitlePowerProducedMw();
    }
    audioEngine.playUpgrade();
    this.broadcastSnapshot();
  }

  public unequipGearSlot(slot: GearSlot): void {
    metaStore.unequipGearSlot(slot);
    const profile = metaStore.getProfile();
    const prevStats = this.upgradeSystem.getStats();
    this.upgradeSystem.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.survivorRig.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.applyStatDeltasFromUpgradeSystem(prevStats);

    if (this.screen !== 'title') {
      this.recomputePowerGrid();
    } else {
      this.powerProducedMw = this.computeTitlePowerProducedMw();
    }
    audioEngine.playUpgrade();
    this.broadcastSnapshot();
  }

  public upgradeEquipment(id: GearId): boolean {
    const res = metaStore.upgradeEquipment(id);
    if (!res.ok) {
      audioEngine.playError();
      return false;
    }

    audioEngine.playForgeUpgrade(res.newRank);
    const profile = metaStore.getProfile();
    const prevStats = this.upgradeSystem.getStats();
    this.upgradeSystem.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.survivorRig.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.applyStatDeltasFromUpgradeSystem(prevStats);

    if (this.screen !== 'title') {
      this.recomputePowerGrid();
    } else {
      this.powerProducedMw = this.computeTitlePowerProducedMw();
    }

    const fxX = this.screen === 'title' ? 0 : this.playerX;
    const fxZ = this.screen === 'title' ? 8.5 : this.playerZ;
    this.vfx.spawnBurst(new THREE.Vector3(fxX, 1.4, fxZ), '#facc15', 16, 7, 0.24);
    this.vfx.spawnShockwave(new THREE.Vector3(fxX, 0.25, fxZ), 4.2, '#fde047', 0.45);

    if (res.newRank >= 3) {
      this.tryUnlockAchievement('ach_apex_forger');
    }
    this.broadcastSnapshot();
    return true;
  }

  public setArmoryPreview(active: boolean): void {
    if (this.isArmoryPreviewing === active) return;
    this.isArmoryPreviewing = active;
    if (active) {
      this.armoryDragActive = false;
      this.armoryShowcaseYaw = ARMORY_HERO_YAW;
      this.armoryPreviewYaw = 0;
      this.survivorRig.setEvolutionTier(this.armoryPreviewEvoTier);
      this.survivorRig.group.position.set(0, 0, 8.5);
      this.survivorRig.group.rotation.y = ARMORY_HERO_YAW;
      // Instant clean camera & studio lighting cut so frame 1 never sweeps across the Ark Beacon
      if (this.screen === 'title') {
        this.camera.position.set(ARMORY_CAM_X, ARMORY_CAM_Y, ARMORY_CAM_Z);
        this.titleCamLookAt.set(ARMORY_LOOK_X, ARMORY_LOOK_Y, ARMORY_LOOK_Z);
        this.camera.lookAt(this.titleCamLookAt);
        this.scene.environmentIntensity = 1.24;
        this.playerLight.position.set(0, 2.8, 8.5);
        this.playerLight.intensity = 3.4;
        this.armoryKeyLight.intensity = 7.6;
        this.armoryRimLight.intensity = 6.8;
      }
    } else {
      this.armoryDragActive = false;
      this.armoryPreviewYaw = 0;
      this.armoryShowcaseYaw = TITLE_HERO_YAW;
      const actualTier =
        this.screen === 'title' ? 0 : getEvolutionTierForLevel(this.level);
      this.survivorRig.setEvolutionTier(actualTier);
      if (this.screen === 'title') {
        const swayX = Math.sin(this.dioramaAngle) * 1.9;
        const swayY = Math.sin(this.dioramaAngle * 0.72) * 0.38;
        const swayZ = Math.cos(this.dioramaAngle * 0.85) * 0.85;
        this.camera.position.set(
          TITLE_CAM_BASE_X + swayX,
          TITLE_CAM_BASE_Y + swayY,
          TITLE_CAM_BASE_Z + swayZ
        );
        this.titleCamLookAt.set(
          TITLE_LOOK_BASE_X + swayX * 0.22,
          TITLE_LOOK_BASE_Y,
          TITLE_LOOK_BASE_Z
        );
        this.camera.lookAt(this.titleCamLookAt);
        this.armoryKeyLight.intensity = 0;
        this.armoryRimLight.intensity = 0;
      }
    }
    this.broadcastSnapshot();
  }

  public setArmoryPreviewEvoTier(tier: 0 | 1 | 2 | 3): void {
    this.armoryPreviewEvoTier = tier;
    if (this.isArmoryPreviewing) {
      this.survivorRig.setEvolutionTier(tier);
      const fxX = this.screen === 'title' ? 0 : this.playerX;
      const fxZ = this.screen === 'title' ? 8.5 : this.playerZ;
      this.vfx.spawnShockwave(new THREE.Vector3(fxX, 0.28, fxZ), 4.8, '#facc15', 0.48);
      this.vfx.spawnBurst(new THREE.Vector3(fxX, 1.35, fxZ), '#fde047', 14, 7, 0.22);
    }
    audioEngine.playUiClick();
    this.broadcastSnapshot();
  }

  public rotateArmoryPreview(deltaYaw: number): void {
    if (!Number.isFinite(deltaYaw)) return;
    this.armoryPreviewYaw += deltaYaw;
  }

  public equipToastGear(): void {
    if (!this.activeGearDropToast) return;
    const gear = this.activeGearDropToast;
    this.activeGearDropToast = null;
    this.gearDropToastTimer = 0;

    this.equipGear(gear.id);
    this.vfx.spawnBurst(new THREE.Vector3(this.playerX, 1.35, this.playerZ), '#facc15', 22, 9, 0.28);
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.25, this.playerZ), 5.2, '#fde047', 0.55);
    this.spawnFloatingText(this.playerX, 2.9, this.playerZ, `已装配 · ${gear.name}`, '#fde047', 1.25);
    this.broadcastSnapshot();
  }

  // ==========================================================================
  // V8.0 Tactical Mutators, Loadout Presets, Quick Blueprint & Save Backup
  // ==========================================================================

  private hasMutator(id: MutatorId): boolean {
    return this.activeMutators.includes(id);
  }

  private getMutatorChronoMult(): number {
    return computeMutatorChronoMult(this.activeMutators);
  }

  private getEffectivePlayerMaxHp(stats: ComputedStats): number {
    const mult = this.screen !== 'title' && this.hasMutator('mut_glass_cannon') ? 0.75 : 1.0;
    return Math.max(25, Math.round(stats.playerMaxHp * mult));
  }

  private getEffectiveBeaconMaxHp(stats: ComputedStats): number {
    const mult = this.screen !== 'title' && this.hasMutator('mut_glass_cannon') ? 0.75 : 1.0;
    return Math.max(100, Math.round(stats.beaconMaxHp * mult));
  }

  private computePrepDuration(waveCfg: WaveConfig): number {
    const diffCfg = DIFFICULTIES[this.difficulty];
    const raw = waveCfg.prepDuration + diffCfg.prepTimeOffsetSec;
    if (this.hasMutator('mut_blitz_night')) {
      return Math.max(10, Math.round(raw * 0.7));
    }
    return Math.max(12, raw);
  }

  private getMutatedGroupCount(enemyId: EnemyId, baseCount: number): number {
    if (!ENEMIES[enemyId].isBoss && this.hasMutator('mut_swarm_surge')) {
      return Math.ceil(baseCount * 1.3);
    }
    return baseCount;
  }

  public toggleMutator(id: MutatorId): void {
    metaStore.toggleMutator(id);
    if (this.screen === 'title') {
      this.activeMutators = [...metaStore.getProfile().selectedMutators];
    }
    audioEngine.playUiClick();
    this.broadcastSnapshot();
  }

  public clearMutators(): void {
    metaStore.clearMutators();
    if (this.screen === 'title') {
      this.activeMutators = [];
    }
    audioEngine.playUiClick();
    this.broadcastSnapshot();
  }

  public saveLoadoutPreset(slot: 0 | 1 | 2): void {
    metaStore.saveLoadoutPreset(slot);
    audioEngine.playUiClick();
    this.broadcastSnapshot();
  }

  public applyLoadoutPreset(slot: 0 | 1 | 2): boolean {
    const ok = metaStore.applyLoadoutPreset(slot);
    if (!ok) {
      audioEngine.playError();
      return false;
    }
    const profile = metaStore.getProfile();
    const prevStats = this.upgradeSystem.getStats();
    this.upgradeSystem.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.survivorRig.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.applyStatDeltasFromUpgradeSystem(prevStats);

    if (this.screen !== 'title') {
      this.recomputePowerGrid();
    } else {
      this.powerProducedMw = this.computeTitlePowerProducedMw();
      // Immediately orient newly selected Mech toward the active Title or Armory camera
      if (this.isArmoryPreviewing) {
        this.armoryShowcaseYaw = ARMORY_HERO_YAW;
        this.armoryPreviewYaw = 0;
      } else {
        this.armoryShowcaseYaw = TITLE_HERO_YAW;
      }
      const accent = MECHS[profile.selectedMechId]?.accentColor ?? '#38bdf8';
      this.survivorRig.group.position.set(0, 0, 8.5);
      this.survivorRig.update(this.simTime, 0, 0, this.armoryShowcaseYaw, false, 0);
      this.survivorRig.group.rotation.y = this.armoryShowcaseYaw;
      this.vfx.spawnShockwave(new THREE.Vector3(0, 0.24, 8.5), 3.9, accent, 0.44);
      this.vfx.spawnBurst(new THREE.Vector3(0, 1.35, 8.5), accent, 14, 6.5, 0.22);
    }
    audioEngine.playWeaponSwitch();
    this.broadcastSnapshot();
    return true;
  }

  public autoEquipBestGear(): number {
    const count = metaStore.autoEquipBestGear();
    const profile = metaStore.getProfile();
    const prevStats = this.upgradeSystem.getStats();
    this.upgradeSystem.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.survivorRig.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.applyStatDeltasFromUpgradeSystem(prevStats);

    if (this.screen !== 'title') {
      this.recomputePowerGrid();
    } else {
      this.powerProducedMw = this.computeTitlePowerProducedMw();
    }
    audioEngine.playUpgrade();
    this.broadcastSnapshot();
    return count;
  }

  private computeWaveEnemyPreview(): string {
    const labels: Record<string, string> = {
      void_sovereign: '⚠ 星蚀BOSS虚空君主',
      overlord_leviathan: '⚠ 终极BOSS虚空主宰',
      rift_behemoth: '⚠ BOSS裂隙巨兽',
      void_carrier: '飞行母巢',
      phase_stalker: '闪现刺客',
      carapace_brute: '重甲肉盾',
      spore_spitter: '吐酸远程',
      skitterling: '小虫群',
    };
    const seen = new Set<string>();
    const bosses: string[] = [];
    const normals: string[] = [];
    for (const g of this.currentWaveConfig.groups) {
      if (seen.has(g.enemyId)) continue;
      seen.add(g.enemyId);
      const txt = labels[g.enemyId];
      if (!txt) continue;
      if (txt.startsWith('⚠')) {
        bosses.push(txt);
      } else {
        normals.push(txt);
      }
    }
    const ordered = [...bosses, ...normals].slice(0, 4);
    return ordered.length > 0 ? `下波预告：${ordered.join(' · ')}` : '下波预告：异星前锋';
  }

  public deployQuickBlueprint(): number {
    if (this.screen !== 'playing') return 0;

    let builtCount = 0;
    let lastBuiltX = 0;
    let lastBuiltZ = 0;

    for (const slot of QUICK_BLUEPRINT_SLOTS) {
      const occupied = this.towers.some((t) => dist2D(slot.x, slot.z, t.x, t.z) < 2.6);
      if (occupied) continue;

      const cfg = TOWERS[slot.towerId];
      let blockedByObstacle = false;
      for (const obs of this.environment.obstacles) {
        if (dist2D(slot.x, slot.z, obs.x, obs.z) < obs.radius + cfg.footprintRadius + 0.3) {
          blockedByObstacle = true;
          break;
        }
      }
      if (blockedByObstacle) continue;

      const lv1 = cfg.levels[0];
      const cost = this.upgradeSystem.getDiscountedTowerCost(lv1.scrapCost, lv1.crystalCost);
      if (this.scrap < cost.scrap || this.crystal < cost.crystal) {
        continue;
      }

      this.createAndAddTower(slot.towerId, slot.x, slot.z, cost);
      builtCount += 1;
      lastBuiltX = slot.x;
      lastBuiltZ = slot.z;
    }

    if (builtCount > 0) {
      audioEngine.playBuild();
      this.recomputePowerGrid();
      this.dispatchBuilderDrone(lastBuiltX, 1.3, lastBuiltZ);
      this.spawnFloatingText(
        this.playerX,
        2.8,
        this.playerZ,
        `蓝图部署 ×${builtCount} 座设施!`,
        '#fde047',
        1.25
      );
      this.broadcastSnapshot();
    } else {
      audioEngine.playError();
    }

    return builtCount;
  }

  public exportSaveCode(): string {
    return metaStore.exportSaveCode();
  }

  public importSaveCode(code: string): { ok: boolean; reason?: string } {
    const res = metaStore.importSaveCode(code);
    if (!res.ok) {
      audioEngine.playError();
      return res;
    }

    const profile = metaStore.getProfile();
    const prevStats = this.upgradeSystem.getStats();
    if (this.screen === 'title') {
      this.upgradeSystem.reset(
        profile.metaLevels,
        profile.selectedMechId,
        profile.equippedGear,
        1,
        profile.equipmentRanks
      );
    } else {
      this.upgradeSystem.setLoadout(
        profile.selectedMechId,
        profile.equippedGear,
        profile.equipmentRanks
      );
    }
    this.equippedBackUnit = profile.equippedGear.back_unit;
    this.survivorRig.setLoadout(
      profile.selectedMechId,
      profile.equippedGear,
      profile.equipmentRanks
    );
    this.applyStatDeltasFromUpgradeSystem(prevStats);

    this.applyGraphicsQuality(profile.graphicsQuality);
    audioEngine.setMasterVolume(profile.audio.masterVolume);
    audioEngine.setSfxVolume(profile.audio.sfxVolume);
    audioEngine.setMusicVolume(profile.audio.musicVolume);
    audioEngine.setMuted(profile.audio.muted);

    if (this.screen === 'title') {
      this.activeMutators = [...profile.selectedMutators];
      this.powerProducedMw = this.computeTitlePowerProducedMw();
    } else {
      this.recomputePowerGrid();
    }

    audioEngine.playUpgrade();
    this.broadcastSnapshot();
    return res;
  }

  private applyStatDeltasFromUpgradeSystem(prevStats: ComputedStats): void {
    const nextStats = this.upgradeSystem.getStats();

    const nextPlayerMaxHp = this.getEffectivePlayerMaxHp(nextStats);
    if (nextPlayerMaxHp !== this.playerMaxHp) {
      const ratio = this.playerMaxHp > 0 ? this.playerHp / this.playerMaxHp : 1;
      const delta = nextPlayerMaxHp - this.playerMaxHp;
      this.playerMaxHp = nextPlayerMaxHp;
      if (delta > 0) {
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + delta);
      } else {
        this.playerHp = Math.min(this.playerMaxHp, Math.max(1, Math.round(this.playerMaxHp * ratio)));
      }
    }

    if (nextStats.playerMaxShield !== this.playerMaxShield) {
      const ratio = this.playerMaxShield > 0 ? this.playerShield / this.playerMaxShield : 1;
      const delta = nextStats.playerMaxShield - this.playerMaxShield;
      this.playerMaxShield = nextStats.playerMaxShield;
      if (delta > 0) {
        this.playerShield = Math.min(this.playerMaxShield, this.playerShield + delta);
      } else {
        this.playerShield = Math.min(this.playerMaxShield, Math.round(this.playerMaxShield * ratio));
      }
    }

    const nextBeaconMaxHp = this.getEffectiveBeaconMaxHp(nextStats);
    if (nextBeaconMaxHp !== this.beaconMaxHp) {
      const delta = nextBeaconMaxHp - this.beaconMaxHp;
      this.beaconMaxHp = nextBeaconMaxHp;
      if (delta > 0) {
        this.beaconHp = Math.min(this.beaconMaxHp, this.beaconHp + delta);
      } else {
        this.beaconHp = Math.min(this.beaconMaxHp, Math.max(1, this.beaconHp));
      }
    }

    if (nextStats.towerMaxHpMult !== prevStats.towerMaxHpMult) {
      const ratio = nextStats.towerMaxHpMult / Math.max(0.1, prevStats.towerMaxHpMult);
      for (const tower of this.towers) {
        const nextMax = Math.round(
          TOWERS[tower.towerId].levels[tower.level - 1].maxHp * nextStats.towerMaxHpMult
        );
        const delta = nextMax - tower.maxHp;
        tower.maxHp = nextMax;
        if (delta > 0) {
          tower.hp = Math.min(tower.maxHp, Math.round(tower.hp * ratio + delta * 0.25));
        } else {
          tower.hp = Math.min(tower.maxHp, Math.max(1, Math.round(tower.hp * ratio)));
        }
        tower.rig.setHealthRatio(tower.hp / Math.max(1, tower.maxHp));
      }
    }
  }

  private syncPlayerLevelAndEvolution(announce: boolean): void {
    const prevStats = this.upgradeSystem.getStats();
    this.upgradeSystem.setPlayerLevel(this.level);
    this.applyStatDeltasFromUpgradeSystem(prevStats);

    const newTier = getEvolutionTierForLevel(this.level);
    const prevTier = this.evolutionTier;
    this.evolutionTier = newTier;
    this.survivorRig.setEvolutionTier(newTier);
    if (this.screen !== 'title') {
      this.recomputePowerGrid();
    }

    if (announce && newTier > prevTier) {
      const mechId = this.upgradeSystem.getMechId();
      const mechCfg = MECHS[mechId];
      const evo = mechCfg.evolutions[newTier];
      const pos = new THREE.Vector3(this.playerX, 0, this.playerZ);
      this.vfx.spawnLevelUpPillar(pos);
      this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.25, this.playerZ), 9.5, '#fde047', 0.72);
      this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.3, this.playerZ), 6.2, mechCfg.accentColor, 0.55);
      audioEngine.playRelayCaptured();
      this.showBanner(
        `机甲形态进化 · ${evo.title}`,
        evo.skillEvolutionNote,
        '#fde047',
        4.6
      );
      this.spawnFloatingText(
        this.playerX,
        3.4,
        this.playerZ,
        `形态进化! ${evo.title}`,
        '#fde047',
        1.45
      );
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.unbindEvents();
    if (window.__GAME_DEBUG__) {
      delete window.__GAME_DEBUG__;
    }

    this.clearTitleDiorama();
    this.clearRunEntities();
    this.rebuildBuildPreviewMesh();
    this.setSelectedTower(null);
    this.clearUpgradePreviewRing();

    this.vfx.dispose();
    this.environment.dispose();
    this.skyDome.dispose();
    this.orbitalArkRing.dispose();
    this.powerGridVisuals.dispose();
    this.tacticalTelegraph.dispose();
    this.orbitalRocketSystem.dispose();
    this.weatherSystem?.dispose();
    disposeObject3D(this.beaconRig.group);
    disposeObject3D(this.survivorRig.group);
    disposeObject3D(this.orbitalAimReticle);
    disposeObject3D(this.titanDomeMesh);
    disposeObject3D(this.solarisMatrixGroup);
    disposeObject3D(this.dustPoints);

    this.playerBulletGeo.dispose();
    this.mortarShellGeo.dispose();
    this.acidGlobGeo.dispose();
    this.napalmGeo.dispose();
    this.playerBulletMat.dispose();
    this.playerCritBulletMat.dispose();
    this.shotgunPelletMat.dispose();
    this.turretBulletMat.dispose();
    this.mortarShellMat.dispose();
    this.acidGlobMat.dispose();
    this.voidOrbMat.dispose();

    this.postFX.dispose();
    this.envMap.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }

    this.listeners.clear();
  }

  // ==========================================================================
  // Main 60fps Frame Loop
  // ==========================================================================

  private readonly frameLoop = (nowMs: number): void => {
    if (this.disposed) return;

    try {
      const rawDt = Math.max(0.001, (nowMs - this.lastFrameMs) / 1000);
      this.lastFrameMs = nowMs;
      const dt = Math.min(0.05, Number.isFinite(rawDt) ? rawDt : 0.016); // Clamped delta-time for deterministic physics

      // Smoothed FPS counter
      const instFps = 1 / Math.max(0.004, Number.isFinite(rawDt) ? rawDt : 0.016);
      this.fpsSmoothed = lerp(this.fpsSmoothed, instFps, 0.12);

      this.updateFrame(dt);

      if (!this.webglContextLost) {
        // Smart shadow map refresh scheduling (cuts shadow-pass draw calls by 50% under heavy load/medium/software)
        if (this.renderer.shadowMap.enabled) {
          this.shadowFrameTick += 1;
          const isSw = this.postFX.getIsSoftwareGpu();
          const shadowInterval = isSw
            ? 3
            : this.activeQuality === 'medium' || this.enemies.length >= 16 || this.superweaponActiveTimer > 0
              ? 2
              : 1;
          if (this.shadowFrameTick % shadowInterval === 0) {
            this.renderer.shadowMap.needsUpdate = true;
          }
        }

        this.postFX.render();
      }
    } catch (err) {
      const sig = err instanceof Error ? `${err.name}:${err.message}` : String(err);
      if (!this.loggedFrameErrors.has(sig)) {
        this.loggedFrameErrors.add(sig);
        console.error('[GameEngine] Frame recovery error:', err);
      }
      // Recover camera/player coordinates if any NaN crept in
      if (!Number.isFinite(this.playerX) || !Number.isFinite(this.playerZ)) {
        this.playerX = 0;
        this.playerZ = 9;
      }
      if (!Number.isFinite(this.cameraTarget.x) || !Number.isFinite(this.cameraTarget.z)) {
        this.cameraTarget.set(this.playerX, 0, this.playerZ);
      }
      this.cameraShake = 0;
      this.dashCameraImpulseX = 0;
      this.dashCameraImpulseZ = 0;
    } finally {
      if (!this.disposed) {
        this.rafId = window.requestAnimationFrame(this.frameLoop);
      }
    }
  };

  private updateFrame(dt: number): void {
    if (this.screen === 'title') {
      this.simTime += dt;
      this.weatherState = 'clear';
      this.updateTitleDiorama(dt);
      this.updateAtmosphere(dt, 0.15, false);
      this.updateAmbientDust(dt);
      this.updateDysonSystems(dt, 45 + Math.sin(this.simTime * 0.25) * 4, false, 0, 0);
      this.vfx.update(dt);
      return;
    }

    // Even when paused/draft/victory/defeat, update narrative/floating projection smoothly?
    // When paused or draft: freeze gameplay simulation completely!
    if (this.screen === 'paused' || this.screen === 'draft') {
      this.updateFloatingTextProjections();
      return;
    }

    if (this.screen === 'victory' || this.screen === 'defeat') {
      this.simTime += dt;
      this.narrative.update(dt);
      this.updateAchievementToasts(dt);
      this.updateGearDropToast(dt);
      this.vfx.update(dt);
      this.weatherState = this.screen === 'victory' ? 'clear' : 'crimson_eclipse';
      this.updateAtmosphere(dt, this.screen === 'victory' ? 0.0 : 0.9, false);
      this.updateAmbientDust(dt);
      this.updateDysonSystems(
        dt,
        this.screen === 'victory' ? 100 : this.computeArkMegastructurePct(),
        this.screen === 'defeat',
        0,
        0
      );
      this.beaconRig.update(
        this.simTime,
        dt,
        this.beaconHp / Math.max(1, this.beaconMaxHp),
        this.nightFactor
      );
      this.dioramaAngle += dt * 0.16;
      const r = 26;
      this.camera.position.set(
        Math.cos(this.dioramaAngle) * r,
        20,
        Math.sin(this.dioramaAngle) * r
      );
      this.camera.lookAt(0, 3.2, 0);
      this.broadcastAccum += dt;
      if (this.broadcastAccum >= SNAPSHOT_BROADCAST_INTERVAL) {
        this.broadcastAccum = 0;
        this.broadcastSnapshot();
      }
      return;
    }

    // Active 'playing' Simulation Step
    this.simTime += dt;
    this.runStats.elapsedSeconds += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }

    this.narrative.update(dt);
    this.updateAchievementToasts(dt);
    this.updateGearDropToast(dt);

    // Combo decay timer, Fever Overdrive timer & Wave Grade banner timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.lastComboMilestone = 0;
      }
    }
    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      if (this.feverTimer <= 0) {
        this.feverCooldownLock = 2.0;
      }
    } else if (this.feverCooldownLock > 0) {
      this.feverCooldownLock = Math.max(0, this.feverCooldownLock - dt);
    }
    if (this.waveGradeTimer > 0) {
      this.waveGradeTimer -= dt;
      if (this.waveGradeTimer <= 0) {
        this.waveGradeTimer = 0;
        this.activeWaveGrade = null;
      }
    }
    if (this.hurtArcTimer > 0) {
      this.hurtArcTimer = Math.max(0, this.hurtArcTimer - dt);
    }
    if (this.bountyToastTimer > 0) {
      this.bountyToastTimer -= dt;
      if (this.bountyToastTimer <= 0) {
        this.bountyToastTimer = 0;
        this.activeBountyToast = null;
      }
    }

    const isBossAlive = this.enemies.some((e) => ENEMIES[e.enemyId].isBoss);
    const targetNight = this.phase === 'night' ? (isBossAlive ? 1.0 : 0.92) : 0.0;
    this.weatherState = this.computeWeatherState(isBossAlive);
    this.updateAtmosphere(dt, targetNight, isBossAlive);
    this.updateAmbientDust(dt);
    this.updateDysonSystems(
      dt,
      this.computeArkMegastructurePct(),
      isBossAlive || (this.phase === 'night' && this.currentWaveConfig.isBossWave),
      this.playerX,
      this.playerZ
    );
    this.updateWaveWarningChevrons();
    const prepRatio =
      this.phase === 'day'
        ? clamp(this.prepTimeRemaining / Math.max(1, this.prepTimeTotal), 0, 1)
        : 0;
    this.tacticalTelegraph.update(this.simTime, dt, this.phase === 'day', prepRatio);
    this.environment.update(this.simTime, dt, this.nightFactor);
    this.beaconRig.update(
      this.simTime,
      dt,
      this.beaconHp / Math.max(1, this.beaconMaxHp),
      this.nightFactor
    );

    // Micro-Hitstop: brief crisp impact freeze of sim movement while VFX & camera shake keep ticking
    if (this.hitStopCooldown > 0) {
      this.hitStopCooldown = Math.max(0, this.hitStopCooldown - dt);
    }
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.updateCamera(dt);
      this.vfx.update(dt);
      this.updateFloatingTexts(dt);
      this.broadcastAccum += dt;
      if (this.broadcastAccum >= SNAPSHOT_BROADCAST_INTERVAL) {
        this.broadcastAccum = 0;
        this.broadcastSnapshot();
      }
      return;
    }

    this.updateWaveDirector(dt);
    this.updatePlayer(dt);
    this.updateMechSkillsAndBackUnitPerks(dt);
    this.updateSuperweapon(dt);
    this.updateArkAegisSynergy(dt);
    this.updateTowers(dt);
    this.updateWorldRelays(dt);
    this.updateWorldVaults(dt);
    this.updateDrones(dt);
    this.updateOrbitalSupplyRockets(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePendingOrbitalStrikes(dt);
    this.updatePendingTitanAftershocks(dt);
    this.updateNapalmZones(dt);
    this.updateResourceNodes(dt);
    this.updatePickups(dt);
    this.updateBuildPreview();
    this.updateCamera(dt);
    this.vfx.update(dt);
    this.updateFloatingTexts(dt);

    // Check Defeat conditions
    this.checkEndConditions();

    // Throttled HUD Snapshot Broadcast
    this.broadcastAccum += dt;
    if (this.broadcastAccum >= SNAPSHOT_BROADCAST_INTERVAL) {
      this.broadcastAccum = 0;
      this.broadcastSnapshot();
    }
  }

  // ==========================================================================
  // Title Screen Live 3D Diorama
  // ==========================================================================

  private buildTitleDiorama(): void {
    this.clearTitleDiorama();
    const demoSpecs: Array<{ id: TowerId; level: 1 | 2 | 3; x: number; z: number; yaw: number }> = [
      { id: 'pulse_turret', level: 2, x: -8, z: -8, yaw: -2.4 },
      { id: 'plasma_mortar', level: 2, x: 8, z: -8, yaw: 2.4 },
      { id: 'cryo_pylon', level: 2, x: -8, z: 8, yaw: -0.7 },
      { id: 'arc_tesla', level: 2, x: 8, z: 8, yaw: 0.7 },
      { id: 'solar_collector', level: 2, x: -12, z: 0, yaw: 0 },
      { id: 'alloy_wall', level: 3, x: 0, z: -12, yaw: 0 },
      { id: 'alloy_wall', level: 3, x: 12, z: 0, yaw: Math.PI / 2 },
    ];
    for (const spec of demoSpecs) {
      const rig = createTowerMesh(spec.id, spec.level);
      rig.group.position.set(spec.x, 0, spec.z);
      rig.group.rotation.y = spec.yaw;
      rig.group.userData['dioramaRig'] = rig;
      this.dioramaGroup.add(rig.group);
    }

    // Glowing radial power conduits on the Title Screen diorama
    const demoLinks: PowerLinkEndpoint[] = [];
    for (const spec of demoSpecs) {
      if (spec.id === 'alloy_wall') continue;
      demoLinks.push({
        fromX: 0,
        fromY: 4.2,
        fromZ: 0,
        toX: spec.x,
        toY: 2.2,
        toZ: spec.z,
      });
    }
    this.powerProducedMw = this.computeTitlePowerProducedMw();
    this.powerConsumedMw = 55;
    this.powerEfficiency = 1.0;
    this.powerOverdrive = true;
    this.titleRocketTimer = 4.5;
    this.powerGridVisuals.rebuildLinks(demoLinks);
  }

  private clearTitleDiorama(): void {
    while (this.dioramaGroup.children.length > 0) {
      const child = this.dioramaGroup.children[0];
      this.dioramaGroup.remove(child);
      disposeObject3D(child);
    }
  }

  private updateTitleDiorama(dt: number): void {
    const smooth = 1 - Math.exp(-5.5 * dt);

    if (this.isArmoryPreviewing) {
      // Dramatic low 3/4 Hero Portrait framing Mech in left 52% over open dusk wasteland (clear of Beacon)
      const armorySmooth = 1 - Math.exp(-7.2 * dt);
      TEMP_VEC3.set(ARMORY_CAM_X, ARMORY_CAM_Y, ARMORY_CAM_Z);
      TEMP_VEC3_B.set(ARMORY_LOOK_X, ARMORY_LOOK_Y, ARMORY_LOOK_Z);
      this.camera.position.lerp(TEMP_VEC3, armorySmooth);
      this.titleCamLookAt.lerp(TEMP_VEC3_B, armorySmooth);
      this.camera.lookAt(this.titleCamLookAt);
      if (!this.armoryDragActive) {
        this.armoryShowcaseYaw += dt * 0.22;
      }
    } else {
      // Hero Title Diorama: subtle front-corridor parallax framing Mech + Ark Beacon in open right 56%
      this.dioramaAngle += dt * 0.28;
      const swayX = Math.sin(this.dioramaAngle) * 1.9;
      const swayY = Math.sin(this.dioramaAngle * 0.72) * 0.38;
      const swayZ = Math.cos(this.dioramaAngle * 0.85) * 0.85;
      TEMP_VEC3.set(
        TITLE_CAM_BASE_X + swayX,
        TITLE_CAM_BASE_Y + swayY,
        TITLE_CAM_BASE_Z + swayZ
      );
      TEMP_VEC3_B.set(
        TITLE_LOOK_BASE_X + swayX * 0.22,
        TITLE_LOOK_BASE_Y,
        TITLE_LOOK_BASE_Z
      );
      this.camera.position.lerp(TEMP_VEC3, smooth);
      this.titleCamLookAt.lerp(TEMP_VEC3_B, smooth);
      this.camera.lookAt(this.titleCamLookAt);
      this.armoryShowcaseYaw = lerpAngle(
        this.armoryShowcaseYaw,
        TITLE_HERO_YAW + Math.sin(this.simTime * 0.48) * 0.14,
        smooth
      );
    }

    this.environment.update(this.simTime, dt, 0.15);
    this.beaconRig.update(this.simTime, dt, 1.0, 0.15);
    this.survivorRig.group.position.set(0, 0, 8.5);
    const previewYaw = this.isArmoryPreviewing
      ? this.armoryShowcaseYaw + this.armoryPreviewYaw
      : this.armoryShowcaseYaw;
    this.survivorRig.update(this.simTime, dt, 0, previewYaw, false, 0);
    if (this.isArmoryPreviewing) {
      this.survivorRig.group.rotation.y = previewYaw;
    }

    for (const child of this.dioramaGroup.children) {
      const rig = child.userData['dioramaRig'] as { update?: (t: number, d: number, yaw: number, rec: number, oc: boolean) => void } | undefined;
      rig?.update?.(this.simTime, dt, Math.sin(this.simTime * 0.6) * 0.5, 0, false);
    }

    // Periodic orbital supply rocket launch on Title Diorama
    this.titleRocketTimer -= dt;
    if (this.titleRocketTimer <= 0) {
      this.titleRocketTimer = 10.5;
      this.orbitalRocketSystem.launchFrom(-12, 3.2, 0, '#facc15');
    }
  }

  // ==========================================================================
  // Dynamic Day <-> Night Lighting, Atmosphere & Dust Motes
  // ==========================================================================

  private updateAtmosphere(dt: number, targetNight: number, isBoss: boolean): void {
    this.nightFactor = lerp(this.nightFactor, targetNight, Math.min(1, dt * 1.4));
    const nf = this.nightFactor;

    const targetNightSky = isBoss ? BOSS_SKY : NIGHT_SKY;
    const bg = this.scene.background as THREE.Color;
    bg.copy(DAY_SKY).lerp(targetNightSky, nf);
    this.fog.color.copy(bg);
    this.fog.density = lerp(0.0041, isBoss ? 0.0068 : 0.006, nf);

    const targetSun = isBoss ? BOSS_SUN_COLOR : NIGHT_SUN_COLOR;
    this.sunLight.color.copy(DAY_SUN_COLOR).lerp(targetSun, nf);
    this.sunLight.intensity = lerp(2.55, 1.52, nf);

    const armoryStudioActive = this.screen === 'title' && this.isArmoryPreviewing;
    this.hemiLight.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, nf);
    this.hemiLight.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, nf);
    this.hemiLight.intensity = lerp(1.28, 1.05, nf);
    this.scene.environmentIntensity = armoryStudioActive ? 1.24 : lerp(0.98, 0.56, nf);

    // Keep shadow frustum anchored smoothly between Outpost and Player
    const focusX = this.screen === 'title' ? 0 : this.playerX * 0.45;
    const focusZ = this.screen === 'title' ? 0 : this.playerZ * 0.45;
    this.sunLight.position.set(focusX + 36, 56, focusZ + 28);
    this.sunLight.target.position.set(focusX, 0, focusZ);
    this.sunLight.target.updateMatrixWorld();

    // Beacon light color reacts to Beacon HP
    const hpRatio = this.beaconHp / Math.max(1, this.beaconMaxHp);
    if (hpRatio > 0.5) {
      this.beaconLight.color.set('#38bdf8');
    } else if (hpRatio > 0.25) {
      this.beaconLight.color.set('#f59e0b');
    } else {
      this.beaconLight.color.set('#ef4444');
    }
    this.beaconLight.intensity = 5.5 + nf * 4.5 + Math.sin(this.simTime * 3.0) * 0.6;

    const mechX = this.screen === 'title' ? 0 : this.playerX;
    const mechZ = this.screen === 'title' ? 8.5 : this.playerZ;
    this.playerLight.position.set(mechX, 2.8, mechZ);
    this.playerLight.intensity = armoryStudioActive ? 3.4 : 2.2 + nf * 4.2;

    // Dedicated Armory Studio Lighting Boost (warm key + cool cyan rim, smoothly zeroed outside Armory)
    const studioSmooth = 1 - Math.exp(-7.5 * dt);
    const targetKey = armoryStudioActive ? 7.6 : 0;
    const targetRim = armoryStudioActive ? 6.8 : 0;
    this.armoryKeyLight.intensity = lerp(this.armoryKeyLight.intensity, targetKey, studioSmooth);
    this.armoryRimLight.intensity = lerp(this.armoryRimLight.intensity, targetRim, studioSmooth);
    if (!armoryStudioActive && this.armoryKeyLight.intensity < 0.02) {
      this.armoryKeyLight.intensity = 0;
      this.armoryRimLight.intensity = 0;
    }
  }

  private updateAmbientDust(_dt: number): void {
    const posAttr = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const base = this.dustBasePositions;
    const cx = this.screen === 'title' ? 0 : this.playerX;
    const cz = this.screen === 'title' ? 0 : this.playerZ;
    const t = this.simTime;

    for (let i = 0; i < arr.length; i += 3) {
      const idx = i / 3;
      const bx = base[i];
      const by = base[i + 1];
      const bz = base[i + 2];
      arr[i] = cx + (((bx + t * 1.4 + 47.5) % 95) + 95) % 95 - 47.5;
      arr[i + 1] = by + Math.sin(t * 0.9 + idx * 0.7) * 0.8;
      arr[i + 2] = cz + (((bz + Math.sin(t * 0.3 + idx) * 1.2 + 47.5) % 95) + 95) % 95 - 47.5;
    }
    posAttr.needsUpdate = true;

    const mat = this.dustPoints.material as THREE.PointsMaterial;
    mat.color.set(this.nightFactor > 0.5 ? '#c4b5fd' : '#fde68a');
    mat.opacity = 0.35 + this.nightFactor * 0.18;
  }

  private updateCamera(dt: number): void {
    // Sanitize coordinates to guarantee camera can NEVER go NaN
    if (!Number.isFinite(this.playerX) || !Number.isFinite(this.playerZ)) {
      this.playerX = 0;
      this.playerZ = 9;
    }
    if (!Number.isFinite(this.cameraTarget.x) || !Number.isFinite(this.cameraTarget.z)) {
      this.cameraTarget.set(this.playerX, 0, this.playerZ);
    }

    // Look slightly ahead of Echo-7 along aim/velocity direction
    const leadX = Math.sin(this.playerAimAngle) * 1.8 + this.playerVx * 0.14;
    const leadZ = Math.cos(this.playerAimAngle) * 1.8 + this.playerVz * 0.14;
    const desiredX = this.playerX + clamp(Number.isFinite(leadX) ? leadX : 0, -3.5, 3.5);
    const desiredZ = this.playerZ + clamp(Number.isFinite(leadZ) ? leadZ : 0, -3.5, 3.5);

    let camHeight = this.zoomHeight;
    let offsetZMult = 0.8846; // (0, 26, 23) at zoomHeight = 26
    let lookY = 0.8;

    // V9.0 Boss Arrival Cinematic Camera Pan -> Full-Body Hero Framing -> Smooth Return
    if (this.bossIntroTimer > 0) {
      const liveBoss =
        this.bossIntroBossUid !== null
          ? this.enemies.find((e) => e.uid === this.bossIntroBossUid && e.hp > 0)
          : undefined;
      if (!liveBoss) {
        this.bossIntroTimer = 0;
        this.bossIntroBossUid = null;
        this.bossIntroMeta = null;
      } else {
        this.bossIntroTargetX = liveBoss.x;
        this.bossIntroTargetZ = liveBoss.z;
        this.bossIntroTimer = Math.max(0, this.bossIntroTimer - dt);

        const p = 1 - this.bossIntroTimer / Math.max(0.1, this.bossIntroDuration);
        const smoothstep = (t: number) => t * t * (3 - 2 * t);

        // Scale pullback, elevation & vertical target from Boss height so head/crown never clip
        const bCfg = ENEMIES[liveBoss.enemyId];
        const scaleFactor = clamp((bCfg.visualScale - 2.4) / 1.5, 0, 1.2);
        const introHeight = Math.max(
          this.zoomHeight + 1.8 + scaleFactor * 4.2,
          23.5 + scaleFactor * 3.8 + (bCfg.isFlying ? 1.2 : 0)
        );
        const introOffsetZMult = 0.8846 + (0.195 + scaleFactor * 0.065);
        const introLookY = 2.0 + scaleFactor * 0.85 + (bCfg.isFlying ? 0.35 : 0);

        let introBlend = 1;
        if (p < 0.24) {
          const t = smoothstep(p / 0.24);
          introBlend = t;
          this.cameraTarget.x = lerp(this.bossIntroStartX, this.bossIntroTargetX, t);
          this.cameraTarget.z = lerp(this.bossIntroStartZ, this.bossIntroTargetZ, t);
        } else if (p < 0.76) {
          const holdT = (p - 0.24) / 0.52;
          const drift = Math.sin(holdT * Math.PI) * 1.2;
          this.cameraTarget.x = this.bossIntroTargetX + drift;
          this.cameraTarget.z = this.bossIntroTargetZ;
        } else {
          const t = smoothstep((p - 0.76) / 0.24);
          introBlend = 1 - t;
          this.cameraTarget.x = lerp(this.bossIntroTargetX, desiredX, t);
          this.cameraTarget.z = lerp(this.bossIntroTargetZ, desiredZ, t);
        }

        camHeight = lerp(this.zoomHeight, introHeight, introBlend);
        offsetZMult = lerp(0.8846, introOffsetZMult, introBlend);
        lookY = lerp(0.8, introLookY, introBlend);

        if (this.bossIntroTimer <= 0) {
          this.bossIntroBossUid = null;
          this.bossIntroMeta = null;
        }
      }
    } else {
      let finalDesiredX = desiredX;
      let finalDesiredZ = desiredZ;
      if (this.superweaponLockTimer > 0 || this.superweaponActiveTimer > 0) {
        const rawBiasX = (this.superweaponTargetX - this.playerX) * 0.68;
        const rawBiasZ = (this.superweaponTargetZ - this.playerZ) * 0.68;
        const biasLen = Math.hypot(rawBiasX, rawBiasZ);
        const biasScale =
          biasLen > SUPERWEAPON_CAM_BIAS_MAX ? SUPERWEAPON_CAM_BIAS_MAX / biasLen : 1;
        finalDesiredX = this.playerX + rawBiasX * biasScale;
        finalDesiredZ = this.playerZ + rawBiasZ * biasScale;
      }
      const smooth = 1 - Math.exp(-8.5 * dt);
      this.cameraTarget.x = lerp(this.cameraTarget.x, finalDesiredX, smooth);
      this.cameraTarget.z = lerp(this.cameraTarget.z, finalDesiredZ, smooth);
    }

    // Camera Shake
    let shakeX = 0;
    let shakeY = 0;
    if (!Number.isFinite(this.cameraShake)) this.cameraShake = 0;
    if (this.cameraShake > 0.01) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 3.8);
      const amp = this.cameraShake * this.cameraShake * 0.9;
      shakeX = (Math.random() - 0.5) * 2 * amp;
      shakeY = (Math.random() - 0.5) * 2 * amp;
    }

    // Tactile Dash Camera Impulse decay
    if (!Number.isFinite(this.dashCameraImpulseX) || !Number.isFinite(this.dashCameraImpulseZ)) {
      this.dashCameraImpulseX = 0;
      this.dashCameraImpulseZ = 0;
    } else if (
      Math.abs(this.dashCameraImpulseX) > 0.005 ||
      Math.abs(this.dashCameraImpulseZ) > 0.005
    ) {
      const impDecay = Math.exp(-11.5 * dt);
      this.dashCameraImpulseX *= impDecay;
      this.dashCameraImpulseZ *= impDecay;
    } else {
      this.dashCameraImpulseX = 0;
      this.dashCameraImpulseZ = 0;
    }

    const offsetZ = camHeight * offsetZMult;
    this.camera.position.set(
      this.cameraTarget.x + this.dashCameraImpulseX + shakeX,
      camHeight + shakeY,
      this.cameraTarget.z + this.dashCameraImpulseZ + offsetZ
    );
    this.camera.lookAt(
      this.cameraTarget.x + this.dashCameraImpulseX * 0.42,
      lookY,
      this.cameraTarget.z + this.dashCameraImpulseZ * 0.42
    );
  }

  private addCameraShake(amount: number): void {
    this.cameraShake = Math.min(1.6, Math.max(this.cameraShake, amount));
  }

  // ==========================================================================
  // Wave Director & Day/Night Progression
  // ==========================================================================

  private countWaveGroupEnemies(cfg: WaveConfig): number {
    let total = 0;
    for (const g of cfg.groups) total += this.getMutatedGroupCount(g.enemyId, g.count);
    return total;
  }

  private computeEarlyLaunchBonus(): number {
    if (this.phase !== 'day') return 0;
    const blitzMult = this.hasMutator('mut_blitz_night') ? 1.35 : 1.0;
    return Math.max(0, Math.round(this.prepTimeRemaining * 1.5 * blitzMult));
  }

  private computeEarlyLaunchCrystalBonus(): number {
    if (this.phase !== 'day') return 0;
    if (this.prepTimeRemaining < 6) return 0;
    const blitzMult = this.hasMutator('mut_blitz_night') ? 1.35 : 1.0;
    if (this.waveNumber <= 1) {
      return Math.max(0, Math.floor((this.prepTimeRemaining - 12) * 0.22 * blitzMult));
    }
    return Math.max(1, Math.round(this.prepTimeRemaining * 0.28 * blitzMult));
  }

  private startNightWave(): void {
    this.phase = 'night';
    this.prepTimeRemaining = 0;
    this.lastPrepTickSec = 6;
    this.waveSpawnElapsed = 0;
    this.waveBeaconDamageTaken = 0;
    this.goldenLootSpawnedThisWave = false;
    this.waveDamageBySource = {};

    const cfg = this.currentWaveConfig;
    this.tacticalTelegraph.setWaveDirections(cfg.directions, cfg.isBossWave);
    this.enemiesTotalInWave = this.countWaveGroupEnemies(cfg);
    this.activeSpawnGroups = cfg.groups.map((g) => ({
      enemyId: g.enemyId,
      remaining: this.getMutatedGroupCount(g.enemyId, g.count),
      delay: g.delay,
      interval: g.interval,
      timer: 0,
      direction: g.direction,
      eliteScale: g.eliteScale ?? 1.0,
    }));

    audioEngine.playWaveStart(cfg.isBossWave);
    audioEngine.setGameIntensity(cfg.isBossWave ? 'boss' : 'night');
    this.markOnboardingStep('startedWave');
    this.narrative.trigger('wave_start', cfg.waveNumber);
    this.showBanner(
      cfg.isBossWave ? `⚠ BOSS 来袭 · ${cfg.title}` : `第 ${cfg.waveNumber} 波 · ${cfg.title}`,
      cfg.alertText,
      cfg.isBossWave ? '#ef4444' : '#f97316',
      4.5
    );
    this.broadcastSnapshot();
  }

  private updateWaveDirector(dt: number): void {
    if (this.phase === 'day') {
      this.prepTimeRemaining -= dt;
      if (this.prepTimeRemaining > 0 && this.prepTimeRemaining <= 5.05) {
        const ceilSec = Math.ceil(this.prepTimeRemaining);
        if (ceilSec >= 1 && ceilSec <= 5 && ceilSec < this.lastPrepTickSec) {
          this.lastPrepTickSec = ceilSec;
          audioEngine.playPrepCountdownTick(ceilSec);
        }
      }
      if (this.prepTimeRemaining <= 0) {
        this.startNightWave();
      }
      return;
    }

    // Night phase: spawn wave groups
    this.waveSpawnElapsed += dt;
    let remainingToSpawn = 0;

    for (const grp of this.activeSpawnGroups) {
      if (grp.remaining <= 0) continue;
      if (this.waveSpawnElapsed < grp.delay) {
        remainingToSpawn += grp.remaining;
        continue;
      }

      grp.timer -= dt;
      while (grp.remaining > 0 && grp.timer <= 0) {
        this.spawnEnemyFromDirection(grp.enemyId, grp.direction, grp.eliteScale);
        grp.remaining--;
        grp.timer += grp.interval;
      }
      remainingToSpawn += grp.remaining;
    }

    // V12.1 Golden Loot Scarab timed appearance on even waves (~3s into Night phase)
    if (
      !this.goldenLootSpawnedThisWave &&
      this.waveNumber >= 2 &&
      this.waveNumber % 2 === 0 &&
      this.waveSpawnElapsed >= 3.0
    ) {
      this.goldenLootSpawnedThisWave = true;
      this.spawnGoldenLootBug();
    }

    // Check Wave Clear (ignore Living Wasteland Day Guardians, Star-Vault Wardens & Golden Loot Scarab)
    const hasWaveEnemiesAlive = this.enemies.some(
      (e) => !e.isGuardian && !e.vaultId && !e.isGoldenLoot
    );
    if (remainingToSpawn === 0 && !hasWaveEnemiesAlive) {
      this.handleWaveCleared();
    }
  }

  private handleWaveCleared(): void {
    const cfg = this.currentWaveConfig;
    const diffCfg = DIFFICULTIES[this.difficulty];
    const stats = this.upgradeSystem.getStats();

    this.runStats.wavesCleared = Math.max(this.runStats.wavesCleared, this.waveNumber);
    if (this.waveNumber >= 1) {
      this.tryUnlockAchievement('ach_first_wave');
    }
    if (this.upgradeSystem.getMechId() === 'solaris_0' && this.usedSolarisMatrixThisRun) {
      this.tryUnlockAchievement('ach_solaris_ascendant');
    }
    if (this.activeMutators.length >= 2) {
      this.tryUnlockAchievement('ach_contract_master');
    }
    if (this.isDailyTrial && this.dailyTrialDateKey) {
      const dailyCfg = getDailyTrialConfig();
      const newlyCompleted = metaStore.markDailyCompleted(
        this.dailyTrialDateKey,
        dailyCfg.bonusChronoShards
      );
      if (newlyCompleted) {
        this.runStats.chronoShardsEarned += dailyCfg.bonusChronoShards;
        this.chronoAlreadyCommitted += dailyCfg.bonusChronoShards;
        this.spawnFloatingText(
          this.playerX,
          3.6,
          this.playerZ,
          `今日试炼达成! +${dailyCfg.bonusChronoShards} 时空碎片`,
          '#fde047',
          1.4
        );
      }
      this.tryUnlockAchievement('ach_daily_champion');
    }

    // Base wave clear rewards
    const mutMult = this.getMutatorChronoMult();
    const waveScrap = Math.round(cfg.rewardScrap * stats.scrapGainMult * diffCfg.resourceDropMult);
    const waveCrystal = Math.round(cfg.rewardCrystal * stats.crystalGainMult * diffCfg.resourceDropMult);
    const waveChrono = Math.round(cfg.rewardChronoShards * diffCfg.chronoShardMult * mutMult);

    // Solar Collector wave clear income
    let solarScrap = 0;
    let solarCrystal = 0;
    for (const tower of this.towers) {
      if (tower.towerId === 'solar_collector') {
        const lvStats = TOWERS.solar_collector.levels[tower.level - 1];
        solarScrap += Math.round((lvStats.waveScrapIncome ?? 0) * stats.solarIncomeMult);
        solarCrystal += Math.round((lvStats.waveCrystalIncome ?? 0) * stats.solarIncomeMult);
      }
    }

    // Captured World Relay wave clear income
    let relayScrap = 0;
    let relayCrystal = 0;
    for (const relay of this.worldRelays) {
      if (relay.captured) {
        relayScrap += relay.config.waveScrapBonus;
        relayCrystal += relay.config.waveCrystalBonus;
      }
    }

    const totalScrap = waveScrap + solarScrap + relayScrap;
    const totalCrystal = waveCrystal + solarCrystal + relayCrystal;

    // V12.0 Wave Clear S / A / B Grading + Flawless Bonus + Full-Arena Loot Vacuum
    let grade: WaveClearGrade;
    let gradeTitle: string;
    let bonusScrap: number;
    let bonusChrono: number;
    if (this.waveBeaconDamageTaken === 0) {
      grade = 'S';
      gradeTitle = '★ 完美零伤守波！';
      bonusScrap = Math.round(totalScrap * 0.35);
      bonusChrono = 8;
    } else if (this.waveBeaconDamageTaken <= Math.max(1, this.beaconMaxHp * 0.15)) {
      grade = 'A';
      gradeTitle = '稳健防线 · 优秀守波！';
      bonusScrap = Math.round(totalScrap * 0.15);
      bonusChrono = 4;
    } else {
      grade = 'B';
      gradeTitle = '守住防线 · 继续加固！';
      bonusScrap = 0;
      bonusChrono = 0;
    }

    this.scrap += totalScrap + bonusScrap;
    this.crystal += totalCrystal;
    this.runStats.scrapHarvested += totalScrap + bonusScrap;
    this.runStats.crystalHarvested += totalCrystal;
    this.runStats.chronoShardsEarned += waveChrono + bonusChrono;
    this.runStats.score += Math.round((450 * this.waveNumber + Math.round(this.beaconHp * 0.5)) * mutMult);

    let vacuumedPickups = 0;
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p.magnetized) {
        vacuumedPickups += 1;
      }
      p.magnetized = true;
    }

    this.activeWaveGrade = {
      waveNumber: this.waveNumber,
      grade,
      title: gradeTitle,
      bonusScrap,
      bonusChrono,
      beaconDamageTaken: Math.round(this.waveBeaconDamageTaken),
      vacuumedPickups,
      topContributors: this.computeTopContributors(this.waveDamageBySource),
    };
    this.waveGradeTimer = 3.4;
    if (grade === 'S') {
      this.runStats.perfectWaves = (this.runStats.perfectWaves ?? 0) + 1;
      this.reportBountyProgress('s_grades_2', 1, 'add');
    }

    // Beacon wave-clear regeneration & Wall shield restore
    const beaconHeal = Math.round(this.beaconMaxHp * stats.beaconRegenPerSec);
    if (beaconHeal > 0 && this.beaconHp < this.beaconMaxHp) {
      this.beaconHp = Math.min(this.beaconMaxHp, this.beaconHp + beaconHeal);
      this.beaconRig.triggerPulse();
    }
    for (const tower of this.towers) {
      if (tower.maxShield > 0) {
        tower.shield = tower.maxShield;
      }
      if (tower.hp < tower.maxHp) {
        tower.hp = Math.min(tower.maxHp, tower.hp + Math.round(tower.maxHp * 0.1));
        tower.rig.setHealthRatio(tower.hp / tower.maxHp);
      }
    }

    audioEngine.playWaveClear();
    audioEngine.playWaveGrade(grade);
    // Celebratory 3-rocket Orbital Supply Salvo from the Ark Beacon on every Wave Clear!
    this.orbitalRocketSystem.launchFrom(0, 5.4, 0, '#38bdf8');
    audioEngine.playRocketLaunch();
    this.pendingRocketSalvos.push(
      { timer: 0.28, x: -1.6, y: 5.0, z: 1.2, color: '#facc15' },
      { timer: 0.56, x: 1.6, y: 5.0, z: -1.2, color: '#22d3ee' }
    );
    this.narrative.trigger('wave_clear', this.waveNumber);
    this.spawnFloatingText(
      this.playerX,
      2.8,
      this.playerZ,
      `波次清空! +${totalScrap}废料 +${totalCrystal}晶核`,
      '#4ade80',
      1.3
    );

    // V5 Wave & Boss Equipment Drops (Wave 2, 4, 5, 7, 9, 10 & every even Endless wave)
    const clearedWave = this.waveNumber;
    const isGearDropWave =
      clearedWave === 2 ||
      clearedWave === 4 ||
      clearedWave === 5 ||
      clearedWave === 7 ||
      clearedWave === 9 ||
      clearedWave === 10 ||
      (clearedWave > 10 && clearedWave % 2 === 0);
    if (isGearDropWave) {
      this.rollAndGrantWaveGearDrop(clearedWave);
    }

    // Victory check at Wave 10 (Campaign Mode)
    if (!this.isEndless && this.waveNumber === TOTAL_CAMPAIGN_WAVES) {
      this.triggerVictory();
      return;
    }

    this.advanceToNextDayWave();
    if (cfg.isBossWave && grade === 'S') {
      this.openDraft('relic', true);
    }
  }

  private advanceToNextDayWave(): void {
    this.waveNumber += 1;
    this.goldenLootSpawnedThisWave = false;
    if (this.waveNumber >= 12) {
      this.tryUnlockAchievement('ach_endless_sentinel');
    }
    this.currentWaveConfig = getWaveConfig(this.waveNumber);

    this.phase = 'day';
    this.prepTimeTotal = this.computePrepDuration(this.currentWaveConfig);
    this.prepTimeRemaining = this.prepTimeTotal;
    this.lastPrepTickSec = 6;
    this.activeSpawnGroups = [];
    this.enemiesTotalInWave = this.countWaveGroupEnemies(this.currentWaveConfig);

    // Replenish outer resource nodes, Day Guardians & update perimeter wave warning chevrons
    this.replenishWastelandNodes();
    this.spawnWastelandGuardians();
    this.rebuildWaveWarningChevrons();

    audioEngine.setGameIntensity('day');
    this.showBanner(
      `黎明破晓 · 第 ${this.waveNumber} 波整备`,
      `即将迎战：${this.currentWaveConfig.title}`,
      '#38bdf8',
      4.0
    );
    this.broadcastSnapshot();
  }

  private triggerVictory(): void {
    this.screen = 'victory';
    this.phase = 'day';
    this.bossIntroTimer = 0;
    this.bossIntroBossUid = null;
    this.bossIntroMeta = null;
    this.superweaponLockTimer = 0;
    this.tacticalTelegraph.setWaveDirections([], false);
    this.tacticalTelegraph.setPreviewLinks([]);
    this.buildPreviewHint = null;
    this.lastBuildPreviewSig = '';
    this.upgradeRangePreviewActive = false;
    this.clearUpgradePreviewRing();
    this.pendingLootReturnName = null;
    this.lootReturnBoostTimer = 0;
    this.dashGhostAccum = 0;
    this.selectBuildTower(null);
    this.orbitalAiming = false;
    this.orbitalAimReticle.visible = false;

    const diffCfg = DIFFICULTIES[this.difficulty];
    const mutMult = this.getMutatorChronoMult();
    const victoryBonusChrono = Math.round(80 * diffCfg.chronoShardMult * mutMult);
    this.runStats.chronoShardsEarned += victoryBonusChrono;
    this.runStats.score += Math.round((5000 + Math.round(this.beaconHp * 3)) * mutMult);

    this.tryUnlockAchievement('ach_dawn_of_terra');
    this.commitRunResultToMeta(true);
    audioEngine.playVictory();
    audioEngine.setGameIntensity('day');
    this.narrative.trigger('victory');
    this.showBanner('方舟信标充能 100%！', '曙光前哨守卫胜利 · 人类迎来黎明', '#fde047', 6.0);
    this.broadcastSnapshot();
  }

  private triggerDefeat(reason: string): void {
    if (this.screen === 'defeat') return;
    this.screen = 'defeat';
    this.bossIntroTimer = 0;
    this.bossIntroBossUid = null;
    this.bossIntroMeta = null;
    this.superweaponLockTimer = 0;
    this.tacticalTelegraph.setWaveDirections([], false);
    this.tacticalTelegraph.setPreviewLinks([]);
    this.buildPreviewHint = null;
    this.lastBuildPreviewSig = '';
    this.upgradeRangePreviewActive = false;
    this.clearUpgradePreviewRing();
    this.pendingLootReturnName = null;
    this.lootReturnBoostTimer = 0;
    this.dashGhostAccum = 0;
    this.selectBuildTower(null);
    this.orbitalAiming = false;
    this.orbitalAimReticle.visible = false;

    // Ensure player always earns at least a small trickle of Chrono Shards for meta-progression
    if (this.runStats.chronoShardsEarned < 8) {
      this.runStats.chronoShardsEarned = Math.max(
        8,
        Math.round(this.runStats.enemiesKilled * 0.6 * this.getMutatorChronoMult())
      );
    }

    this.commitRunResultToMeta(false);
    audioEngine.playDefeat();
    audioEngine.setGameIntensity('title');
    this.narrative.trigger('defeat');
    this.showBanner('防线失守', reason, '#ef4444', 6.0);
    this.broadcastSnapshot();
  }

  private commitRunResultToMeta(victory: boolean): void {
    const deltaChrono = Math.max(0, this.runStats.chronoShardsEarned - this.chronoAlreadyCommitted);
    this.chronoAlreadyCommitted = this.runStats.chronoShardsEarned;

    const recordedWave = Math.max(
      this.runStats.wavesCleared,
      victory ? this.waveNumber : Math.max(0, this.waveNumber - 1)
    );

    if (!this.campaignResultRecorded) {
      this.campaignResultRecorded = true;
      const { isNewBestScore, isNewBestWave } = metaStore.recordRunResult({
        score: this.runStats.score,
        wave: recordedWave,
        difficulty: this.difficulty,
        victory,
        kills: this.runStats.enemiesKilled,
        chronoEarned: deltaChrono,
      });
      this.runStats.isNewBestScore = isNewBestScore;
      this.runStats.isNewBestWave = isNewBestWave;
    } else if (deltaChrono > 0) {
      // Player continued into Endless after Victory and earned extra Chrono Shards
      const { isNewBestScore, isNewBestWave } = metaStore.recordRunResult({
        score: this.runStats.score,
        wave: this.runStats.wavesCleared,
        difficulty: this.difficulty,
        victory: false,
        kills: this.runStats.enemiesKilled,
        chronoEarned: deltaChrono,
      });
      if (isNewBestScore) this.runStats.isNewBestScore = true;
      if (isNewBestWave) this.runStats.isNewBestWave = true;
    }

    if (this.isDailyTrial) {
      const dateKey = this.dailyTrialDateKey ?? getDailyTrialConfig().dateKey;
      metaStore.recordDailyTrialResult(dateKey, {
        score: this.runStats.score,
        wave: recordedWave,
        victory,
        mechId: this.upgradeSystem.getMechId(),
      });
    }
  }

  private checkEndConditions(): void {
    if (this.screen !== 'playing') return;

    if (this.beaconHp <= 0) {
      this.beaconHp = 0;
      this.vfx.spawnExplosion(new THREE.Vector3(0, 3.0, 0), 12, '#38bdf8');
      this.addCameraShake(1.4);
      this.triggerDefeat('方舟信标已被摧毁');
      return;
    }

    if (this.playerHp <= 0) {
      if (this.phoenixAvailable) {
        this.activatePhoenixRevive();
        return;
      }
      this.playerHp = 0;
      this.vfx.spawnExplosion(new THREE.Vector3(this.playerX, 1.0, this.playerZ), 6, '#38bdf8');
      this.addCameraShake(1.1);
      const mechLabel = MECHS[this.upgradeSystem.getMechId()].name.split(' · ')[0];
      this.triggerDefeat(`${mechLabel}生命体征归零`);
    }
  }

  private activatePhoenixRevive(): void {
    this.phoenixAvailable = false;
    this.phoenixConsumedThisRun = true;
    this.playerHp = this.playerMaxHp;
    this.playerShield = this.playerMaxShield;
    this.playerInvulnTimer = 2.6;

    const pos = new THREE.Vector3(this.playerX, 0.2, this.playerZ);
    this.vfx.spawnLevelUpPillar(pos);
    this.vfx.spawnShockwave(pos, 14, '#22d3ee', 0.85);
    this.vfx.spawnShockwave(pos, 10, '#fde047', 0.65);
    audioEngine.playOverclock();
    this.addCameraShake(0.85);

    // Freeze all enemies within 14m for 3.0s
    for (const enemy of this.enemies) {
      if (dist2D(this.playerX, this.playerZ, enemy.x, enemy.z) <= 14) {
        enemy.freezeTimer = Math.max(enemy.freezeTimer, 3.0);
        enemy.chillTimer = Math.max(enemy.chillTimer, 4.0);
        enemy.chillStrength = Math.max(enemy.chillStrength, 0.5);
      }
    }

    this.showBanner('涅槃协议激活！', '零度重生 · 周围敌军全部冰封', '#22d3ee', 3.5);
    this.spawnFloatingText(this.playerX, 2.8, this.playerZ, 'PHOENIX REVIVE!', '#fde047', 1.4);
    this.broadcastSnapshot();
  }

  // ==========================================================================
  // Survivor "Echo-7" Movement, Dash, Aiming & Shooting
  // ==========================================================================

  private updatePlayer(dt: number): void {
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;

    // Cooldowns & timers
    this.dashCooldownRemaining = Math.max(0, this.dashCooldownRemaining - dt);
    this.orbitalCooldownRemaining = Math.max(0, this.orbitalCooldownRemaining - dt);
    this.overclockCooldownRemaining = Math.max(0, this.overclockCooldownRemaining - dt);
    this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
    this.playerStunTimer = Math.max(0, this.playerStunTimer - dt);
    this.playerFireCooldown = Math.max(0, this.playerFireCooldown - dt);
    this.playerRecoil = Math.max(0, this.playerRecoil - dt * 5.5);
    if (this.lootReturnBoostTimer > 0) {
      this.lootReturnBoostTimer = Math.max(0, this.lootReturnBoostTimer - dt);
    }

    if (
      this.pendingLootReturnName !== null &&
      Math.hypot(this.playerX, this.playerZ) <= GAME_CONSTANTS.beaconPlateauRadius - 1.5
    ) {
      this.pendingLootReturnName = null;
      this.playerShield = this.playerMaxShield;
      const heal = Math.round(this.playerMaxHp * 0.15);
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + heal);
      this.lootReturnBoostTimer = 2.0;
      this.vfx.spawnShockwave(TEMP_VEC3.set(this.playerX, 0.25, this.playerZ), 5.8, '#fde047', 0.55);
      this.vfx.spawnBurst(
        TEMP_VEC3.set(this.playerX, 1.15, this.playerZ),
        '#22d3ee',
        16,
        8.5,
        0.24
      );
      this.spawnFloatingText(
        this.playerX,
        2.8,
        this.playerZ,
        '夺宝归来! 护盾满充',
        '#fde047',
        1.28
      );
      audioEngine.playPickup('crystal');
    }

    if (this.playerHitFlash > 0) {
      this.playerHitFlash = Math.max(0, this.playerHitFlash - dt * 4.5);
      this.survivorRig.setHitFlash(this.playerHitFlash);
    }

    // Shield Regeneration
    if (
      this.playerMaxShield > 0 &&
      this.playerShield < this.playerMaxShield &&
      this.simTime - this.playerLastDamagedTime >= pCfg.shieldRegenDelaySec
    ) {
      this.playerShield = Math.min(
        this.playerMaxShield,
        this.playerShield + pCfg.shieldRegenPerSec * dt
      );
    }
    this.survivorRig.setShieldRatio(
      this.playerMaxShield > 0 ? this.playerShield / this.playerMaxShield : 0
    );

    // Gather movement input (WASD + analog touch joystick blended cleanly)
    let inX = 0;
    let inZ = 0;
    if (this.playerStunTimer <= 0) {
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) inZ -= 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) inZ += 1;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) inX -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) inX += 1;
      inX += this.touchMoveX;
      inZ += this.touchMoveZ;
    }

    const inLen = Math.hypot(inX, inZ);
    if (inLen > 1) {
      inX /= inLen;
      inZ /= inLen;
    }

    const effectiveMoveSpeed =
      stats.playerMoveSpeed *
      (this.valkyrieOverdriveTimer > 0 ? 1.3 : 1.0) *
      (this.lootReturnBoostTimer > 0 ? 1.18 : 1.0);
    const isDashing = this.dashTimer > 0;
    if (isDashing) {
      this.dashTimer -= dt;
      this.playerVx = this.dashDirX * pCfg.dashSpeed;
      this.playerVz = this.dashDirZ * pCfg.dashSpeed;

      this.dashGhostAccum += dt;
      if (this.dashGhostAccum >= 0.045) {
        this.dashGhostAccum -= 0.045;
        const mechAccent = MECHS[this.upgradeSystem.getMechId()]?.accentColor ?? '#38bdf8';
        this.vfx.spawnDashGhost(
          TEMP_VEC3.set(this.playerX, 0.05, this.playerZ),
          this.playerAimAngle,
          mechAccent
        );
        // Cryo Vent Dash chills enemies along dash trail
        if ((stats.flags['dash_frost_nova'] ?? 0) > 0) {
          for (const e of this.enemies) {
            if (dist2D(this.playerX, this.playerZ, e.x, e.z) <= 3.2) {
              e.chillTimer = Math.max(e.chillTimer, 2.5);
              e.chillStrength = Math.max(e.chillStrength, 0.4);
            }
          }
        }
      }
      if (this.dashTimer <= 0) {
        this.dashGhostAccum = 0;
      }
    } else {
      this.dashGhostAccum = 0;
      const targetVx = inX * effectiveMoveSpeed;
      const targetVz = inZ * effectiveMoveSpeed;
      const accel = inLen > 0.01 ? 14 : 11;
      const blend = 1 - Math.exp(-accel * dt);
      this.playerVx = lerp(this.playerVx, targetVx, blend);
      this.playerVz = lerp(this.playerVz, targetVz, blend);
    }

    this.playerX += this.playerVx * dt;
    this.playerZ += this.playerVz * dt;

    // Collision Resolution (Beacon + Obstacles + Towers)
    const extraColliders: CircleCollider[] = [
      { x: 0, z: 0, radius: BEACON_COLLISION_RADIUS },
    ];
    for (const tower of this.towers) {
      extraColliders.push({
        x: tower.x,
        z: tower.z,
        radius: TOWERS[tower.towerId].footprintRadius * 0.82,
      });
    }
    const pos = { x: this.playerX, z: this.playerZ };
    resolveCircleCollisions(
      pos,
      PLAYER_RADIUS,
      ARENA_PLAYABLE_LIMIT,
      this.environment.obstacles,
      extraColliders
    );
    this.playerX = pos.x;
    this.playerZ = pos.z;
    if (!this.onboardingMoved && dist2D(this.playerX, this.playerZ, 0, 9.0) >= 4.0) {
      this.markOnboardingStep('moved');
    }

    // Aiming & Automatic / Manual Firing
    this.updatePlayerCombat(dt, inX, inZ);

    // Update Survivor Visual Rig
    const speedRatio = Math.hypot(this.playerVx, this.playerVz) / Math.max(1, stats.playerMoveSpeed);
    this.survivorRig.group.position.set(this.playerX, 0, this.playerZ);
    this.survivorRig.update(
      this.simTime,
      dt,
      speedRatio,
      this.playerAimAngle,
      isDashing,
      this.playerRecoil
    );
  }

  private triggerDash(): void {
    if (this.screen !== 'playing' || this.dashCooldownRemaining > 0 || this.dashTimer > 0) return;

    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;

    let dx = 0;
    let dz = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) dz -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) dz += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) dx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) dx += 1;
    dx += this.touchMoveX;
    dz += this.touchMoveZ;

    const len = Math.hypot(dx, dz);
    if (len > 0.01) {
      this.dashDirX = dx / len;
      this.dashDirZ = dz / len;
    } else {
      this.dashDirX = Math.sin(this.playerAimAngle);
      this.dashDirZ = Math.cos(this.playerAimAngle);
    }

    this.dashTimer = pCfg.dashDurationSec;
    this.dashGhostAccum = 0.045;
    this.markOnboardingStep('usedSkill');
    this.playerInvulnTimer = Math.max(this.playerInvulnTimer, pCfg.dashInvulnSec);
    this.dashCooldownRemaining = stats.dashCooldown;

    audioEngine.playDash();
    this.dashCameraImpulseX = this.dashDirX * 1.45;
    this.dashCameraImpulseZ = this.dashDirZ * 1.45;
    this.addCameraShake(0.16);
    this.vfx.spawnBurst(new THREE.Vector3(this.playerX, 0.8, this.playerZ), '#38bdf8', 10, 7, 0.22);

    // Valkyrie-9 Lv.4 Evolution: Explosive violet decoy shockwave (6.5m) at dash origin during Overdrive
    if (
      this.valkyrieOverdriveTimer > 0 &&
      (stats.flags['valkyrie_e_decoy_blast'] ?? 0) > 0
    ) {
      const decoyRadius = 6.5;
      const decoyDmg = Math.round(stats.playerDamage * 3.8);
      this.vfx.spawnDashGhost(
        TEMP_VEC3.set(this.playerX, 0.05, this.playerZ),
        this.playerAimAngle,
        MECHS[this.upgradeSystem.getMechId()]?.accentColor ?? '#38bdf8'
      );
      this.vfx.spawnExplosion(new THREE.Vector3(this.playerX, 0.55, this.playerZ), decoyRadius, '#a855f7');
      this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.25, this.playerZ), decoyRadius, '#22d3ee', 0.5);
      audioEngine.playExplosion(false);
      this.addCameraShake(0.38);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        if (!enemy || enemy.hp <= 0) continue;
        if (dist2D(this.playerX, this.playerZ, enemy.x, enemy.z) <= decoyRadius + ENEMIES[enemy.enemyId].collisionRadius) {
          this.damageEnemy(enemy, decoyDmg, 'player', true, undefined, '#c084fc');
        }
      }
      this.spawnFloatingText(this.playerX, 2.3, this.playerZ, '量子幻影爆破!', '#c084fc', 1.1);
    }

    // Cryo Vent Dash upgrade: frost nova at dash start
    const cryoDashStacks = stats.flags['dash_frost_nova'] ?? 0;
    if (cryoDashStacks > 0) {
      const novaRadius = 4.5 + (cryoDashStacks - 1) * 1.0;
      const novaPos = new THREE.Vector3(this.playerX, 0.2, this.playerZ);
      this.vfx.spawnShockwave(novaPos, novaRadius, '#22d3ee', 0.5);
      audioEngine.playCryoPulse();
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        if (!enemy || enemy.hp <= 0) continue;
        if (dist2D(this.playerX, this.playerZ, enemy.x, enemy.z) <= novaRadius) {
          enemy.freezeTimer = Math.max(enemy.freezeTimer, 1.8);
          enemy.chillTimer = Math.max(enemy.chillTimer, 3.5);
          enemy.chillStrength = Math.max(enemy.chillStrength, 0.45);
          this.damageEnemy(enemy, 32 * cryoDashStacks, 'player', false, undefined, '#22d3ee');
        }
      }
    }

    // V6 Cryo-Storm 4pc Set Bonus: unleash 6.5m Cryo-Storm shockwave chilling & zapping nearby enemies
    if ((stats.flags['set_cryo_dash_nova'] ?? 0) > 0) {
      const cryoStormRadius = 6.5;
      const cryoStormDmg = Math.round(stats.playerDamage * 1.4);
      const originPos = new THREE.Vector3(this.playerX, 0.24, this.playerZ);
      const arcOrigin = new THREE.Vector3(this.playerX, 1.2, this.playerZ);
      this.vfx.spawnShockwave(originPos, cryoStormRadius, '#22d3ee', 0.56);
      this.vfx.spawnShockwave(
        new THREE.Vector3(this.playerX, 0.32, this.playerZ),
        cryoStormRadius * 0.72,
        '#818cf8',
        0.44
      );
      audioEngine.playCryoPulse();
      audioEngine.playTeslaZap();
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        if (!enemy || enemy.hp <= 0) continue;
        if (
          dist2D(this.playerX, this.playerZ, enemy.x, enemy.z) <=
          cryoStormRadius + ENEMIES[enemy.enemyId].collisionRadius
        ) {
          enemy.chillTimer = Math.max(enemy.chillTimer, 3.2);
          enemy.chillStrength = Math.max(enemy.chillStrength, 0.45);
          this.vfx.spawnLightning(
            arcOrigin,
            new THREE.Vector3(enemy.x, enemy.y + 0.9, enemy.z),
            '#22d3ee'
          );
          this.damageEnemy(enemy, cryoStormDmg, 'player', false, undefined, '#22d3ee');
        }
      }
      this.spawnFloatingText(this.playerX, 2.5, this.playerZ, '极寒雷暴波!', '#22d3ee', 1.15);
    }

    this.broadcastSnapshot();
  }

  private updatePlayerCombat(dt: number, inX: number, inZ: number): void {
    const wCfg = WEAPON_MODES[this.weaponMode];
    const inSpecialMode = this.buildModeTowerId !== null || this.orbitalAiming;

    let desiredAimX = this.mouseWorld.x;
    let desiredAimZ = this.mouseWorld.z;
    let shouldFire = false;
    let targetEnemy: EnemyEntity | null = null;
    let targetResourceNode: ResourceNodeEntity | null = null;

    if (!inSpecialMode && this.playerStunTimer <= 0) {
      if (this.mouseLeftDown) {
        // Manual fire toward cursor
        desiredAimX = this.mouseWorld.x;
        desiredAimZ = this.mouseWorld.z;
        shouldFire = true;
      } else if (this.autoAimEnabled) {
        // 1. Prioritize nearest enemy in active weapon range
        const nearestEnemy = this.findNearestEnemy(this.playerX, this.playerZ, wCfg.range);
        if (nearestEnemy) {
          desiredAimX = nearestEnemy.x;
          desiredAimZ = nearestEnemy.z;
          targetEnemy = nearestEnemy;
          shouldFire = true;
        } else {
          // 2. Auto-harvest nearby Scrap/Crystal/Relic nodes (Beam reaches further for ultra-smooth mining)
          const harvestRange = this.weaponMode === 'beam' ? 15.0 : 11.0;
          const nearestNode = this.findNearestHarvestableNode(this.playerX, this.playerZ, harvestRange);
          if (nearestNode) {
            desiredAimX = nearestNode.x;
            desiredAimZ = nearestNode.z;
            targetResourceNode = nearestNode;
            shouldFire = true;
          }
        }
      }
    }

    // Decay beam ramp smoothly whenever not actively firing continuous beam
    if (this.weaponMode !== 'beam' || !shouldFire) {
      this.beamRampTimer = Math.max(0, this.beamRampTimer - dt * 1.8);
      if (this.beamRampTimer <= 0.01) {
        this.beamLastTargetUid = null;
      }
    }

    // Compute smooth aim yaw
    if (shouldFire || this.mouseLeftDown || inSpecialMode) {
      const targetYaw = Math.atan2(desiredAimX - this.playerX, desiredAimZ - this.playerZ);
      this.playerAimAngle = lerpAngle(this.playerAimAngle, targetYaw, 1 - Math.exp(-20 * dt));
    } else if (Math.hypot(inX, inZ) > 0.01) {
      const moveYaw = Math.atan2(inX, inZ);
      this.playerAimAngle = lerpAngle(this.playerAimAngle, moveYaw, 1 - Math.exp(-12 * dt));
    }

    if (shouldFire && this.weaponMode === 'beam') {
      const aimAngle = Math.atan2(desiredAimX - this.playerX, desiredAimZ - this.playerZ);
      this.updateBeamWeapon(dt, aimAngle, targetEnemy, targetResourceNode);
    } else if (shouldFire && this.playerFireCooldown <= 0) {
      const aimAngle = Math.atan2(desiredAimX - this.playerX, desiredAimZ - this.playerZ);
      this.firePlayerWeapon(aimAngle, targetResourceNode);
    }
  }

  private updateBeamWeapon(
    dt: number,
    aimAngle: number,
    autoEnemy: EnemyEntity | null,
    autoNode: ResourceNodeEntity | null
  ): void {
    const wCfg = WEAPON_MODES.beam;
    const stats = this.upgradeSystem.getStats();
    const adrenalineMult = this.getComboFireRateMultiplier();

    // Resolve locked target along aim ray if firing manually
    let hitEnemy: EnemyEntity | null = autoEnemy;
    let hitNode: ResourceNodeEntity | null = autoNode;
    const rayEndX = this.playerX + Math.sin(aimAngle) * wCfg.range;
    const rayEndZ = this.playerZ + Math.cos(aimAngle) * wCfg.range;

    if (!hitEnemy && !hitNode) {
      let bestDistSq = Infinity;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const dSq = distSq2D(this.playerX, this.playerZ, e.x, e.z);
        if (dSq > wCfg.range * wCfg.range) continue;
        if (
          this.pointNearSegment2D(
            e.x,
            e.z,
            this.playerX,
            this.playerZ,
            rayEndX,
            rayEndZ,
            ENEMIES[e.enemyId].collisionRadius + 1.15
          ) &&
          dSq < bestDistSq
        ) {
          bestDistSq = dSq;
          hitEnemy = e;
        }
      }

      if (!hitEnemy) {
        let bestNodeDistSq = Infinity;
        for (const n of this.resourceNodes) {
          if (n.kind === 'field_log') continue;
          const dSq = distSq2D(this.playerX, this.playerZ, n.x, n.z);
          if (dSq > wCfg.range * wCfg.range) continue;
          if (
            this.pointNearSegment2D(n.x, n.z, this.playerX, this.playerZ, rayEndX, rayEndZ, 1.85) &&
            dSq < bestNodeDistSq
          ) {
            bestNodeDistSq = dSq;
            hitNode = n;
          }
        }
      }
    }

    // Ramp sustained beam damage from 1.0x up to 1.85x over 2.5s on target
    const lockUid = hitEnemy ? hitEnemy.uid : hitNode ? -hitNode.uid : null;
    if (lockUid !== null) {
      if (this.beamLastTargetUid !== null && this.beamLastTargetUid !== lockUid) {
        this.beamRampTimer *= 0.45;
      }
      this.beamLastTargetUid = lockUid;
      this.beamRampTimer = Math.min(2.5, this.beamRampTimer + dt);
    } else {
      this.beamRampTimer = Math.max(0, this.beamRampTimer - dt * 1.2);
      this.beamLastTargetUid = null;
    }

    if (this.playerFireCooldown > 0) return;

    const feverActive = this.feverTimer > 0;
    const tickInterval = feverActive ? 0.1 / 1.25 : 0.1;
    this.playerFireCooldown = tickInterval;
    this.playerRecoil = 0.25;
    this.playerShotCounter += 1;

    this.survivorRig.group.updateMatrixWorld(true);
    this.survivorRig.muzzleAnchor.getWorldPosition(TEMP_VEC3);
    const muzzleX = TEMP_VEC3.x;
    const muzzleY = Math.max(1.05, TEMP_VEC3.y);
    const muzzleZ = TEMP_VEC3.z;

    const rampMult = 1.0 + (this.beamRampTimer / 2.5) * 0.85;
    const endX = hitEnemy ? hitEnemy.x : hitNode ? hitNode.x : rayEndX;
    const endY = hitEnemy ? hitEnemy.y + 0.85 : hitNode ? 0.9 : muzzleY;
    const endZ = hitEnemy ? hitEnemy.z : hitNode ? hitNode.z : rayEndZ;

    const beamWidth = 0.14 + (rampMult - 1.0) * 0.1;
    this.vfx.spawnTracer(
      new THREE.Vector3(muzzleX, muzzleY, muzzleZ),
      new THREE.Vector3(endX, endY, endZ),
      wCfg.accentColor,
      beamWidth
    );
    audioEngine.playBeamTick();

    const shieldBonus =
      (stats.flags['synergy_ark_aegis_evo'] ?? 0) > 0 && this.playerShield > 1 ? 1.25 : 1.0;
    const overdriveFireMult = this.valkyrieOverdriveTimer > 0 ? 1.55 : 1.0;
    const fireRateScale =
      (stats.playerFireRate / GAME_CONSTANTS.player.weaponFireRate) *
      adrenalineMult *
      overdriveFireMult;
    const multishotScale = 1 + (Math.max(1, stats.playerMultishot) - 1) * 0.35;
    const effectiveCritChance = feverActive
      ? Math.min(0.98, stats.playerCritChance + 0.25)
      : stats.playerCritChance;
    const isCrit = Math.random() < effectiveCritChance;
    const tickDamage =
      stats.playerDamage *
      wCfg.damageMult *
      fireRateScale *
      multishotScale *
      shieldBonus *
      rampMult *
      (isCrit ? stats.playerCritMult : 1.0);

    if (hitEnemy) {
      if ((stats.flags['player_bullets_chill'] ?? 0) > 0) {
        hitEnemy.chillTimer = Math.max(hitEnemy.chillTimer, 2.0);
        hitEnemy.chillStrength = Math.max(hitEnemy.chillStrength, 0.2);
      }
      if ((stats.flags['player_bullets_burn'] ?? 0) > 0) {
        this.applyBurnToEnemy(hitEnemy, Math.max(20, stats.burnDpsBonus), 3.0);
      }
      this.damageEnemy(
        hitEnemy,
        tickDamage,
        'player',
        isCrit,
        undefined,
        '#22d3ee',
        false,
        wCfg.armorIgnore
      );
      this.vfx.spawnBurst(new THREE.Vector3(endX, endY, endZ), '#22d3ee', 3, 5, 0.14);
      if (stats.chainLightningChance > 0 && Math.random() < stats.chainLightningChance * 0.32) {
        this.triggerChainLightningProc(hitEnemy, 'player');
      } else if (isCrit && (stats.flags['valkyrie_q_crit_arc'] ?? 0) > 0) {
        this.triggerValkyrieCritArc(hitEnemy, Math.max(24, tickDamage * 0.65));
      }
    } else if (hitNode) {
      this.damageResourceNode(hitNode, tickDamage * wCfg.miningMult);
    }
  }

  private firePlayerWeapon(aimAngle: number, targetResourceNode: ResourceNodeEntity | null): void {
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;
    const wCfg = WEAPON_MODES[this.weaponMode];

    const adrenalineMult = this.getComboFireRateMultiplier();
    const overdriveFireMult = this.valkyrieOverdriveTimer > 0 ? 1.55 : 1.0;
    const feverActive = this.feverTimer > 0;
    const baseFireCooldown =
      1 /
      Math.max(
        0.4,
        stats.playerFireRate * wCfg.fireRateMult * adrenalineMult * overdriveFireMult
      );
    this.playerFireCooldown = feverActive ? baseFireCooldown / 1.25 : baseFireCooldown;
    this.playerRecoil = this.weaponMode === 'shotgun' ? 1.35 : 1.0;
    this.playerShotCounter += 1;

    // World muzzle position
    this.survivorRig.group.updateMatrixWorld(true);
    this.survivorRig.muzzleAnchor.getWorldPosition(TEMP_VEC3);
    const muzzleX = TEMP_VEC3.x;
    const muzzleY = Math.max(1.05, TEMP_VEC3.y);
    const muzzleZ = TEMP_VEC3.z;

    const isShotgun = this.weaponMode === 'shotgun';
    const count = isShotgun
      ? Math.max(5, wCfg.pelletCount) + Math.max(0, stats.playerMultishot - 1)
      : Math.max(1, stats.playerMultishot);
    const spreadStep = isShotgun
      ? wCfg.spreadRad / Math.max(1, count - 1)
      : 0.11;
    const isSkyBoltShot =
      (stats.flags['synergy_stormfront_evo'] ?? 0) > 0 && this.playerShotCounter % 5 === 0;

    // Ark Aegis 4pc shield bonus (+25% damage while shielded)
    const shieldBonus =
      (stats.flags['synergy_ark_aegis_evo'] ?? 0) > 0 && this.playerShield > 1 ? 1.25 : 1.0;

    const projRange = wCfg.range;
    const speed = isShotgun ? pCfg.weaponProjectileSpeed * 0.92 : pCfg.weaponProjectileSpeed;

    const effectiveCritChance = feverActive
      ? Math.min(0.98, stats.playerCritChance + 0.25)
      : stats.playerCritChance;

    for (let i = 0; i < count; i++) {
      const jitter = isShotgun ? (Math.random() - 0.5) * 0.045 : 0;
      const offsetAngle = (i - (count - 1) / 2) * spreadStep + jitter;
      const angle = aimAngle + offsetAngle;
      const isCrit = Math.random() < effectiveCritChance;
      const dmg =
        stats.playerDamage * wCfg.damageMult * shieldBonus * (isCrit ? stats.playerCritMult : 1.0);

      const dirX = Math.sin(angle);
      const dirZ = Math.cos(angle);

      const mesh = new THREE.Mesh(
        this.playerBulletGeo,
        isCrit
          ? this.playerCritBulletMat
          : isShotgun
            ? this.shotgunPelletMat
            : this.playerBulletMat
      );
      mesh.position.set(muzzleX, muzzleY, muzzleZ);
      mesh.scale.setScalar(isCrit ? 1.35 : isShotgun ? 0.95 : 1.0);
      this.entitiesRoot.add(mesh);

      this.projectiles.push({
        uid: this.uidCounter++,
        owner: 'player',
        kind: 'bullet',
        x: muzzleX,
        y: muzzleY,
        z: muzzleZ,
        vx: dirX * speed,
        vy: 0,
        vz: dirZ * speed,
        startX: muzzleX,
        startZ: muzzleZ,
        targetX: muzzleX + dirX * projRange,
        targetZ: muzzleZ + dirZ * projRange,
        flightTime: 0,
        flightDuration: projRange / speed,
        damage: dmg,
        isCrit,
        splashRadius: 0,
        pierceRemaining: stats.playerPierce,
        hitEnemyIds: new Set<number>(),
        applyChill: (stats.flags['player_bullets_chill'] ?? 0) > 0,
        applyBurnDps:
          (stats.flags['player_bullets_burn'] ?? 0) > 0 ? Math.max(20, stats.burnDpsBonus) : 0,
        applyBurnDuration: 3.0,
        applyArmorShred: 0,
        armorIgnore: wCfg.armorIgnore,
        knockback: wCfg.knockback,
        triggerChainChance: isShotgun ? stats.chainLightningChance * 0.45 : stats.chainLightningChance,
        triggerSkyBolt: isSkyBoltShot && i === Math.floor(count / 2),
        age: 0,
        maxAge: (projRange + 3) / speed,
        mesh,
      });
    }

    // Muzzle tracer flash & weapon-specific SFX
    if (isShotgun) {
      const fanAngles = [-wCfg.spreadRad * 0.45, 0, wCfg.spreadRad * 0.45];
      for (const fa of fanAngles) {
        const ang = aimAngle + fa;
        const tracerEnd = new THREE.Vector3(
          muzzleX + Math.sin(ang) * 6.5,
          muzzleY,
          muzzleZ + Math.cos(ang) * 6.5
        );
        this.vfx.spawnTracer(new THREE.Vector3(muzzleX, muzzleY, muzzleZ), tracerEnd, '#fb923c', 0.085);
      }
      audioEngine.playShotgunBlast();
    } else {
      const tracerDist = targetResourceNode
        ? dist2D(muzzleX, muzzleZ, targetResourceNode.x, targetResourceNode.z)
        : 5.5;
      const tracerEnd = new THREE.Vector3(
        muzzleX + Math.sin(aimAngle) * tracerDist,
        muzzleY,
        muzzleZ + Math.cos(aimAngle) * tracerDist
      );
      this.vfx.spawnTracer(new THREE.Vector3(muzzleX, muzzleY, muzzleZ), tracerEnd, '#7dd3fc', 0.065);
      audioEngine.playRifleShot();
    }
  }

  private damagePlayer(rawAmount: number, srcX?: number, srcZ?: number): void {
    if (this.playerInvulnTimer > 0 || this.bossIntroTimer > 0 || this.screen !== 'playing') return;
    const amount = Math.max(1, Math.round(rawAmount));
    this.playerLastDamagedTime = this.simTime;
    this.playerHitFlash = 1.0;
    this.survivorRig.setHitFlash(1.0);
    this.addCameraShake(0.32);
    if (srcX !== undefined && srcZ !== undefined) {
      this.hurtArcAngleDeg = Math.atan2(srcZ - this.playerZ, srcX - this.playerX) * (180 / Math.PI);
      this.hurtArcTimer = HURT_ARC_DURATION;
    }

    let remaining = amount;
    if (this.playerShield > 0) {
      const absorbed = Math.min(this.playerShield, remaining);
      this.playerShield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) {
      this.playerHp = Math.max(0, this.playerHp - remaining);
    }

    audioEngine.playHit(false);
    this.spawnFloatingText(this.playerX, 2.2, this.playerZ, `-${amount}`, '#f87171', 1.05);
  }

  private damageBeaconInternal(rawAmount: number, bypassIntroShield = false): void {
    if (this.screen !== 'playing' || rawAmount <= 0 || (!bypassIntroShield && this.bossIntroTimer > 0)) return;
    const amount = Math.max(1, Math.round(rawAmount));
    this.beaconHp = Math.max(0, this.beaconHp - amount);
    if (this.phase === 'night') {
      this.waveBeaconDamageTaken += amount;
    }
    this.addCameraShake(0.28);
    this.spawnFloatingText(0, 4.8, 0, `-${amount}`, '#ef4444', 1.1);

    const ratio = this.beaconHp / Math.max(1, this.beaconMaxHp);
    if (!this.beaconLow50Warned && ratio <= 0.5 && ratio > 0.25) {
      this.beaconLow50Warned = true;
      this.narrative.trigger('low_beacon_hp', 50);
      audioEngine.playAlert();
    } else if (!this.beaconLow25Warned && ratio <= 0.25 && this.beaconHp > 0) {
      this.beaconLow25Warned = true;
      this.narrative.trigger('low_beacon_hp', 25);
      audioEngine.playAlert();
    }
  }

  // ==========================================================================
  // Orbital Strike (Q) & Napalm Zones & Ark Aegis 4pc Synergy
  // ==========================================================================

  private findBestOrbitalTarget(): { x: number; z: number } {
    if (this.enemies.length === 0) {
      return { x: this.mouseWorld.x, z: this.mouseWorld.z };
    }

    // Prioritize Boss or densest cluster
    const boss = this.enemies.find((e) => ENEMIES[e.enemyId].isBoss);
    if (boss) return { x: boss.x, z: boss.z };

    let bestEnemy = this.enemies[0];
    let bestScore = -1;
    for (const candidate of this.enemies) {
      let score = 0;
      for (const other of this.enemies) {
        if (distSq2D(candidate.x, candidate.z, other.x, other.z) <= 64) {
          score += 1;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestEnemy = candidate;
      }
    }
    return { x: bestEnemy.x, z: bestEnemy.z };
  }

  private launchOrbitalStrikeAt(x: number, z: number): void {
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;

    this.orbitalAiming = false;
    this.orbitalAimReticle.visible = false;
    this.orbitalCooldownRemaining = stats.orbitalCooldown;

    const clampedX = clamp(x, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
    const clampedZ = clamp(z, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);

    this.vfx.spawnOrbitalTelegraph(
      new THREE.Vector3(clampedX, 0, clampedZ),
      stats.orbitalRadius,
      pCfg.orbitalWindupSec
    );
    audioEngine.playAlert();

    this.pendingOrbitalStrikes.push({
      x: clampedX,
      z: clampedZ,
      radius: stats.orbitalRadius,
      damage: stats.orbitalDamage,
      timer: pCfg.orbitalWindupSec,
      vortexPull: (stats.flags['orbital_vortex_pull'] ?? 0) > 0,
      spawnClusters: (stats.flags['synergy_scorched_earth_evo'] ?? 0) > 0,
      echoCluster: (stats.flags['echo7_q_cluster'] ?? 0) > 0,
      echoSingularity: (stats.flags['echo7_q_singularity'] ?? 0) > 0,
    });

    this.broadcastSnapshot();
  }

  private updatePendingOrbitalStrikes(dt: number): void {
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;

    for (let i = this.pendingOrbitalStrikes.length - 1; i >= 0; i--) {
      const strike = this.pendingOrbitalStrikes[i];
      strike.timer -= dt;

      // Orbital Singularity: vortex pull during windup
      if (strike.vortexPull && strike.timer > 0) {
        const pullRange = strike.radius * 1.5;
        for (const enemy of this.enemies) {
          const d = dist2D(strike.x, strike.z, enemy.x, enemy.z);
          if (d > 0.6 && d <= pullRange) {
            const pullStrength = ENEMIES[enemy.enemyId].isBoss ? 4.5 : 10.5;
            enemy.x += ((strike.x - enemy.x) / d) * pullStrength * dt;
            enemy.z += ((strike.z - enemy.z) / d) * pullStrength * dt;
          }
        }
      }

      if (strike.timer <= 0) {
        this.pendingOrbitalStrikes.splice(i, 1);
        const pos = new THREE.Vector3(strike.x, 0, strike.z);
        this.vfx.spawnOrbitalBeam(pos, strike.radius);
        audioEngine.playOrbitalStrike();
        this.addCameraShake(1.15);
        this.triggerHitStop(0.032);

        const killsBefore = this.runStats.enemiesKilled;
        const burnDps = pCfg.orbitalBurnDps + stats.burnDpsBonus;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const enemy = this.enemies[j];
          if (!enemy || enemy.hp <= 0) continue;
          if (dist2D(strike.x, strike.z, enemy.x, enemy.z) <= strike.radius + ENEMIES[enemy.enemyId].collisionRadius) {
            this.applyBurnToEnemy(enemy, burnDps, pCfg.orbitalBurnDurationSec);
            this.damageEnemy(enemy, strike.damage, 'player', true, undefined, '#38bdf8');
          }
        }
        this.lastOrbitalStrikeKills = this.runStats.enemiesKilled - killsBefore;
        if (this.lastOrbitalStrikeKills >= 5) {
          this.tryUnlockAchievement('ach_orbital_wipe');
        }

        if (strike.echoSingularity) {
          // Echo-7 Lv.7 Evolution: 4.5s burning + pulling plasma singularity vortex zone!
          this.spawnNapalmZone(
            strike.x,
            strike.z,
            Math.max(5.5, strike.radius * 0.9),
            burnDps * 1.15,
            4.5,
            8.5,
            '#22d3ee'
          );
        } else if ((stats.flags['explosions_leave_napalm'] ?? 0) > 0) {
          this.spawnNapalmZone(strike.x, strike.z, strike.radius * 0.85, burnDps * 0.85, 4.5);
        }

        // Echo-7 Lv.4 Evolution: 3 secondary micro-orbital strikes (0.35s later, 45% dmg, 4.5m radius)
        if (strike.echoCluster) {
          const baseAng = Math.random() * Math.PI * 2;
          for (let k = 0; k < 3; k++) {
            const ang = baseAng + (k * Math.PI * 2) / 3;
            const cx = clamp(strike.x + Math.cos(ang) * 5.2, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
            const cz = clamp(strike.z + Math.sin(ang) * 5.2, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
            this.vfx.spawnOrbitalTelegraph(new THREE.Vector3(cx, 0, cz), 4.5, 0.35);
            this.pendingOrbitalStrikes.push({
              x: cx,
              z: cz,
              radius: 4.5,
              damage: strike.damage * 0.45,
              timer: 0.35,
              vortexPull: false,
              spawnClusters: false,
              echoCluster: false,
              echoSingularity: false,
            });
          }
        }

        // Scorched Earth 4pc Evolution: 2 cluster sub-strikes!
        if (strike.spawnClusters) {
          for (let k = 0; k < 2; k++) {
            const ang = Math.random() * Math.PI * 2 + k * Math.PI;
            const cx = clamp(strike.x + Math.cos(ang) * 4.8, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
            const cz = clamp(strike.z + Math.sin(ang) * 4.8, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
            this.vfx.spawnOrbitalTelegraph(new THREE.Vector3(cx, 0, cz), strike.radius * 0.65, 0.45);
            this.pendingOrbitalStrikes.push({
              x: cx,
              z: cz,
              radius: strike.radius * 0.65,
              damage: strike.damage * 0.55,
              timer: 0.45,
              vortexPull: false,
              spawnClusters: false,
              echoCluster: false,
              echoSingularity: false,
            });
          }
        }
      }
    }
  }

  private spawnNapalmZone(
    x: number,
    z: number,
    radius: number,
    dps: number,
    duration: number,
    pullStrength = 0,
    accentColor = '#fb923c'
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.napalmGeo, mat);
    mesh.position.set(x, 0.09, z);
    mesh.scale.set(radius, 1, radius);
    this.entitiesRoot.add(mesh);

    this.napalmZones.push({
      x,
      z,
      radius,
      dps,
      timer: duration,
      tickAccum: 0,
      pullStrength,
      accentColor,
      mesh,
    });
  }

  private updateNapalmZones(dt: number): void {
    for (let i = this.napalmZones.length - 1; i >= 0; i--) {
      const zone = this.napalmZones[i];
      zone.timer -= dt;
      zone.tickAccum += dt;

      const mat = zone.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.min(0.38, zone.timer * 0.12) * (0.85 + 0.15 * Math.sin(this.simTime * 14));

      // Singularity vortex inward pull
      if (zone.pullStrength && zone.pullStrength > 0) {
        const pullRange = zone.radius * 1.25;
        for (const enemy of this.enemies) {
          if (enemy.hp <= 0) continue;
          const d = dist2D(zone.x, zone.z, enemy.x, enemy.z);
          if (d > 0.6 && d <= pullRange) {
            const strength = ENEMIES[enemy.enemyId].isBoss
              ? zone.pullStrength * 0.35
              : zone.pullStrength;
            enemy.x = clamp(
              enemy.x + ((zone.x - enemy.x) / d) * strength * dt,
              -ARENA_PLAYABLE_LIMIT,
              ARENA_PLAYABLE_LIMIT
            );
            enemy.z = clamp(
              enemy.z + ((zone.z - enemy.z) / d) * strength * dt,
              -ARENA_PLAYABLE_LIMIT,
              ARENA_PLAYABLE_LIMIT
            );
          }
        }
      }

      if (zone.tickAccum >= 0.4) {
        zone.tickAccum -= 0.4;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const enemy = this.enemies[j];
          if (!enemy || enemy.hp <= 0) continue;
          if (dist2D(zone.x, zone.z, enemy.x, enemy.z) <= zone.radius) {
            this.applyBurnToEnemy(enemy, zone.dps, 2.0);
            this.damageEnemy(
              enemy,
              zone.dps * 0.4,
              zone.pullStrength ? 'player' : 'tower',
              false,
              undefined,
              zone.accentColor ?? '#fb923c'
            );
          }
        }
      }

      if (zone.timer <= 0) {
        this.entitiesRoot.remove(zone.mesh);
        mat.dispose();
        this.napalmZones.splice(i, 1);
      }
    }
  }

  // ==========================================================================
  // V5 Titan-X & Valkyrie-9 Unique Q/E Skills, Back-Unit Perks & Gear Drops
  // ==========================================================================

  private executeTitanSeismicHammer(): void {
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;
    this.orbitalCooldownRemaining = stats.orbitalCooldown;

    const slamX = this.playerX;
    const slamZ = this.playerZ;
    const slamRadius = 10.0;
    const slamDmg = stats.orbitalDamage * 0.95;
    const hasSiphonShred = (stats.flags['titan_q_siphon_shred'] ?? 0) > 0;
    const hasAftershock = (stats.flags['titan_q_aftershock'] ?? 0) > 0;

    const killsBefore = this.runStats.enemiesKilled;
    let hitCount = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!enemy || enemy.hp <= 0) continue;
      if (dist2D(slamX, slamZ, enemy.x, enemy.z) <= slamRadius + ENEMIES[enemy.enemyId].collisionRadius) {
        hitCount += 1;
        enemy.stunTimer = Math.max(enemy.stunTimer, 1.8);
        enemy.freezeTimer = Math.max(enemy.freezeTimer, 1.8);
        if (hasSiphonShred) {
          enemy.tempArmorShred = Math.max(enemy.tempArmorShred, 0.25);
          enemy.tempArmorShredTimer = Math.max(enemy.tempArmorShredTimer, 5.0);
        }
        this.damageEnemy(enemy, slamDmg, 'player', true, undefined, '#f97316');
      }
    }

    if (hasSiphonShred && hitCount > 0) {
      const shieldGain = hitCount * 8;
      this.playerShield = Math.min(this.playerMaxShield, this.playerShield + shieldGain);
      this.spawnFloatingText(slamX, 2.9, slamZ, `+${shieldGain} 护盾虹吸`, '#38bdf8', 1.1);
    }

    this.lastOrbitalStrikeKills = this.runStats.enemiesKilled - killsBefore;
    if (this.lastOrbitalStrikeKills >= 5) {
      this.tryUnlockAchievement('ach_orbital_wipe');
    }

    if (hasAftershock) {
      this.pendingTitanAftershocks.push({
        x: slamX,
        z: slamZ,
        radius: 13.0,
        damage: slamDmg * 0.6,
        burnDps: Math.max(25, pCfg.orbitalBurnDps + stats.burnDpsBonus),
        timer: 0.65,
      });
    }

    audioEngine.playExplosion(true);
    this.addCameraShake(1.25);
    this.triggerHitStop(0.035);
    this.vfx.spawnShockwave(new THREE.Vector3(slamX, 0.25, slamZ), slamRadius, '#ef4444', 0.65);
    this.vfx.spawnShockwave(new THREE.Vector3(slamX, 0.35, slamZ), slamRadius * 0.72, '#f59e0b', 0.48);
    this.vfx.spawnExplosion(new THREE.Vector3(slamX, 0.7, slamZ), slamRadius * 0.65, '#f97316');
    this.spawnFloatingText(slamX, 2.7, slamZ, '震地磁暴重锤!', '#ef4444', 1.3);
    this.broadcastSnapshot();
  }

  private updatePendingTitanAftershocks(dt: number): void {
    for (let i = this.pendingTitanAftershocks.length - 1; i >= 0; i--) {
      const shock = this.pendingTitanAftershocks[i];
      shock.timer -= dt;
      if (shock.timer > 0) continue;

      this.pendingTitanAftershocks.splice(i, 1);
      const stats = this.upgradeSystem.getStats();
      const hasSiphonShred = (stats.flags['titan_q_siphon_shred'] ?? 0) > 0;
      let hitCount = 0;

      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const enemy = this.enemies[j];
        if (!enemy || enemy.hp <= 0) continue;
        if (dist2D(shock.x, shock.z, enemy.x, enemy.z) <= shock.radius + ENEMIES[enemy.enemyId].collisionRadius) {
          hitCount += 1;
          this.applyBurnToEnemy(enemy, shock.burnDps, 3.5);
          if (hasSiphonShred) {
            enemy.tempArmorShred = Math.max(enemy.tempArmorShred, 0.25);
            enemy.tempArmorShredTimer = Math.max(enemy.tempArmorShredTimer, 5.0);
          }
          this.damageEnemy(enemy, shock.damage, 'player', false, undefined, '#f59e0b');
        }
      }

      if (hasSiphonShred && hitCount > 0) {
        this.playerShield = Math.min(this.playerMaxShield, this.playerShield + hitCount * 8);
      }

      audioEngine.playExplosion(true);
      this.addCameraShake(0.85);
      this.vfx.spawnShockwave(new THREE.Vector3(shock.x, 0.22, shock.z), shock.radius, '#f97316', 0.68);
      this.vfx.spawnShockwave(new THREE.Vector3(shock.x, 0.3, shock.z), shock.radius * 0.78, '#fde047', 0.5);
      this.spawnFloatingText(shock.x, 2.6, shock.z, '熔岩余震波!', '#fb923c', 1.2);
    }
  }

  private executeTitanFortressDome(): void {
    const stats = this.upgradeSystem.getStats();
    this.overclockCooldownRemaining = stats.overclockCooldown;
    this.titanDomeTimer = 5.5;
    this.titanDomeThornsAccum = 0;
    this.titanDomeMesh.visible = true;
    this.titanDomeMesh.position.set(this.playerX, 0.6, this.playerZ);

    const repairRadius = 11.0;
    let repairedCount = 0;
    for (const tower of this.towers) {
      if (dist2D(this.playerX, this.playerZ, tower.x, tower.z) <= repairRadius) {
        const heal = Math.round(tower.maxHp * 0.12);
        tower.hp = Math.min(tower.maxHp, tower.hp + heal);
        tower.rig.setHealthRatio(tower.hp / Math.max(1, tower.maxHp));
        repairedCount += 1;
      }
    }

    audioEngine.playOverclock();
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.25, this.playerZ), 7.5, '#38bdf8', 0.6);
    this.vfx.spawnBurst(new THREE.Vector3(this.playerX, 1.3, this.playerZ), '#38bdf8', 18, 9, 0.24);
    this.spawnFloatingText(
      this.playerX,
      2.8,
      this.playerZ,
      repairedCount > 0 ? `铁壁能量穹顶! (${repairedCount}座加固)` : '铁壁能量穹顶!',
      '#38bdf8',
      1.25
    );
    this.broadcastSnapshot();
  }

  private executeValkyriePhotonBarrage(): void {
    const stats = this.upgradeSystem.getStats();
    this.orbitalCooldownRemaining = stats.orbitalCooldown;

    const hasBarrage16 = (stats.flags['valkyrie_q_barrage16'] ?? 0) > 0;
    const hasCritArc = (stats.flags['valkyrie_q_crit_arc'] ?? 0) > 0;
    const spearCount = hasBarrage16 ? 16 : 10;
    const range = 28.0;

    // Collect nearest alive enemies/bosses within 28m
    const candidates: Array<{ enemy: EnemyEntity; distSq: number }> = [];
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.isGuardian && !enemy.guardianAggro) continue;
      const dSq = distSq2D(this.playerX, this.playerZ, enemy.x, enemy.z);
      if (dSq <= range * range) {
        candidates.push({ enemy, distSq: dSq });
      }
    }
    candidates.sort((a, b) => {
      const aBoss = ENEMIES[a.enemy.enemyId].isBoss ? 0 : 1;
      const bBoss = ENEMIES[b.enemy.enemyId].isBoss ? 0 : 1;
      if (aBoss !== bBoss) return aBoss - bBoss;
      return a.distSq - b.distSq;
    });

    const baseSpearDmg = stats.orbitalDamage * 0.24 + stats.playerDamage * 1.1;
    const killsBefore = this.runStats.enemiesKilled;

    audioEngine.playTeslaZap();
    audioEngine.playOverclock();
    this.addCameraShake(0.55);
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.3, this.playerZ), 6.5, '#a855f7', 0.45);
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.35, this.playerZ), 4.5, '#22d3ee', 0.38);

    if (candidates.length === 0) {
      // Dramatic radial photon fan even if no enemy is in range
      for (let i = 0; i < spearCount; i++) {
        const ang = (i / spearCount) * Math.PI * 2 + this.playerAimAngle;
        const from = new THREE.Vector3(this.playerX, 1.5, this.playerZ);
        const to = new THREE.Vector3(
          this.playerX + Math.sin(ang) * 14,
          1.2,
          this.playerZ + Math.cos(ang) * 14
        );
        this.vfx.spawnTracer(from, to, i % 2 === 0 ? '#a855f7' : '#22d3ee', 0.13);
      }
    } else {
      for (let i = 0; i < spearCount; i++) {
        let target: EnemyEntity | null = null;
        for (let offset = 0; offset < candidates.length; offset++) {
          const cand = candidates[(i + offset) % candidates.length].enemy;
          if (cand.hp > 0) {
            target = cand;
            break;
          }
        }
        if (!target) break;

        const wingAngle = (i / spearCount) * Math.PI * 2;
        const from = new THREE.Vector3(
          this.playerX + Math.cos(wingAngle) * 1.0,
          1.7 + (i % 3) * 0.22,
          this.playerZ + Math.sin(wingAngle) * 1.0
        );
        const targetPos = new THREE.Vector3(target.x, target.y + 0.9, target.z);
        const color = i % 2 === 0 ? '#a855f7' : '#22d3ee';
        this.vfx.spawnTracer(from, targetPos, color, 0.14);
        this.vfx.spawnBurst(targetPos, color, 5, 7, 0.18);

        const isCrit = Math.random() < Math.min(0.95, stats.playerCritChance + 0.15);
        const dmg = baseSpearDmg * (isCrit ? stats.playerCritMult : 1.0);
        const hitX = target.x;
        const hitZ = target.z;
        const hitUid = target.uid;

        this.damageEnemy(target, dmg, 'player', isCrit, undefined, '#c084fc', false, 0.25);

        // Lv.4 Barrage16: spears pierce to 1 adjacent enemy within 3m
        if (hasBarrage16) {
          for (const other of this.enemies) {
            if (other.uid !== hitUid && other.hp > 0 && dist2D(hitX, hitZ, other.x, other.z) <= 3.0) {
              this.damageEnemy(other, dmg * 0.5, 'player', false, undefined, '#22d3ee', false, 0.25);
              break;
            }
          }
        }

        // Lv.7 Crit Arc: crits chain lightning to 2 nearby enemies
        if (hasCritArc && isCrit) {
          this.triggerValkyrieCritArc(target, dmg * 0.45);
        }
      }
    }

    this.lastOrbitalStrikeKills = this.runStats.enemiesKilled - killsBefore;
    if (this.lastOrbitalStrikeKills >= 5) {
      this.tryUnlockAchievement('ach_orbital_wipe');
    }

    this.spawnFloatingText(
      this.playerX,
      2.8,
      this.playerZ,
      `光子刃风暴! (${spearCount}矛)`,
      '#c084fc',
      1.3
    );
    this.broadcastSnapshot();
  }

  private triggerValkyrieCritArc(originEnemy: EnemyEntity, arcDamage: number): void {
    const visited = new Set<number>([originEnemy.uid]);
    let prevPos = new THREE.Vector3(originEnemy.x, originEnemy.y + 0.9, originEnemy.z);
    let refX = originEnemy.x;
    let refZ = originEnemy.z;

    for (let hop = 0; hop < 2; hop++) {
      let next: EnemyEntity | null = null;
      let bestSq = 9.0 * 9.0;
      for (const cand of this.enemies) {
        if (visited.has(cand.uid) || cand.hp <= 0) continue;
        const dSq = distSq2D(refX, refZ, cand.x, cand.z);
        if (dSq < bestSq) {
          bestSq = dSq;
          next = cand;
        }
      }
      if (!next) break;
      visited.add(next.uid);
      const nextPos = new THREE.Vector3(next.x, next.y + 0.9, next.z);
      this.vfx.spawnLightning(prevPos, nextPos, '#22d3ee');
      refX = next.x;
      refZ = next.z;
      prevPos = nextPos;
      this.damageEnemy(next, arcDamage, 'player', false, undefined, '#22d3ee');
    }
  }

  private executeValkyrieQuantumOverdrive(): void {
    const stats = this.upgradeSystem.getStats();
    this.overclockCooldownRemaining = stats.overclockCooldown;
    this.valkyrieOverdriveTimer = 6.0;
    this.dashCooldownRemaining = 0;

    audioEngine.playOverclock();
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.25, this.playerZ), 7.0, '#a855f7', 0.55);
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.3, this.playerZ), 4.8, '#22d3ee', 0.42);
    this.vfx.spawnBurst(new THREE.Vector3(this.playerX, 1.3, this.playerZ), '#c084fc', 20, 10, 0.24);
    this.spawnFloatingText(
      this.playerX,
      2.8,
      this.playerZ,
      '量子超频幻影! (6s)',
      '#c084fc',
      1.3
    );
    this.broadcastSnapshot();
  }

  private executeSolarisSolarLance(): void {
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;
    this.orbitalCooldownRemaining = stats.orbitalCooldown;

    const hasTriPrism = (stats.flags['solaris_q_tri_prism'] ?? 0) > 0;
    const beamOffsets = hasTriPrism ? [0, (24 * Math.PI) / 180, (-24 * Math.PI) / 180] : [0];
    const lanceLength = 26.0;
    const halfWidth = 1.3; // 2.6m total beam width
    const lanceDmg = stats.orbitalDamage * 1.05;
    const burnDps = Math.max(28, pCfg.orbitalBurnDps + stats.burnDpsBonus);

    this.survivorRig.group.updateMatrixWorld(true);
    this.survivorRig.muzzleAnchor.getWorldPosition(TEMP_VEC3);
    const originX = this.playerX;
    const originY = Math.max(1.25, TEMP_VEC3.y);
    const originZ = this.playerZ;

    audioEngine.playSolarLance();
    this.addCameraShake(1.1);
    this.triggerHitStop(0.032);
    this.vfx.spawnShockwave(new THREE.Vector3(originX, 0.3, originZ), 5.8, '#facc15', 0.5);
    this.vfx.spawnBurst(new THREE.Vector3(originX, originY, originZ), '#fde047', 16, 10, 0.24);

    const killsBefore = this.runStats.enemiesKilled;
    const hitUids = new Set<number>();

    for (const offsetRad of beamOffsets) {
      const ang = this.playerAimAngle + offsetRad;
      const dirX = Math.sin(ang);
      const dirZ = Math.cos(ang);
      const endX = originX + dirX * lanceLength;
      const endZ = originZ + dirZ * lanceLength;

      const fromVec = new THREE.Vector3(originX + dirX * 0.8, originY, originZ + dirZ * 0.8);
      const toVec = new THREE.Vector3(endX, 1.05, endZ);
      this.vfx.spawnTracer(fromVec, toVec, '#facc15', 0.58);
      this.vfx.spawnTracer(fromVec, toVec, '#fef08a', 0.28);
      this.vfx.spawnTracer(fromVec, toVec, '#38bdf8', 0.16);

      // Periodic impact bursts along the lance path
      for (let d = 5; d <= lanceLength; d += 7) {
        const bx = originX + dirX * d;
        const bz = originZ + dirZ * d;
        this.vfx.spawnBurst(new THREE.Vector3(bx, 1.0, bz), '#fde047', 6, 8, 0.2);
      }

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        if (!enemy || enemy.hp <= 0 || hitUids.has(enemy.uid)) continue;
        const hitThreshold = halfWidth + ENEMIES[enemy.enemyId].collisionRadius;
        if (
          this.pointNearSegment2D(enemy.x, enemy.z, originX, originZ, endX, endZ, hitThreshold)
        ) {
          hitUids.add(enemy.uid);
          this.applyBurnToEnemy(enemy, burnDps, pCfg.orbitalBurnDurationSec);
          this.vfx.spawnBurst(
            new THREE.Vector3(enemy.x, enemy.y + 1.0, enemy.z),
            '#facc15',
            8,
            9,
            0.22
          );
          this.damageEnemy(enemy, lanceDmg, 'player', true, undefined, '#facc15', false, 0.35);
        }
      }
    }

    this.lastOrbitalStrikeKills = this.runStats.enemiesKilled - killsBefore;
    if (this.lastOrbitalStrikeKills >= 5) {
      this.tryUnlockAchievement('ach_orbital_wipe');
    }

    this.spawnFloatingText(
      originX,
      2.3,
      originZ,
      hasTriPrism ? '三棱恒星交叉光矛!' : '星穹轨道光矛!',
      '#facc15',
      1.35
    );
    this.broadcastSnapshot();
  }

  private executeSolarisDysonMatrix(): void {
    const stats = this.upgradeSystem.getStats();
    this.overclockCooldownRemaining = stats.overclockCooldown;

    this.solarisMatrixTimer = 10.0;
    this.solarisMatrixX = this.playerX;
    this.solarisMatrixZ = this.playerZ;
    this.solarisMatrixPulseAccum = 0;
    this.solarisMatrixMidNovaFired = false;
    this.usedSolarisMatrixThisRun = true;

    this.solarisMatrixGroup.position.set(this.solarisMatrixX, 0, this.solarisMatrixZ);
    this.solarisMatrixGroup.visible = true;
    this.solarisMatrixFieldMat.uniforms.uOpacity.value = 0.86;

    this.recomputePowerGrid();
    audioEngine.playDysonMatrix();
    this.addCameraShake(0.55);
    this.vfx.spawnLevelUpPillar(new THREE.Vector3(this.solarisMatrixX, 0, this.solarisMatrixZ));
    this.vfx.spawnShockwave(
      new THREE.Vector3(this.solarisMatrixX, 0.25, this.solarisMatrixZ),
      14.0,
      '#facc15',
      0.72
    );
    this.vfx.spawnShockwave(
      new THREE.Vector3(this.solarisMatrixX, 0.32, this.solarisMatrixZ),
      9.0,
      '#38bdf8',
      0.52
    );
    this.vfx.spawnBurst(
      new THREE.Vector3(this.solarisMatrixX, 1.5, this.solarisMatrixZ),
      '#fde047',
      22,
      10,
      0.26
    );
    this.spawnFloatingText(
      this.solarisMatrixX,
      4.5,
      this.solarisMatrixZ,
      '戴森聚变矩阵! (+40 MW)',
      '#fde047',
      1.35
    );

    // Lv.7 EVO II (solaris_e_solar_nova): immediately drop 2 golden Orbital Solar Flare Novas onto strongest enemies
    if ((stats.flags['solaris_e_solar_nova'] ?? 0) > 0) {
      this.dropSolarFlaresOnStrongest(2, stats.orbitalDamage * 0.55, 6.2, '星穹耀斑新星!');
    }

    this.broadcastSnapshot();
  }

  private triggerGoldenSolarFlareAt(
    x: number,
    z: number,
    damage: number,
    radius: number,
    label?: string
  ): void {
    const stats = this.upgradeSystem.getStats();
    const burnDps = Math.max(24, GAME_CONSTANTS.player.orbitalBurnDps + stats.burnDpsBonus);
    const groundPos = new THREE.Vector3(x, 0.25, z);
    this.vfx.spawnTracer(new THREE.Vector3(x, 30, z), new THREE.Vector3(x, 0.3, z), '#facc15', 0.48);
    this.vfx.spawnTracer(new THREE.Vector3(x, 30, z), new THREE.Vector3(x, 0.3, z), '#fef08a', 0.22);
    this.vfx.spawnExplosion(new THREE.Vector3(x, 0.6, z), radius * 0.85, '#facc15');
    this.vfx.spawnShockwave(groundPos, radius, '#fde047', 0.62);
    audioEngine.playOrbitalStrike();
    this.addCameraShake(0.65);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!enemy || enemy.hp <= 0) continue;
      if (dist2D(x, z, enemy.x, enemy.z) <= radius + ENEMIES[enemy.enemyId].collisionRadius) {
        this.applyBurnToEnemy(enemy, burnDps, 3.5);
        this.damageEnemy(enemy, damage, 'player', true, undefined, '#facc15');
      }
    }
    if (label) {
      this.spawnFloatingText(x, 2.8, z, label, '#facc15', 1.2);
    }
  }

  private dropSolarFlaresOnStrongest(
    count: number,
    damage: number,
    radius: number,
    label?: string
  ): void {
    const candidates = this.enemies
      .filter((e) => e.hp > 0 && (!e.isGuardian || e.guardianAggro))
      .sort((a, b) => {
        const aScore = a.hp + a.shield + (ENEMIES[a.enemyId].isBoss ? 100000 : 0);
        const bScore = b.hp + b.shield + (ENEMIES[b.enemyId].isBoss ? 100000 : 0);
        return bScore - aScore;
      });
    if (candidates.length === 0) return;

    const picks = Math.min(count, candidates.length);
    const coords: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < picks; i++) {
      coords.push({ x: candidates[i].x, z: candidates[i].z });
    }
    for (let i = 0; i < coords.length; i++) {
      this.triggerGoldenSolarFlareAt(coords[i].x, coords[i].z, damage, radius, i === 0 ? label : undefined);
    }
  }

  private updateMechSkillsAndBackUnitPerks(dt: number): void {
    const stats = this.upgradeSystem.getStats();

    // 1. Valkyrie-9 Quantum Overdrive Timer
    if (this.valkyrieOverdriveTimer > 0) {
      this.valkyrieOverdriveTimer = Math.max(0, this.valkyrieOverdriveTimer - dt);
    }

    // 1b. Solaris-0 Dyson Matrix 3D Resonator Pylon Active Loop
    if (this.solarisMatrixTimer > 0) {
      this.solarisMatrixTimer = Math.max(0, this.solarisMatrixTimer - dt);
      const fade = this.solarisMatrixTimer < 0.8 ? this.solarisMatrixTimer / 0.8 : 1.0;

      // Animate obelisk gyroscopic rings, crystal crown & pulsing aura
      this.solarisMatrixRingA.rotation.x = this.simTime * 1.4;
      this.solarisMatrixRingA.rotation.y = this.simTime * 1.8;
      this.solarisMatrixRingB.rotation.x = -this.simTime * 1.1;
      this.solarisMatrixRingB.rotation.z = this.simTime * 1.5;
      this.solarisMatrixCrystal.rotation.y = this.simTime * 2.4;
      this.solarisMatrixCrystal.position.y = 5.1 + Math.sin(this.simTime * 3.6) * 0.22;
      const pulseWave = 0.85 + 0.15 * Math.sin(this.simTime * 6.0);
      this.solarisMatrixFieldMat.uniforms.uTime.value = this.simTime * 1.15;
      this.solarisMatrixFieldMat.uniforms.uOpacity.value = 0.86 * fade * pulseWave;

      // Supercharge & repair all towers within 16m
      for (const tower of this.towers) {
        if (dist2D(this.solarisMatrixX, this.solarisMatrixZ, tower.x, tower.z) <= 16.0) {
          tower.overclockTimer = Math.max(tower.overclockTimer, 1.5);
          if (tower.hp < tower.maxHp) {
            tower.hp = Math.min(tower.maxHp, tower.hp + 12.0 * dt);
            tower.rig.setHealthRatio(tower.hp / Math.max(1, tower.maxHp));
          }
        }
      }

      // Heal Ark Beacon +10 HP/s
      if (this.beaconHp > 0 && this.beaconHp < this.beaconMaxHp) {
        this.beaconHp = Math.min(this.beaconMaxHp, this.beaconHp + 10.0 * dt);
      }

      // Pulse solar AoE damage (radius 12m, dmg = stats.playerDamage * 1.25) every 1.6s
      this.solarisMatrixPulseAccum += dt;
      if (this.solarisMatrixPulseAccum >= 1.6) {
        this.solarisMatrixPulseAccum -= 1.6;
        const pulseDmg = Math.round(stats.playerDamage * 1.25);
        this.vfx.spawnShockwave(
          new THREE.Vector3(this.solarisMatrixX, 0.25, this.solarisMatrixZ),
          12.0,
          '#facc15',
          0.56
        );
        audioEngine.playTurretShot('solar_collector');
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const enemy = this.enemies[i];
          if (!enemy || enemy.hp <= 0) continue;
          if (
            dist2D(this.solarisMatrixX, this.solarisMatrixZ, enemy.x, enemy.z) <=
            12.0 + ENEMIES[enemy.enemyId].collisionRadius
          ) {
            this.applyBurnToEnemy(enemy, Math.max(18, stats.burnDpsBonus), 2.5);
            this.damageEnemy(enemy, pulseDmg, 'player', false, undefined, '#facc15');
          }
        }
      }

      // Lv.7 EVO II (solaris_e_solar_nova): mid-duration (5s remaining) 2 Solar Flare Novas
      if (
        !this.solarisMatrixMidNovaFired &&
        this.solarisMatrixTimer <= 5.0 &&
        (stats.flags['solaris_e_solar_nova'] ?? 0) > 0
      ) {
        this.solarisMatrixMidNovaFired = true;
        this.dropSolarFlaresOnStrongest(2, stats.orbitalDamage * 0.55, 6.2, '星穹耀斑新星!');
      }

      if (this.solarisMatrixTimer <= 0) {
        this.solarisMatrixGroup.visible = false;
        this.recomputePowerGrid();
      }
    }

    // 1c. Titan Bastion 2pc/4pc Set Bonus: Night-phase Beacon auto-regeneration
    const nightBeaconRegen = stats.flags['set_titan_beacon_night_regen'] ?? 0;
    if (
      this.phase === 'night' &&
      nightBeaconRegen > 0 &&
      this.beaconHp > 0 &&
      this.beaconHp < this.beaconMaxHp
    ) {
      this.beaconHp = Math.min(this.beaconMaxHp, this.beaconHp + nightBeaconRegen * dt);
    }

    // 1d. Dyson Sovereign 4pc Set Bonus: Auto Orbital Solar Flare every 12s during active combat
    if ((stats.flags['set_dyson_auto_flare'] ?? 0) > 0) {
      const hasCombatEnemy = this.enemies.some((e) => e.hp > 0 && (!e.isGuardian || e.guardianAggro));
      if (hasCombatEnemy) {
        this.dysonAutoFlareTimer -= dt;
        if (this.dysonAutoFlareTimer <= 0) {
          this.dysonAutoFlareTimer = 12.0;
          this.dropSolarFlaresOnStrongest(1, stats.orbitalDamage * 0.55, 6.5, '戴森星穹耀斑!');
        }
      }
    }

    // 1e. Back-Unit Flag: Orbital Array Laser (every 3.2s within 24m, vertical armor-piercing laser)
    if ((stats.flags['gear_orbital_array_laser'] ?? 0) > 0) {
      this.orbitalArrayTimer -= dt;
      if (this.orbitalArrayTimer <= 0) {
        let bestTarget: EnemyEntity | null = null;
        let bestScore = -1;
        const maxSq = 24 * 24;
        for (const e of this.enemies) {
          if (e.hp <= 0 || (e.isGuardian && !e.guardianAggro)) continue;
          if (distSq2D(this.playerX, this.playerZ, e.x, e.z) > maxSq) continue;
          const score = e.hp + e.shield + (ENEMIES[e.enemyId].isBoss ? 100000 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestTarget = e;
          }
        }
        if (bestTarget) {
          this.orbitalArrayTimer = 3.2;
          const tx = bestTarget.x;
          const ty = bestTarget.y;
          const tz = bestTarget.z;
          const laserDmg = Math.round(stats.playerDamage * 2.2);
          this.vfx.spawnTracer(
            new THREE.Vector3(tx, 28, tz),
            new THREE.Vector3(tx, ty + 0.5, tz),
            '#e879f9',
            0.34
          );
          this.vfx.spawnTracer(
            new THREE.Vector3(tx, 28, tz),
            new THREE.Vector3(tx, ty + 0.5, tz),
            '#facc15',
            0.16
          );
          this.vfx.spawnShockwave(new THREE.Vector3(tx, 0.25, tz), 3.4, '#e879f9', 0.42);
          this.vfx.spawnBurst(new THREE.Vector3(tx, ty + 0.9, tz), '#facc15', 10, 8, 0.2);
          audioEngine.playRailgunShot();
          this.damageEnemy(bestTarget, laserDmg, 'player', false, undefined, '#e879f9', false, 1.0);
        } else {
          this.orbitalArrayTimer = 0.35;
        }
      }
    }

    // 2. Titan-X Fortress Dome Active Loop
    if (this.titanDomeTimer > 0) {
      this.titanDomeTimer = Math.max(0, this.titanDomeTimer - dt);
      this.titanDomeMesh.visible = true;
      this.titanDomeMesh.position.set(this.playerX, 0.6, this.playerZ);

      const domeMat = this.titanDomeMesh.material as THREE.ShaderMaterial;
      if (domeMat.uniforms['uTime']) {
        domeMat.uniforms['uTime'].value = this.simTime;
      }
      if (domeMat.uniforms['uOpacity']) {
        domeMat.uniforms['uOpacity'].value =
          this.titanDomeTimer < 0.8 ? 0.34 * (this.titanDomeTimer / 0.8) : 0.34;
      }

      // Continuous shield regeneration (+25/s)
      if (this.playerMaxShield > 0) {
        this.playerShield = Math.min(this.playerMaxShield, this.playerShield + 25 * dt);
      }

      // Lv.4 Titan-X Evolution: Thorns Field zaps all enemies within 7.5m every 0.6s
      if ((stats.flags['titan_e_thorns_field'] ?? 0) > 0) {
        this.titanDomeThornsAccum += dt;
        if (this.titanDomeThornsAccum >= 0.6) {
          this.titanDomeThornsAccum -= 0.6;
          const zapDmg = Math.round(stats.playerDamage * 1.15 + stats.wallThornsBonus);
          let zappedAny = false;
          const domeOrigin = new THREE.Vector3(this.playerX, 1.4, this.playerZ);
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const enemy = this.enemies[i];
            if (!enemy || enemy.hp <= 0) continue;
            if (dist2D(this.playerX, this.playerZ, enemy.x, enemy.z) <= 7.5) {
              zappedAny = true;
              this.vfx.spawnLightning(
                domeOrigin,
                new THREE.Vector3(enemy.x, enemy.y + 0.9, enemy.z),
                '#38bdf8'
              );
              this.damageEnemy(enemy, zapDmg, 'player', false, undefined, '#38bdf8');
            }
          }
          if (zappedAny) {
            audioEngine.playTeslaZap();
          }
        }
      }

      if (this.titanDomeTimer <= 0) {
        this.titanDomeMesh.visible = false;
      }
    }

    // 3. Back-Unit Passive Combat Perks
    if (this.equippedBackUnit === 'gear_b_funnel_bits') {
      this.funnelBitsTimer -= dt;
      if (this.funnelBitsTimer <= 0) {
        const targets: Array<{ enemy: EnemyEntity; distSq: number }> = [];
        for (const e of this.enemies) {
          if (e.hp <= 0 || (e.isGuardian && !e.guardianAggro)) continue;
          const dSq = distSq2D(this.playerX, this.playerZ, e.x, e.z);
          if (dSq <= 20 * 20) {
            targets.push({ enemy: e, distSq: dSq });
          }
        }
        if (targets.length > 0) {
          this.funnelBitsTimer = 1.1;
          targets.sort((a, b) => a.distSq - b.distSq);
          const dartDmg = Math.round(stats.playerDamage * 0.72);
          const rightX = Math.cos(this.playerAimAngle);
          const rightZ = -Math.sin(this.playerAimAngle);
          for (let k = 0; k < 2; k++) {
            const target = targets[k % targets.length].enemy;
            if (target.hp <= 0) continue;
            const side = k === 0 ? -1.15 : 1.15;
            const from = new THREE.Vector3(
              this.playerX + rightX * side,
              2.1,
              this.playerZ + rightZ * side
            );
            const to = new THREE.Vector3(target.x, target.y + 0.85, target.z);
            this.vfx.spawnTracer(from, to, '#22d3ee', 0.085);
            this.vfx.spawnBurst(to, '#38bdf8', 4, 6, 0.14);
            this.damageEnemy(target, dartDmg, 'player', false, undefined, '#22d3ee');
          }
          audioEngine.playTurretShot('pulse_turret');
        } else {
          this.funnelBitsTimer = 0.25;
        }
      }
    } else if (this.equippedBackUnit === 'gear_b_missile_pod') {
      this.missilePodTimer -= dt;
      if (this.missilePodTimer <= 0) {
        let bestTarget: EnemyEntity | null = null;
        let bestSq = 26 * 26;
        for (const e of this.enemies) {
          if (e.hp <= 0 || (e.isGuardian && !e.guardianAggro)) continue;
          const dSq = distSq2D(this.playerX, this.playerZ, e.x, e.z);
          if (dSq < bestSq) {
            bestSq = dSq;
            bestTarget = e;
          }
        }
        if (bestTarget) {
          this.missilePodTimer = 3.8;
          const tx = bestTarget.x;
          const tz = bestTarget.z;
          const splashR = 4.2;
          const missileDmg = Math.round(stats.playerDamage * 2.4);
          this.vfx.spawnTracer(
            new THREE.Vector3(this.playerX, 2.25, this.playerZ),
            new THREE.Vector3(tx, 0.6, tz),
            '#fb923c',
            0.16
          );
          this.vfx.spawnExplosion(new THREE.Vector3(tx, 0.45, tz), splashR, '#fb923c');
          audioEngine.playExplosion(false);
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const enemy = this.enemies[i];
            if (!enemy || enemy.hp <= 0) continue;
            if (dist2D(tx, tz, enemy.x, enemy.z) <= splashR + ENEMIES[enemy.enemyId].collisionRadius) {
              this.damageEnemy(enemy, missileDmg, 'player', false, undefined, '#fb923c');
            }
          }
        } else {
          this.missilePodTimer = 0.35;
        }
      }
    } else if (this.equippedBackUnit === 'gear_b_dyson_halo') {
      // Passively repairs towers within 12m of the Mech (+4 HP/s)
      for (const tower of this.towers) {
        if (tower.hp >= tower.maxHp) continue;
        if (dist2D(this.playerX, this.playerZ, tower.x, tower.z) <= 12.0) {
          tower.hp = Math.min(tower.maxHp, tower.hp + 4.0 * dt);
          tower.rig.setHealthRatio(tower.hp / Math.max(1, tower.maxHp));
        }
      }
    }
  }

  private rollAndGrantWaveGearDrop(clearedWave: number): GearConfig | null {
    const owned = metaStore.getProfile().ownedEquipmentIds;
    const gear = rollWaveGearDrop(clearedWave, owned);
    if (gear) {
      metaStore.grantEquipment(gear.id);
      this.activeGearDropToast = gear;
      this.gearDropToastTimer = 9.0;
      audioEngine.playRelayCaptured();
      this.vfx.spawnBurst(
        new THREE.Vector3(this.playerX, 1.5, this.playerZ),
        gear.accentColor,
        18,
        8,
        0.26
      );
      this.spawnFloatingText(
        this.playerX,
        3.3,
        this.playerZ,
        `获得装备：${gear.name}!`,
        '#fde047',
        1.35
      );
      return gear;
    }

    // Fallback rare reward when all 16 equipment pieces are already owned
    this.scrap += 60;
    this.crystal += 18;
    this.runStats.scrapHarvested += 60;
    this.runStats.crystalHarvested += 18;
    this.runStats.chronoShardsEarned += 15;
    audioEngine.playRelayCaptured();
    this.spawnFloatingText(
      this.playerX,
      3.3,
      this.playerZ,
      '全装精通奖励! +60废料 +18晶核 +15碎片',
      '#fde047',
      1.3
    );
    return null;
  }

  private updateGearDropToast(dt: number): void {
    if (!this.activeGearDropToast) return;
    this.gearDropToastTimer -= dt;
    if (this.gearDropToastTimer <= 0) {
      this.activeGearDropToast = null;
      this.gearDropToastTimer = 0;
    }
  }

  private updateArkAegisSynergy(dt: number): void {
    const stats = this.upgradeSystem.getStats();
    if ((stats.flags['synergy_ark_aegis_evo'] ?? 0) <= 0) return;

    this.arkAegisPulseTimer -= dt;
    if (this.arkAegisPulseTimer > 0) return;
    this.arkAegisPulseTimer = 10.0;

    // Grant 120 overshield to Echo-7 and nearby towers + fire orbital cyan defense beam at strongest enemy
    this.beaconRig.triggerPulse();
    this.vfx.spawnShockwave(new THREE.Vector3(0, 0.3, 0), 22, '#38bdf8', 0.7);
    this.playerShield = Math.min(this.playerMaxShield + 120, this.playerShield + 120);

    for (const tower of this.towers) {
      if (dist2D(0, 0, tower.x, tower.z) <= 26) {
        tower.maxShield = Math.max(tower.maxShield, 120);
        tower.shield = Math.min(tower.maxShield, tower.shield + 120);
      }
    }

    // Fire Beacon defense laser at strongest enemy within 36m
    let strongest: EnemyEntity | null = null;
    let maxHpFound = -1;
    for (const enemy of this.enemies) {
      if (dist2D(0, 0, enemy.x, enemy.z) <= 36 && enemy.hp > maxHpFound) {
        maxHpFound = enemy.hp;
        strongest = enemy;
      }
    }
    if (strongest) {
      const from = new THREE.Vector3(0, 9.5, 0);
      const to = new THREE.Vector3(strongest.x, strongest.y + 0.9, strongest.z);
      this.vfx.spawnTracer(from, to, '#38bdf8', 0.24);
      this.vfx.spawnLightning(from, to, '#7dd3fc');
      this.vfx.spawnExplosion(to, 3.2, '#38bdf8');
      audioEngine.playTeslaZap();
      this.damageEnemy(strongest, 165, 'tower', true, undefined, '#38bdf8');
    }
  }

  // ==========================================================================
  // Base Building & 6 Upgradeable Towers
  // ==========================================================================

  private rebuildBuildPreviewMesh(): void {
    if (this.buildPreview) {
      this.scene.remove(this.buildPreview.group);
      disposeObject3D(this.buildPreview.group);
      this.buildPreview = null;
      this.buildPreviewTowerId = null;
    }

    if (this.buildModeTowerId) {
      const cfg = TOWERS[this.buildModeTowerId];
      const stats = this.upgradeSystem.getStats();
      const effectiveRange =
        cfg.levels[0].range * stats.towerRangeMult * (stats.perTowerRangeMult[this.buildModeTowerId] ?? 1);
      if (this.combatArt) {
        this.buildPreview = this.combatArt.createBuildPreview(this.buildModeTowerId, effectiveRange);
        this.buildPreviewTowerId = this.buildModeTowerId;
        this.lastBuildPreviewSig = '';
        this.scene.add(this.buildPreview.group);
        this.updateBuildPreview();
      }
    } else {
      this.tacticalTelegraph?.setPreviewLinks([]);
      this.buildPreviewHint = null;
      this.lastBuildPreviewSig = '';
    }
  }

  private findNearestExistingPowerSource(
    x: number,
    z: number
  ): { x: number; y: number; z: number } | null {
    const linkRangeSq = POWER_CONSTANTS.powerLinkRange * POWER_CONSTANTS.powerLinkRange;
    const beaconFallbackSq = 28 * 28;
    let bestSrc: { x: number; y: number; z: number } | null = null;
    let bestDistSq = linkRangeSq;

    const beaconDistSq = distSq2D(x, z, 0, 0);
    if (beaconDistSq <= bestDistSq) {
      bestDistSq = beaconDistSq;
      bestSrc = { x: 0, y: 4.2, z: 0 };
    }

    for (const t of this.towers) {
      if (t.towerId !== 'solar_collector') continue;
      const dSq = distSq2D(x, z, t.x, t.z);
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        bestSrc = { x: t.x, y: 2.6, z: t.z };
      }
    }

    for (const relay of this.worldRelays) {
      if (!relay.captured) continue;
      const anchor = relay.rig.getBeamAnchor();
      const dSq = distSq2D(x, z, anchor.x, anchor.z);
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        bestSrc = { x: anchor.x, y: anchor.y, z: anchor.z };
      }
    }

    if (!bestSrc && beaconDistSq <= beaconFallbackSq) {
      bestSrc = { x: 0, y: 4.2, z: 0 };
    }
    return bestSrc;
  }

  private updateBuildPreview(): void {
    if (!this.buildPreview || !this.buildPreviewTowerId) {
      if (this.buildPreviewHint !== null || this.lastBuildPreviewSig !== '') {
        this.tacticalTelegraph?.setPreviewLinks([]);
        this.buildPreviewHint = null;
        this.lastBuildPreviewSig = '';
      }
      return;
    }

    const towerId = this.buildPreviewTowerId;
    const snapped = snapToBuildGrid(
      this.mouseWorld.x,
      this.mouseWorld.z,
      GAME_CONSTANTS.buildTileSize
    );
    this.buildPreview.group.position.set(snapped.x, 0, snapped.z);

    const valid = this.canPlaceTowerAt(towerId, snapped.x, snapped.z);
    this.buildPreview.setValid(valid);

    const lv1 = TOWERS[towerId].levels[0];
    const sig = `${towerId}|${snapped.x}|${snapped.z}|${valid ? 1 : 0}|${this.towers.length}|${this.getCapturedRelayIds().length}|${this.powerProducedMw}|${this.powerConsumedMw}`;
    if (sig !== this.lastBuildPreviewSig) {
      this.lastBuildPreviewSig = sig;
      const previewLinks: SynergyLinkEndpoint[] = [];
      const synergyTagSet = new Set<string>();
      const stats = this.upgradeSystem.getStats();
      const solarOverchargeStacks = this.upgradeSystem.getOwnedStacks('solar_overcharge');

      // 1. Power connectivity preview
      let isPowered = true;
      let powerLabel = '已接入电网';
      const nearestSrc = this.findNearestExistingPowerSource(snapped.x, snapped.z);
      if (towerId === 'solar_collector') {
        isPowered = true;
        powerLabel = `供电节点 +${lv1.powerMw}MW`;
        const src = nearestSrc ?? { x: 0, y: 4.2, z: 0 };
        previewLinks.push({
          fromX: src.x,
          fromY: src.y,
          fromZ: src.z,
          toX: snapped.x,
          toY: 2.3,
          toZ: snapped.z,
          kind: 'power_preview',
        });
      } else if (lv1.powerMw < 0) {
        if (nearestSrc) {
          isPowered = true;
          const projConsumed = this.powerConsumedMw + Math.abs(lv1.powerMw);
          if (this.powerProducedMw >= projConsumed * POWER_CONSTANTS.surplusOverdriveRatio) {
            powerLabel = '超载电网 +15%';
          } else if (this.powerProducedMw >= projConsumed) {
            powerLabel = '已接入电网';
          } else {
            powerLabel = '电网负荷高!';
          }
          previewLinks.push({
            fromX: nearestSrc.x,
            fromY: nearestSrc.y,
            fromZ: nearestSrc.z,
            toX: snapped.x,
            toY: 1.8,
            toZ: snapped.z,
            kind: 'power_preview',
          });
        } else {
          isPowered = false;
          powerLabel = '未供电! 55%射速';
          previewLinks.push({
            fromX: 0,
            fromY: 4.2,
            fromZ: 0,
            toX: snapped.x,
            toY: 1.8,
            toZ: snapped.z,
            kind: 'unpowered_preview',
          });
        }
      } else {
        isPowered = true;
        powerLabel = '无需供电';
      }

      // 2. Synergy zone previews
      if (towerId === 'cryo_pylon') {
        for (const other of this.towers) {
          const dSq = distSq2D(snapped.x, snapped.z, other.x, other.z);
          if (
            (other.towerId === 'arc_tesla' || other.towerId === 'railgun_spire') &&
            dSq <= SYNERGY_BRITTLE_RANGE_SQ
          ) {
            previewLinks.push({
              fromX: snapped.x,
              fromY: 2.0,
              fromZ: snapped.z,
              toX: other.x,
              toY: 2.0,
              toZ: other.z,
              kind: 'brittle',
            });
            synergyTagSet.add('脆裂过载 +35%');
          } else if (other.towerId === 'plasma_mortar' && dSq <= SYNERGY_THERMAL_RANGE_SQ) {
            previewLinks.push({
              fromX: snapped.x,
              fromY: 2.0,
              fromZ: snapped.z,
              toX: other.x,
              toY: 1.9,
              toZ: other.z,
              kind: 'thermal',
            });
            synergyTagSet.add('热能蒸爆 +30%');
          }
        }
      } else if (towerId === 'arc_tesla' || towerId === 'railgun_spire') {
        for (const other of this.towers) {
          if (other.towerId !== 'cryo_pylon') continue;
          if (distSq2D(snapped.x, snapped.z, other.x, other.z) <= SYNERGY_BRITTLE_RANGE_SQ) {
            previewLinks.push({
              fromX: other.x,
              fromY: 2.0,
              fromZ: other.z,
              toX: snapped.x,
              toY: 2.0,
              toZ: snapped.z,
              kind: 'brittle',
            });
            synergyTagSet.add('脆裂过载 +35%');
          }
        }
      } else if (towerId === 'plasma_mortar') {
        for (const other of this.towers) {
          if (other.towerId !== 'cryo_pylon') continue;
          if (distSq2D(snapped.x, snapped.z, other.x, other.z) <= SYNERGY_THERMAL_RANGE_SQ) {
            previewLinks.push({
              fromX: other.x,
              fromY: 2.0,
              fromZ: other.z,
              toX: snapped.x,
              toY: 1.9,
              toZ: snapped.z,
              kind: 'thermal',
            });
            synergyTagSet.add('热能蒸爆 +30%');
          }
        }
      }

      if (towerId === 'solar_collector') {
        const auraRange =
          lv1.range * stats.towerRangeMult * (stats.perTowerRangeMult.solar_collector ?? 1);
        const auraRangeSq = auraRange * auraRange;
        const pct = Math.round(((lv1.auraFireRateBonus ?? 0) + solarOverchargeStacks * 0.08) * 100);
        for (const other of this.towers) {
          if (other.towerId === 'solar_collector' || other.towerId === 'alloy_wall') continue;
          if (distSq2D(snapped.x, snapped.z, other.x, other.z) <= auraRangeSq) {
            previewLinks.push({
              fromX: snapped.x,
              fromY: 2.3,
              fromZ: snapped.z,
              toX: other.x,
              toY: 1.8,
              toZ: other.z,
              kind: 'solar',
            });
            synergyTagSet.add(`日耀增幅 +${pct}%`);
          }
        }
      } else if (towerId !== 'alloy_wall') {
        for (const solar of this.towers) {
          if (solar.towerId !== 'solar_collector') continue;
          const sLv = TOWERS.solar_collector.levels[solar.level - 1];
          const auraRange =
            sLv.range * stats.towerRangeMult * (stats.perTowerRangeMult.solar_collector ?? 1);
          if (distSq2D(solar.x, solar.z, snapped.x, snapped.z) <= auraRange * auraRange) {
            const pct = Math.round(
              ((sLv.auraFireRateBonus ?? 0) + solarOverchargeStacks * 0.08) * 100
            );
            previewLinks.push({
              fromX: solar.x,
              fromY: 2.3,
              fromZ: solar.z,
              toX: snapped.x,
              toY: 1.8,
              toZ: snapped.z,
              kind: 'solar',
            });
            synergyTagSet.add(`日耀增幅 +${pct}%`);
          }
        }
      }

      this.tacticalTelegraph.setPreviewLinks(previewLinks);
      this.buildPreviewHint = {
        towerId,
        valid,
        isPowered,
        powerLabel,
        synergyTags: Array.from(synergyTagSet),
        screenX: 0.5,
        screenY: 0.5,
        visible: false,
      };
    }

    if (this.buildPreviewHint) {
      this.tempBossProjVec.set(snapped.x, 2.8, snapped.z).project(this.camera);
      this.buildPreviewHint.valid = valid;
      this.buildPreviewHint.screenX = this.tempBossProjVec.x * 0.5 + 0.5;
      this.buildPreviewHint.screenY = -this.tempBossProjVec.y * 0.5 + 0.5;
      this.buildPreviewHint.visible =
        this.tempBossProjVec.z >= -1 &&
        this.tempBossProjVec.z <= 1 &&
        Math.abs(this.tempBossProjVec.x) <= 1.15 &&
        Math.abs(this.tempBossProjVec.y) <= 1.15;
    }
  }

  private canPlaceTowerAt(towerId: TowerId, x: number, z: number): boolean {
    const bounds = GAME_CONSTANTS.buildGridBounds;
    if (Math.abs(x) > bounds || Math.abs(z) > bounds) return false;
    if (dist2D(0, 0, x, z) < BEACON_BUILD_CLEARANCE) return false;

    const cfg = TOWERS[towerId];
    const lv1 = cfg.levels[0];
    const cost = this.upgradeSystem.getDiscountedTowerCost(lv1.scrapCost, lv1.crystalCost);
    if (this.scrap < cost.scrap || this.crystal < cost.crystal) return false;

    // Overlap check with existing towers
    for (const t of this.towers) {
      if (dist2D(x, z, t.x, t.z) < 1.95) return false;
    }

    // Overlap check with obstacles
    for (const obs of this.environment.obstacles) {
      if (dist2D(x, z, obs.x, obs.z) < obs.radius + cfg.footprintRadius + 0.3) return false;
    }

    return true;
  }

  private createAndAddTower(
    towerId: TowerId,
    x: number,
    z: number,
    cost: { scrap: number; crystal: number }
  ): TowerEntity {
    const cfg = TOWERS[towerId];
    const lv1 = cfg.levels[0];
    const stats = this.upgradeSystem.getStats();

    this.scrap -= cost.scrap;
    this.crystal -= cost.crystal;

    const maxHp = Math.round(lv1.maxHp * stats.towerMaxHpMult);
    const rig = createTowerMesh(towerId, 1);
    rig.group.position.set(x, 0, z);
    rig.group.scale.set(1.22, 0.72, 1.22);
    rig.setHealthRatio(1);
    this.entitiesRoot.add(rig.group);

    const entity: TowerEntity = {
      uid: this.uidCounter++,
      towerId,
      level: 1,
      x,
      z,
      hp: maxHp,
      maxHp,
      shield: lv1.shieldHp ?? 0,
      maxShield: lv1.shieldHp ?? 0,
      investedScrap: cost.scrap,
      investedCrystal: cost.crystal,
      aimYaw: 0,
      fireCooldown: 0.15,
      recoil: 0,
      hitFlash: 0,
      overclockTimer: 0,
      auraFireRateBonus: 0,
      lastDamagedTime: -10,
      combatIncomeTimer: 5.0,
      kills: 0,
      totalDamage: 0,
      pulseCount: 0,
      targetPriority: 'nearest',
      isPowered: true,
      synergyTriggers: 0,
      spawnAnimTimer: TOWER_SPAWN_ANIM_DURATION,
      rig,
    };

    this.towers.push(entity);
    this.runStats.towersBuilt += 1;
    this.syncDroneHubDrones(entity);
    this.vfx.spawnShockwave(new THREE.Vector3(x, 0.15, z), 2.8, cfg.accentColor, 0.4);
    this.vfx.spawnShockwave(new THREE.Vector3(x, 0.1, z), 2.1, '#d6b28e', 0.34);
    this.vfx.spawnBurst(new THREE.Vector3(x, 1.0, z), cfg.accentColor, 12, 6, 0.22);
    if (this.towers.length >= 8) {
      this.tryUnlockAchievement('ach_iron_perimeter');
    }
    return entity;
  }

  public placeTowerAt(towerId: TowerId, rawX: number, rawZ: number): boolean {
    const snapped = snapToBuildGrid(rawX, rawZ, GAME_CONSTANTS.buildTileSize);
    if (!this.canPlaceTowerAt(towerId, snapped.x, snapped.z)) {
      audioEngine.playError();
      return false;
    }

    const cfg = TOWERS[towerId];
    const lv1 = cfg.levels[0];
    const cost = this.upgradeSystem.getDiscountedTowerCost(lv1.scrapCost, lv1.crystalCost);

    this.createAndAddTower(towerId, snapped.x, snapped.z, cost);
    this.reportBountyProgress('build_towers_8', 1, 'add');
    this.recomputePowerGrid();
    this.dispatchBuilderDrone(snapped.x, 1.3, snapped.z);

    audioEngine.playBuild();
    // Avoid cluttering the center wave banner with redundant tower name popups during build/day phase
    let suppressBuildLabel = false;
    if (this.bannerTimer > 0 && this.phase === 'day') {
      TEMP_VEC3_B.set(snapped.x, 1.75, snapped.z).project(this.camera);
      const w = this.container.clientWidth || window.innerWidth || 1280;
      const h = this.container.clientHeight || window.innerHeight || 720;
      const sx = (TEMP_VEC3_B.x * 0.5 + 0.5) * w;
      const sy = (-TEMP_VEC3_B.y * 0.5 + 0.5) * h;
      if (Math.abs(sx - w * 0.5) < w * 0.25 && sy > h * 0.17 && sy < h * 0.39) {
        suppressBuildLabel = true;
      }
    }
    if (!suppressBuildLabel) {
      this.spawnFloatingText(snapped.x, 1.75, snapped.z, cfg.name, cfg.accentColor, 0.88);
    }
    this.markOnboardingStep('builtTower');
    this.broadcastSnapshot();
    return true;
  }

  private markOnboardingStep(step: 'moved' | 'builtTower' | 'usedSkill' | 'startedWave'): void {
    if (step === 'moved') this.onboardingMoved = true;
    else if (step === 'builtTower') this.onboardingBuiltTower = true;
    else if (step === 'usedSkill') this.onboardingUsedSkill = true;
    else if (step === 'startedWave') this.onboardingStartedWave = true;

    if (
      !this.onboardingRewardGranted &&
      !metaStore.getProfile().tutorialDismissed &&
      this.onboardingMoved &&
      this.onboardingBuiltTower &&
      this.onboardingUsedSkill &&
      this.onboardingStartedWave
    ) {
      this.onboardingRewardGranted = true;
      this.scrap += 50;
      this.runStats.scrapHarvested += 50;
      metaStore.dismissTutorial();
      this.spawnFloatingText(this.playerX, 3.2, this.playerZ, '🎉 新手引导完成! +50 废料', '#fde047', 1.35);
      this.broadcastSnapshot();
    }
  }

  private setSelectedTower(uid: number | null): void {
    this.selectedTowerUid = uid;
    this.upgradeRangePreviewActive = false;
    this.clearUpgradePreviewRing();
    if (this.selectedRangeRing) {
      this.scene.remove(this.selectedRangeRing);
      disposeObject3D(this.selectedRangeRing);
      this.selectedRangeRing = null;
    }
    if (uid !== null) {
      const tower = this.towers.find((t) => t.uid === uid);
      if (tower) {
        this.updateSelectedRangeRing(tower);
      } else {
        this.selectedTowerUid = null;
      }
    }
  }

  private clearUpgradePreviewRing(): void {
    if (this.upgradePreviewRing) {
      this.scene.remove(this.upgradePreviewRing);
      disposeObject3D(this.upgradePreviewRing);
      this.upgradePreviewRing = null;
    }
  }

  private refreshUpgradePreviewRing(tower: TowerEntity | null): void {
    this.clearUpgradePreviewRing();
    if (!this.upgradeRangePreviewActive || !tower || tower.level >= 3) return;
    const nextIndex = tower.level === 1 ? 1 : 2;
    const cfg = TOWERS[tower.towerId];
    const nextLevelStats = cfg.levels[nextIndex];
    const stats = this.upgradeSystem.getStats();
    const nextRange = Math.max(
      1.5,
      nextLevelStats.range *
        stats.towerRangeMult *
        (stats.perTowerRangeMult[tower.towerId] ?? 1)
    );
    const ring = createRangeRingMesh(nextRange, '#facc15');
    (ring.material as THREE.MeshBasicMaterial).opacity = 0.55;
    ring.position.set(tower.x, 0.14, tower.z);
    ring.renderOrder = 4;
    this.upgradePreviewRing = ring;
    this.scene.add(ring);
  }

  private updateSelectedRangeRing(tower: TowerEntity): void {
    if (this.selectedRangeRing) {
      this.scene.remove(this.selectedRangeRing);
      disposeObject3D(this.selectedRangeRing);
      this.selectedRangeRing = null;
    }
    const cfg = TOWERS[tower.towerId];
    const stats = this.upgradeSystem.getStats();
    const range =
      cfg.levels[tower.level - 1].range *
      stats.towerRangeMult *
      (stats.perTowerRangeMult[tower.towerId] ?? 1);
    this.selectedRangeRing = createRangeRingMesh(Math.max(1.5, range), cfg.accentColor);
    this.selectedRangeRing.position.set(tower.x, 0.12, tower.z);
    this.scene.add(this.selectedRangeRing);
  }

  private computeTowerRepairCost(tower: TowerEntity): number {
    if (tower.hp >= tower.maxHp) return 0;
    const missingRatio = (tower.maxHp - tower.hp) / Math.max(1, tower.maxHp);
    const baseScrap = TOWERS[tower.towerId].levels[tower.level - 1].scrapCost;
    return Math.max(6, Math.round(missingRatio * baseScrap * 0.45));
  }

  private updateTowers(dt: number): void {
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;
    const solarOverchargeStacks = this.upgradeSystem.getOwnedStacks('solar_overcharge');

    // Reset solar aura bonuses each frame
    for (const tower of this.towers) {
      tower.auraFireRateBonus = 0;
    }

    // Pass 1: Solar Collector auras & combat passive income
    for (const solar of this.towers) {
      if (solar.towerId !== 'solar_collector') continue;
      const lvStats = TOWERS.solar_collector.levels[solar.level - 1];
      const auraRange =
        lvStats.range * stats.towerRangeMult * (stats.perTowerRangeMult.solar_collector ?? 1);
      const bonusFr = (lvStats.auraFireRateBonus ?? 0) + solarOverchargeStacks * 0.08;
      const repairPerSec = lvStats.auraRepairPerSec ?? 0;

      for (const other of this.towers) {
        if (other.uid === solar.uid) continue;
        if (dist2D(solar.x, solar.z, other.x, other.z) <= auraRange) {
          other.auraFireRateBonus = Math.max(other.auraFireRateBonus, bonusFr);
          if (repairPerSec > 0 && other.hp < other.maxHp) {
            other.hp = Math.min(other.maxHp, other.hp + repairPerSec * dt);
            other.rig.setHealthRatio(other.hp / other.maxHp);
          }
        }
      }

      if (this.phase === 'night') {
        solar.combatIncomeTimer -= dt;
        if (solar.combatIncomeTimer <= 0) {
          solar.combatIncomeTimer = 5.0;
          const sc = Math.round((lvStats.combatScrapPer5s ?? 0) * stats.solarIncomeMult);
          const cr = Math.round((lvStats.combatCrystalPer5s ?? 0) * stats.solarIncomeMult);
          if (sc > 0 || cr > 0) {
            this.scrap += sc;
            this.crystal += cr;
            this.runStats.scrapHarvested += sc;
            this.runStats.crystalHarvested += cr;
            audioEngine.playTurretShot('solar_collector');
            this.spawnFloatingText(
              solar.x,
              2.6,
              solar.z,
              `${sc > 0 ? `+${sc}废料` : ''}${cr > 0 ? ` +${cr}晶核` : ''}`.trim(),
              '#facc15',
              0.92
            );
          }
        }
      }
    }

    // Pass 2: Individual Tower Simulation & Firing
    const passiveNaniteStacks = stats.flags['towers_passive_regen'] ?? 0;
    const shieldDamageBonus = (stats.flags['synergy_ark_aegis_evo'] ?? 0) > 0;

    for (const tower of this.towers) {
      const cfg = TOWERS[tower.towerId];
      const lvStats = cfg.levels[tower.level - 1];

      tower.recoil = Math.max(0, tower.recoil - dt * 5.0);
      tower.overclockTimer = Math.max(0, tower.overclockTimer - dt);

      if (tower.spawnAnimTimer && tower.spawnAnimTimer > 0) {
        tower.spawnAnimTimer = Math.max(0, tower.spawnAnimTimer - dt);
        if (tower.spawnAnimTimer <= 0) {
          tower.rig.group.scale.set(1, 1, 1);
        } else {
          const p = 1 - tower.spawnAnimTimer / TOWER_SPAWN_ANIM_DURATION;
          let sx: number;
          let sy: number;
          if (p < 0.45) {
            const t = p / 0.45;
            sx = lerp(1.22, 0.94, t);
            sy = lerp(0.72, 1.12, t);
          } else {
            const t = (p - 0.45) / 0.55;
            sx = lerp(0.94, 1.0, t);
            sy = lerp(1.12, 1.0, t);
          }
          tower.rig.group.scale.set(sx, sy, sx);
        }
      }

      if (tower.hitFlash > 0) {
        tower.hitFlash = Math.max(0, tower.hitFlash - dt * 5.0);
        tower.rig.setHitFlash(tower.hitFlash);
      }

      // Passive self-regeneration (Autonomous Nanites + Alloy Wall Lv2/Lv3)
      const outOfCombat = this.simTime - tower.lastDamagedTime >= 3.0;
      if (outOfCombat) {
        let regenRate = passiveNaniteStacks * 9;
        if (tower.towerId === 'alloy_wall' && tower.level >= 2) {
          regenRate += 12;
        }
        if (regenRate > 0 && tower.hp < tower.maxHp) {
          tower.hp = Math.min(tower.maxHp, tower.hp + regenRate * dt);
          tower.rig.setHealthRatio(tower.hp / tower.maxHp);
        }
        if (tower.maxShield > 0 && tower.shield < tower.maxShield) {
          tower.shield = Math.min(tower.maxShield, tower.shield + 20 * dt);
        }
      }

      // Combat targeting & firing (drone_hub delegates attacks & repairs to its autonomous drone wing)
      if (lvStats.fireRate > 0 && tower.towerId !== 'drone_hub') {
        tower.fireCooldown -= dt;
        const effectiveRange =
          lvStats.range * stats.towerRangeMult * (stats.perTowerRangeMult[tower.towerId] ?? 1);
        const minRange = lvStats.minRange ?? 0;

        const target = this.findTowerTarget(tower, effectiveRange, minRange);
        if (target) {
          const desiredYaw = Math.atan2(target.x - tower.x, target.z - tower.z);
          tower.aimYaw = lerpAngle(tower.aimYaw, desiredYaw, 1 - Math.exp(-14 * dt));

          if (tower.fireCooldown <= 0) {
            const overclockBonus =
              tower.overclockTimer > 0 ? pCfg.overclockFireRateBonus * stats.overclockPower : 0;
            const powerRateMult = this.getTowerPowerRateMult(tower);
            const totalFireRate =
              lvStats.fireRate *
              stats.towerFireRateMult *
              (stats.perTowerFireRateMult[tower.towerId] ?? 1) *
              (1 + tower.auraFireRateBonus + overclockBonus) *
              powerRateMult;
            tower.fireCooldown = 1 / Math.max(0.18, totalFireRate);
            tower.recoil = 1.0;

            const aegisMult = shieldDamageBonus && tower.shield > 1 ? 1.25 : 1.0;
            const dmg =
              lvStats.damage *
              stats.towerDamageMult *
              (stats.perTowerDamageMult[tower.towerId] ?? 1) *
              aegisMult;

            this.executeTowerAttack(tower, target, dmg, effectiveRange);
          }
        }
      }

      tower.rig.update(this.simTime, dt, tower.aimYaw, tower.recoil, tower.overclockTimer > 0);
    }
  }

  private getTowerPowerRateMult(tower: TowerEntity): number {
    if (!tower.isPowered) {
      return POWER_CONSTANTS.lowPowerMinEfficiency;
    }
    return this.powerOverdrive
      ? 1 + POWER_CONSTANTS.surplusFireRateBonus
      : this.powerEfficiency;
  }

  private findTowerTarget(
    tower: TowerEntity,
    maxRange: number,
    minRange: number
  ): EnemyEntity | null {
    const minSq = minRange * minRange;
    const maxSq = maxRange * maxRange;
    const priority = tower.targetPriority;

    let best: EnemyEntity | null = null;
    let bestPrimary = priority === 'strongest' ? -Infinity : Infinity;
    let bestSecondary = Infinity;
    let foundFlying = false;

    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.isGuardian && !enemy.guardianAggro) continue;
      const dSq = distSq2D(tower.x, tower.z, enemy.x, enemy.z);
      if (dSq > maxSq || dSq < minSq) continue;

      const cfg = ENEMIES[enemy.enemyId];
      const beaconDist = distSq2D(0, 0, enemy.x, enemy.z);

      if (priority === 'air_first') {
        const isFly = cfg.isFlying;
        if (isFly && !foundFlying) {
          foundFlying = true;
          best = enemy;
          bestPrimary = beaconDist;
          continue;
        }
        if (foundFlying && !isFly) continue;
        if (beaconDist < bestPrimary) {
          bestPrimary = beaconDist;
          best = enemy;
        }
      } else if (priority === 'strongest') {
        const effHp = enemy.hp + enemy.shield + (cfg.isBoss ? 100000 : 0);
        if (effHp > bestPrimary || (effHp === bestPrimary && beaconDist < bestSecondary)) {
          bestPrimary = effHp;
          bestSecondary = beaconDist;
          best = enemy;
        }
      } else if (priority === 'weakest') {
        const effHp = enemy.hp + enemy.shield;
        if (effHp < bestPrimary || (effHp === bestPrimary && beaconDist < bestSecondary)) {
          bestPrimary = effHp;
          bestSecondary = beaconDist;
          best = enemy;
        }
      } else {
        // 'nearest': prioritize enemies closest to Ark Beacon (or closest threat)
        if (beaconDist < bestPrimary) {
          bestPrimary = beaconDist;
          best = enemy;
        }
      }
    }
    return best;
  }

  private executeTowerAttack(
    tower: TowerEntity,
    target: EnemyEntity,
    damage: number,
    effectiveRange: number
  ): void {
    const cfg = TOWERS[tower.towerId];
    const lvStats = cfg.levels[tower.level - 1];
    const stats = this.upgradeSystem.getStats();
    const towerArcChance =
      (stats.flags['towers_trigger_arc'] ?? 0) > 0 ? Math.max(0.15, stats.chainLightningChance) : 0;

    // World muzzle position
    const muzzle = tower.rig.muzzleLocalPos.clone();
    const cosY = Math.cos(tower.aimYaw);
    const sinY = Math.sin(tower.aimYaw);
    const wx = tower.x + muzzle.x * cosY + muzzle.z * sinY;
    const wy = muzzle.y;
    const wz = tower.z - muzzle.x * sinY + muzzle.z * cosY;

    switch (tower.towerId) {
      case 'pulse_turret': {
        const dx = target.x - wx;
        const dz = target.z - wz;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        const dirX = dx / len;
        const dirZ = dz / len;
        const perpX = -dirZ;
        const perpZ = dirX;
        const speed = lvStats.projectileSpeed ?? 50;
        const isApexLv3 = tower.level >= 3;
        const primaryOffset = isApexLv3 ? -0.26 : 0;
        const pWx = wx + perpX * primaryOffset;
        const pWz = wz + perpZ * primaryOffset;

        const mesh = new THREE.Mesh(this.playerBulletGeo, this.turretBulletMat);
        mesh.position.set(pWx, wy, pWz);
        this.entitiesRoot.add(mesh);

        this.projectiles.push({
          uid: this.uidCounter++,
          owner: 'tower',
          sourceTowerUid: tower.uid,
          kind: 'bullet',
          x: pWx,
          y: wy,
          z: pWz,
          vx: dirX * speed,
          vy: 0,
          vz: dirZ * speed,
          startX: pWx,
          startZ: pWz,
          targetX: target.x + perpX * primaryOffset,
          targetZ: target.z + perpZ * primaryOffset,
          flightTime: 0,
          flightDuration: len / speed,
          damage,
          isCrit: false,
          splashRadius: 0,
          pierceRemaining: isApexLv3 ? 1 : 0,
          hitEnemyIds: new Set<number>(),
          applyChill: false,
          applyBurnDps: 0,
          applyBurnDuration: 0,
          applyArmorShred: tower.level >= 2 ? 0.1 : 0,
          triggerChainChance: towerArcChance,
          triggerSkyBolt: false,
          age: 0,
          maxAge: (effectiveRange + 4) / speed,
          mesh,
        });

        this.vfx.spawnTracer(
          new THREE.Vector3(pWx, wy, pWz),
          new THREE.Vector3(target.x + perpX * primaryOffset, target.y + 0.8, target.z + perpZ * primaryOffset),
          cfg.accentColor,
          0.075
        );

        // Lv.3 Apex Mastery: Twin parallel bolts (+1 extra micro-bolt at 45% dmg)
        if (isApexLv3) {
          const sWx = wx + perpX * 0.26;
          const sWz = wz + perpZ * 0.26;
          const microMesh = new THREE.Mesh(this.playerBulletGeo, this.playerCritBulletMat);
          microMesh.position.set(sWx, wy, sWz);
          microMesh.scale.setScalar(0.8);
          this.entitiesRoot.add(microMesh);

          this.projectiles.push({
            uid: this.uidCounter++,
            owner: 'tower',
            sourceTowerUid: tower.uid,
            kind: 'bullet',
            x: sWx,
            y: wy,
            z: sWz,
            vx: dirX * speed,
            vy: 0,
            vz: dirZ * speed,
            startX: sWx,
            startZ: sWz,
            targetX: target.x + perpX * 0.26,
            targetZ: target.z + perpZ * 0.26,
            flightTime: 0,
            flightDuration: len / speed,
            damage: damage * 0.45,
            isCrit: false,
            splashRadius: 0,
            pierceRemaining: 1,
            hitEnemyIds: new Set<number>(),
            applyChill: false,
            applyBurnDps: 0,
            applyBurnDuration: 0,
            applyArmorShred: 0.1,
            triggerChainChance: towerArcChance * 0.5,
            triggerSkyBolt: false,
            age: 0,
            maxAge: (effectiveRange + 4) / speed,
            mesh: microMesh,
          });

          this.vfx.spawnTracer(
            new THREE.Vector3(sWx, wy, sWz),
            new THREE.Vector3(target.x + perpX * 0.26, target.y + 0.8, target.z + perpZ * 0.26),
            '#fde047',
            0.06
          );
        }

        audioEngine.playTurretShot('pulse_turret');
        break;
      }

      case 'plasma_mortar': {
        const dist = Math.max(2, dist2D(wx, wz, target.x, target.z));
        const speed = lvStats.projectileSpeed ?? 24;
        const duration = clamp(dist / speed, 0.35, 1.35);

        const mesh = new THREE.Mesh(this.mortarShellGeo, this.mortarShellMat);
        mesh.position.set(wx, wy, wz);
        this.entitiesRoot.add(mesh);

        this.projectiles.push({
          uid: this.uidCounter++,
          owner: 'tower',
          sourceTowerUid: tower.uid,
          kind: 'mortar',
          x: wx,
          y: wy,
          z: wz,
          vx: 0,
          vy: 0,
          vz: 0,
          startX: wx,
          startZ: wz,
          targetX: target.x,
          targetZ: target.z,
          flightTime: 0,
          flightDuration: duration,
          damage,
          isCrit: false,
          splashRadius: (lvStats.splashRadius ?? 4.2) + stats.towerSplashBonus,
          pierceRemaining: 0,
          hitEnemyIds: new Set<number>(),
          applyChill: false,
          applyBurnDps:
            (lvStats.burnDps ?? 0) > 0 ? (lvStats.burnDps ?? 0) + stats.burnDpsBonus : stats.burnDpsBonus > 0 ? stats.burnDpsBonus * 0.5 : 0,
          applyBurnDuration: lvStats.burnDuration ?? 3.0,
          applyArmorShred: tower.level >= 3 ? 0.2 : 0,
          triggerChainChance: towerArcChance,
          triggerSkyBolt: false,
          age: 0,
          maxAge: duration + 0.5,
          mesh,
        });

        audioEngine.playTurretShot('plasma_mortar');
        break;
      }

      case 'cryo_pylon': {
        tower.pulseCount += 1;
        const isApexShatter = tower.level >= 3 && tower.pulseCount % 3 === 0;
        const pulseRange = isApexShatter ? effectiveRange * 1.35 : effectiveRange;
        const maxTargets = isApexShatter ? 18 : 4 + tower.level * 2;
        const slowStrength = clamp((lvStats.slowFactor ?? 0.35) + stats.towerSlowBonus, 0.1, 0.8);
        const slowDur = lvStats.slowDuration ?? 2.5;
        const freezeChance = lvStats.freezeChance ?? 0;

        this.vfx.spawnShockwave(new THREE.Vector3(tower.x, 0.25, tower.z), pulseRange, '#22d3ee', 0.48);
        if (isApexShatter) {
          this.vfx.spawnShockwave(
            new THREE.Vector3(tower.x, 0.34, tower.z),
            pulseRange * 0.88,
            '#fde047',
            0.55
          );
          this.spawnFloatingText(tower.x, 2.5, tower.z, '极寒碎裂波!', '#7dd3fc', 0.98);
        }
        audioEngine.playTurretShot('cryo_pylon');

        let hitCount = 0;
        for (let i = this.enemies.length - 1; i >= 0 && hitCount < maxTargets; i--) {
          const enemy = this.enemies[i];
          if (!enemy || enemy.hp <= 0) continue;
          if (dist2D(tower.x, tower.z, enemy.x, enemy.z) <= pulseRange) {
            hitCount++;
            const wasChilled = enemy.chillTimer > 0 || enemy.freezeTimer > 0;
            enemy.chillTimer = Math.max(enemy.chillTimer, slowDur);
            enemy.chillStrength = Math.max(enemy.chillStrength, slowStrength);
            if (tower.level >= 2) {
              enemy.brittleTimer = Math.max(enemy.brittleTimer, slowDur);
            }
            if ((freezeChance > 0 && Math.random() < freezeChance) || isApexShatter) {
              enemy.freezeTimer = Math.max(enemy.freezeTimer, isApexShatter ? 1.45 : 1.2);
            }
            const pulseDmg = isApexShatter
              ? damage * (wasChilled ? 1.85 : 1.4)
              : damage;
            this.damageEnemy(
              enemy,
              pulseDmg,
              'tower',
              isApexShatter && wasChilled,
              tower,
              isApexShatter ? '#7dd3fc' : '#22d3ee'
            );
          }
        }
        break;
      }

      case 'arc_tesla': {
        const totalJumps =
          (lvStats.chainCount ?? 3) + stats.towerChainBonus + (tower.level >= 3 ? 1 : 0);
        const falloff = lvStats.chainFalloff ?? 0.85;
        const visited = new Set<number>();
        let currentTarget: EnemyEntity | null = target;
        let prevPos = new THREE.Vector3(wx, wy, wz);
        let currentDamage = damage;

        audioEngine.playTurretShot('arc_tesla');

        for (let hop = 0; hop < totalJumps && currentTarget; hop++) {
          visited.add(currentTarget.uid);
          const targetPos = new THREE.Vector3(
            currentTarget.x,
            currentTarget.y + 0.9,
            currentTarget.z
          );
          this.vfx.spawnLightning(prevPos, targetPos, '#c084fc');

          let hopDmg = currentDamage;
          if (tower.level >= 3 && (ENEMIES[currentTarget.enemyId].speed >= 6.0 || currentTarget.shield > 0)) {
            hopDmg *= 1.25;
          }
          if (tower.level >= 2) {
            currentTarget.stunTimer = Math.max(currentTarget.stunTimer, 0.3);
          }

          const refX = currentTarget.x;
          const refZ = currentTarget.z;
          this.damageEnemy(currentTarget, hopDmg, 'tower', false, tower, '#c084fc');

          prevPos = targetPos;
          currentDamage *= falloff;

          // Find next jump within 8.5m
          let nextTarget: EnemyEntity | null = null;
          let bestDist = 8.5 * 8.5;
          for (const candidate of this.enemies) {
            if (visited.has(candidate.uid) || candidate.hp <= 0) continue;
            const dSq = distSq2D(refX, refZ, candidate.x, candidate.z);
            if (dSq < bestDist) {
              bestDist = dSq;
              nextTarget = candidate;
            }
          }
          currentTarget = nextTarget;
        }
        break;
      }

      case 'railgun_spire': {
        const dx = target.x - wx;
        const dz = target.z - wz;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        const dirX = dx / len;
        const dirZ = dz / len;
        const beamLen = Math.max(len + 3.5, effectiveRange);
        const endX = wx + dirX * beamLen;
        const endZ = wz + dirZ * beamLen;

        const pierceCount = (lvStats.pierceCount ?? 3) + (tower.level >= 3 ? 2 : 0);
        const armorIgnore = lvStats.armorIgnore ?? 0.6;

        // Collect all valid enemies along the hypersonic rail line
        const hits: Array<{ enemy: EnemyEntity; projDist: number }> = [];
        for (const enemy of this.enemies) {
          if (enemy.hp <= 0) continue;
          if (enemy.isGuardian && !enemy.guardianAggro) continue;
          const ex = enemy.x - wx;
          const ez = enemy.z - wz;
          const along = ex * dirX + ez * dirZ;
          if (along < -0.5 || along > beamLen) continue;
          const perp = Math.abs(ex * -dirZ + ez * dirX);
          const hitTol = ENEMIES[enemy.enemyId].collisionRadius + 0.85;
          if (perp <= hitTol) {
            hits.push({ enemy, projDist: along });
          }
        }
        hits.sort((a, b) => a.projDist - b.projDist);

        // Ensure primary target is always hit even on tiny floating-point edge
        if (hits.length === 0 || !hits.some((h) => h.enemy.uid === target.uid)) {
          hits.unshift({ enemy: target, projDist: len });
        }

        const fromVec = new THREE.Vector3(wx, wy, wz);
        const toVec = new THREE.Vector3(endX, Math.max(0.9, target.y + 0.85), endZ);
        this.vfx.spawnTracer(fromVec, toVec, '#e0f2fe', 0.24);
        this.vfx.spawnTracer(fromVec, toVec, '#60a5fa', 0.36);
        if (tower.level >= 3) {
          // Lv.3 Apex Mastery: golden-cyan hyper-rail flash!
          this.vfx.spawnTracer(fromVec, toVec, '#facc15', 0.16);
          this.vfx.spawnShockwave(new THREE.Vector3(wx, 0.35, wz), 4.2, '#fde047', 0.38);
        }
        this.vfx.spawnShockwave(new THREE.Vector3(wx, 0.3, wz), 3.0, '#60a5fa', 0.32);
        audioEngine.playRailgunShot();

        const capped = hits.slice(0, pierceCount);
        for (let hIdx = 0; hIdx < capped.length; hIdx++) {
          const hitEnemy = capped[hIdx].enemy;
          if (hitEnemy.hp <= 0) continue;
          this.vfx.spawnBurst(
            new THREE.Vector3(hitEnemy.x, hitEnemy.y + 0.9, hitEnemy.z),
            '#60a5fa',
            8,
            9,
            0.22
          );
          this.damageEnemy(
            hitEnemy,
            damage,
            'tower',
            hIdx === 0 && ENEMIES[hitEnemy.enemyId].isBoss,
            tower,
            '#93c5fd',
            false,
            armorIgnore
          );
          if (hIdx === 0 && towerArcChance > 0 && Math.random() < towerArcChance) {
            this.triggerChainLightningProc(hitEnemy, 'tower', tower);
          }
        }
        break;
      }

      default:
        break;
    }
  }

  private damageTower(tower: TowerEntity, rawDamage: number, attacker?: EnemyEntity): void {
    const lvStats = TOWERS[tower.towerId].levels[tower.level - 1];
    const armor = lvStats.armor ?? 0;
    let remaining = Math.max(1, Math.round(rawDamage * (1 - armor)));

    tower.lastDamagedTime = this.simTime;
    tower.hitFlash = 1.0;
    tower.rig.setHitFlash(1.0);

    if (tower.shield > 0) {
      const absorbed = Math.min(tower.shield, remaining);
      tower.shield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) {
      tower.hp -= remaining;
    }
    tower.rig.setHealthRatio(tower.hp / Math.max(1, tower.maxHp));

    // Alloy Wall melee thorns reflection
    if (tower.towerId === 'alloy_wall' && attacker && attacker.hp > 0) {
      const stats = this.upgradeSystem.getStats();
      const thorns = (lvStats.thornsDamage ?? 0) + stats.wallThornsBonus;
      if (thorns > 0) {
        this.damageEnemy(attacker, thorns, 'tower', false, tower, '#94a3b8');
        this.vfx.spawnBurst(new THREE.Vector3(tower.x, 1.0, tower.z), '#38bdf8', 5, 6, 0.18);
      }
    }

    if (tower.hp <= 0) {
      const idx = this.towers.indexOf(tower);
      if (idx >= 0) {
        this.towers.splice(idx, 1);
      }
      if (this.selectedTowerUid === tower.uid) {
        this.setSelectedTower(null);
      }
      this.removeTowerDrones(tower.uid);
      this.entitiesRoot.remove(tower.rig.group);
      disposeObject3D(tower.rig.group);
      this.recomputePowerGrid();
      this.vfx.spawnExplosion(new THREE.Vector3(tower.x, 1.0, tower.z), 3.4, '#fb923c');
      audioEngine.playExplosion(false);
    }
  }

  // ==========================================================================
  // Alien Enemy Spawning, AI & 2 Boss Encounters
  // ==========================================================================

  private spawnEnemyFromDirection(
    enemyId: EnemyId,
    direction: SpawnDirection,
    eliteScale = 1.0
  ): EnemyEntity {
    const dirVec = directionToVector(direction);
    const baseAngle = Math.atan2(dirVec.z, dirVec.x);
    const angle = baseAngle + (Math.random() - 0.5) * 0.36;
    const radius = 76 + Math.random() * 6;
    const x = clamp(Math.cos(angle) * radius, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
    const z = clamp(Math.sin(angle) * radius, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
    return this.spawnEnemyAt(enemyId, x, z, eliteScale);
  }

  private spawnEnemyAt(
    enemyId: EnemyId,
    x: number,
    z: number,
    eliteScale = 1.0,
    forcedEliteAffix?: EliteAffixId
  ): EnemyEntity {
    const cfg = ENEMIES[enemyId];
    const diffCfg = DIFFICULTIES[this.difficulty];
    const waveCfg = this.currentWaveConfig;

    let maxHp = Math.round(cfg.maxHp * waveCfg.hpMultiplier * diffCfg.enemyHpMult * eliteScale);
    let damage = Math.round(cfg.damage * waveCfg.damageMultiplier * diffCfg.enemyDamageMult * eliteScale);
    let speed = cfg.speed * waveCfg.speedMultiplier * diffCfg.enemySpeedMult;
    let armor = cfg.armor;

    // V8: Tactical Mutator enemy modifiers
    if (this.hasMutator('mut_iron_shell')) {
      maxHp = Math.round(maxHp * 1.2);
      armor = clamp(armor + 0.12, 0, 0.75);
    }
    if (this.hasMutator('mut_blitz_night')) {
      speed *= 1.12;
    }
    if (this.hasMutator('mut_dyson_overload')) {
      damage = Math.round(damage * 1.35);
    }

    if (!this.combatArt) {
      throw new Error('Combat art chunk not loaded before spawning enemy');
    }
    const rig = this.combatArt.createEnemyMesh(enemyId);
    const baseY = cfg.isFlying ? 1.4 : 0;
    rig.group.position.set(x, baseY, z);
    rig.setHealthRatio(1);

    // V7/V8: Wave 3+ (or Wave 1+ under Elite Protocol) Elite Variant promotion
    let eliteAffix: EliteAffixId | undefined;
    let eliteHaloMesh: THREE.Mesh | undefined;
    if (!cfg.isBoss) {
      if (forcedEliteAffix) {
        eliteAffix = forcedEliteAffix;
      } else {
        const eliteMinWave = this.hasMutator('mut_elite_protocol') ? 1 : 3;
        const eliteChance = this.hasMutator('mut_elite_protocol') ? 0.3 : 0.15;
        if (enemyId !== 'mini_drone' && this.waveNumber >= eliteMinWave && Math.random() < eliteChance) {
          eliteAffix =
            ELITE_AFFIX_LIST[Math.floor(Math.random() * ELITE_AFFIX_LIST.length)].id;
        }
      }
    }

    if (eliteAffix) {
      const affix = ELITE_AFFIXES[eliteAffix];
      maxHp = Math.round(maxHp * affix.hpMult);
      speed *= affix.speedMult;
      damage = Math.round(damage * affix.damageMult);
      armor = clamp(armor + affix.armorBonus, 0, 0.75);
      rig.group.scale.multiplyScalar(1.22);

      // Rotating 3D Crown Halo Ring mounted above enemy mesh (owned geometry/material for safe disposeObject3D)
      const haloRadius = Math.max(0.68, cfg.collisionRadius * 0.92);
      const haloGeo = new THREE.TorusGeometry(haloRadius, 0.085, 8, 18);
      const haloMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(affix.accentColor).multiplyScalar(1.95),
        transparent: true,
        opacity: 0.94,
        toneMapped: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.9 + cfg.visualScale * 0.45;
      rig.group.add(halo);
      eliteHaloMesh = halo;
    }

    this.entitiesRoot.add(rig.group);

    const skillCooldowns: Record<string, number> = {};
    if (cfg.specialAttacks) {
      for (const sk of cfg.specialAttacks) {
        skillCooldowns[sk.id] = sk.cooldown * 0.45;
      }
    }

    const entity: EnemyEntity = {
      uid: this.uidCounter++,
      enemyId,
      x,
      y: baseY,
      z,
      vx: 0,
      vz: 0,
      yaw: Math.atan2(-x, -z),
      hp: maxHp,
      maxHp,
      shield: 0,
      armor,
      speed,
      damage,
      attackTimer: 0.4,
      hitFlash: 0,
      chillTimer: 0,
      chillStrength: 0,
      brittleTimer: 0,
      freezeTimer: 0,
      stunTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      burnStacks: 0,
      tempArmorShred: 0,
      tempArmorShredTimer: 0,
      blinkTimer: (cfg.blinkCooldown ?? 5.5) * 0.65,
      spawnTimer: (cfg.spawnInterval ?? 6.5) * 0.7,
      spawnedCount: 0,
      eliteAffix,
      eliteHaloMesh,
      skillCooldowns,
      activeSkill: null,
      rig,
    };

    this.enemies.push(entity);

    if (cfg.isBoss) {
      audioEngine.setGameIntensity('boss');
      this.vfx.spawnShockwave(new THREE.Vector3(x, 0.2, z), 9.0, '#ef4444', 0.8);
      if (this.screen === 'playing' && !this.isDebugKill) {
        this.triggerBossArrivalIntro(entity);
      }
    }

    return entity;
  }

  private spawnGoldenLootBug(customPos?: { x: number; z: number }): EnemyEntity | null {
    if (!this.combatArt) return null;
    if (this.enemies.some((e) => e.isGoldenLoot && e.hp > 0)) return null;

    const baseAngle = Math.random() * Math.PI * 2;
    const spawnRadius = 24 + Math.random() * 4;
    const x = clamp(
      customPos ? customPos.x : Math.cos(baseAngle) * spawnRadius,
      -ARENA_PLAYABLE_LIMIT + 2,
      ARENA_PLAYABLE_LIMIT - 2
    );
    const z = clamp(
      customPos ? customPos.z : Math.sin(baseAngle) * spawnRadius,
      -ARENA_PLAYABLE_LIMIT + 2,
      ARENA_PLAYABLE_LIMIT - 2
    );

    const rig = this.combatArt.createEnemyMesh('skitterling');
    rig.group.position.set(x, 0, z);
    rig.group.scale.setScalar(1.45);
    rig.setHealthRatio(1);

    // Clone bodyRoot materials & tint bright emissive HDR gold (zero mutation to shared cached materials)
    const bodyRoot = rig.group.children[0];
    if (bodyRoot) {
      const goldBase = new THREE.Color('#fbbf24');
      const goldEmissive = new THREE.Color('#fde047');
      bodyRoot.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.material) return;
        const tintMat = (mat: THREE.Material): THREE.Material => {
          if (mat instanceof THREE.MeshStandardMaterial) {
            const cloned = mat.clone();
            cloned.userData = { ...cloned.userData, shared: false };
            cloned.map = null;
            cloned.color.copy(goldBase);
            cloned.emissive.copy(goldEmissive);
            cloned.emissiveIntensity = 1.2;
            cloned.metalness = 0.88;
            cloned.roughness = 0.2;
            cloned.needsUpdate = true;
            return cloned;
          }
          return mat;
        };
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(tintMat);
        } else {
          obj.material = tintMat(obj.material);
        }
      });
    }

    // Gleaming golden orbiting halo ring (additive HDR gold)
    const haloGeo = new THREE.TorusGeometry(1.05, 0.085, 8, 22);
    const haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047').multiplyScalar(1.9),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const goldenHalo = new THREE.Mesh(haloGeo, haloMat);
    goldenHalo.rotation.x = Math.PI / 2;
    goldenHalo.position.y = 1.75;
    rig.group.add(goldenHalo);

    this.entitiesRoot.add(rig.group);

    // Build 4 curved perimeter waypoints around the arena (radius 18..34m)
    const startAngle = Math.atan2(z, x);
    const dirSign = Math.random() < 0.5 ? 1 : -1;
    const goldenWaypoints: Array<{ x: number; z: number }> = [];
    for (let k = 1; k <= 4; k++) {
      const wpAngle = startAngle + dirSign * (k * 0.95 + (Math.random() - 0.5) * 0.25);
      const wpRadius = 18 + ((k * 5 + Math.random() * 6) % 16);
      goldenWaypoints.push({
        x: clamp(Math.cos(wpAngle) * wpRadius, -ARENA_PLAYABLE_LIMIT + 4, ARENA_PLAYABLE_LIMIT - 4),
        z: clamp(Math.sin(wpAngle) * wpRadius, -ARENA_PLAYABLE_LIMIT + 4, ARENA_PLAYABLE_LIMIT - 4),
      });
    }

    const maxHp = Math.round(130 + this.waveNumber * 45);
    const entity: EnemyEntity = {
      uid: this.uidCounter++,
      enemyId: 'skitterling',
      x,
      y: 0,
      z,
      vx: 0,
      vz: 0,
      yaw: Math.atan2(goldenWaypoints[0].x - x, goldenWaypoints[0].z - z),
      hp: maxHp,
      maxHp,
      shield: 0,
      armor: 0,
      speed: 6.2,
      damage: 0,
      attackTimer: 99,
      hitFlash: 0,
      chillTimer: 0,
      chillStrength: 0,
      brittleTimer: 0,
      freezeTimer: 0,
      stunTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      burnStacks: 0,
      tempArmorShred: 0,
      tempArmorShredTimer: 0,
      blinkTimer: 99,
      spawnTimer: 99,
      spawnedCount: 0,
      eliteHaloMesh: goldenHalo,
      isGoldenLoot: true,
      goldenEscapeDuration: 20,
      goldenEscapeTimer: 20,
      goldenWaypoints,
      goldenWaypointIdx: 0,
      skillCooldowns: {},
      activeSkill: null,
      rig,
    };

    this.enemies.push(entity);

    audioEngine.playGoldenLootSpawn();
    this.vfx.spawnShockwave(new THREE.Vector3(x, 0.25, z), 6.5, '#fde047', 0.65);
    this.vfx.spawnBurst(new THREE.Vector3(x, 1.0, z), '#fbbf24', 18, 9, 0.26);
    this.spawnFloatingText(
      x,
      2.8,
      z,
      '✨ 黄金宝藏虫出没！20秒内截杀爆彩金！',
      '#fde047',
      1.35
    );
    this.showBanner(
      '✨ 黄金宝藏虫现身！',
      '20 秒内截杀必掉 +15 时空碎片 & 欧皇彩金三选二！',
      '#fde047',
      4.0
    );
    return entity;
  }

  private getDirectionLabelFromOrigin(dx: number, dz: number): string {
    const angleDeg = (Math.atan2(dz, dx) * 180) / Math.PI; // 0=E, 90=S, -90=N, 180=W
    if (angleDeg >= -22.5 && angleDeg < 22.5) return '正东方向';
    if (angleDeg >= 22.5 && angleDeg < 67.5) return '东南方向';
    if (angleDeg >= 67.5 && angleDeg < 112.5) return '正南方向';
    if (angleDeg >= 112.5 && angleDeg < 157.5) return '西南方向';
    if (angleDeg >= 157.5 || angleDeg < -157.5) return '正西方向';
    if (angleDeg >= -157.5 && angleDeg < -112.5) return '西北方向';
    if (angleDeg >= -112.5 && angleDeg < -67.5) return '正北方向';
    return '东北方向';
  }

  private triggerBossArrivalIntro(boss: EnemyEntity): void {
    const cfg = ENEMIES[boss.enemyId];
    const tipMap: Partial<Record<EnemyId, string>> = {
      rift_behemoth: '巨型近战领主！躲开红色震地重击与冲锋，拉扯输出优先集火！',
      overlord_leviathan: '终极虚空领主！会释放连环虚空轰炸并召唤虫群，躲红圈全火力斩杀！',
      void_sovereign: '星蚀暗影领主！会瞬移突袭并降下星陨风暴，留好冲刺与天基大招！',
    };

    this.bossIntroTimer = this.bossIntroDuration;
    this.bossIntroBossUid = boss.uid;
    this.bossIntroStartX = this.cameraTarget.x;
    this.bossIntroStartZ = this.cameraTarget.z;
    this.bossIntroTargetX = boss.x;
    this.bossIntroTargetZ = boss.z;
    this.bossIntroMeta = {
      enemyId: boss.enemyId,
      name: cfg.name,
      callsign: cfg.callsign,
      tip: tipMap[boss.enemyId] ?? '强敌领主降临！注意躲避红圈技能并集中火力击破！',
      accentColor: cfg.accentColor || '#ef4444',
    };

    // Dramatic arrival drop-in beacon beam + double GLSL shockwaves right at the Boss
    const bossPos = new THREE.Vector3(boss.x, 0.2, boss.z);
    this.vfx.spawnOrbitalBeam(bossPos, 4.4);
    this.vfx.spawnShockwave(bossPos, 11.5, cfg.accentColor || '#ef4444', 1.0);
    this.vfx.spawnShockwave(bossPos, 7.2, '#fde047', 0.72);
    this.addCameraShake(0.85);

    // Trigger dramatic Boss Encounter Radio Warning + Mech-Specific Counter Comms
    if (
      boss.enemyId === 'rift_behemoth' ||
      boss.enemyId === 'overlord_leviathan' ||
      boss.enemyId === 'void_sovereign'
    ) {
      this.narrative.triggerBossEncounter(
        boss.enemyId,
        metaStore.getProfile().selectedMechId,
        this.waveNumber
      );
    }

    this.broadcastSnapshot();
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!enemy || enemy.hp <= 0) continue;
      if (!Number.isFinite(enemy.x) || !Number.isFinite(enemy.z)) {
        enemy.x = 0;
        enemy.z = -30;
      }
      const cfg = ENEMIES[enemy.enemyId];

      // Status effect timers
      enemy.attackTimer = Math.max(0, enemy.attackTimer - dt);
      enemy.chillTimer = Math.max(0, enemy.chillTimer - dt);
      if (enemy.chillTimer <= 0) enemy.chillStrength = 0;
      enemy.brittleTimer = Math.max(0, enemy.brittleTimer - dt);
      enemy.freezeTimer = Math.max(0, enemy.freezeTimer - dt);
      enemy.stunTimer = Math.max(0, enemy.stunTimer - dt);
      enemy.tempArmorShredTimer = Math.max(0, enemy.tempArmorShredTimer - dt);
      if (enemy.tempArmorShredTimer <= 0) enemy.tempArmorShred = 0;

      if (enemy.hitFlash > 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 5.0);
        enemy.rig.setHitFlash(enemy.hitFlash);
      }

      // Rotate & bob Elite 3D Crown Halo Ring
      if (enemy.eliteHaloMesh) {
        enemy.eliteHaloMesh.rotation.z = this.simTime * 2.5 + enemy.uid;
        enemy.eliteHaloMesh.rotation.x = Math.PI / 2 + Math.sin(this.simTime * 2.1 + enemy.uid) * 0.14;
        enemy.eliteHaloMesh.position.y =
          1.9 + cfg.visualScale * 0.45 + Math.sin(this.simTime * 4.0 + enemy.uid) * 0.13;
      }

      // Burn DoT tick
      if (enemy.burnTimer > 0) {
        enemy.burnTimer -= dt;
        const burnDamage = enemy.burnDps * Math.max(1, enemy.burnStacks) * dt;
        this.damageEnemy(enemy, burnDamage, 'player', false, undefined, '#fb923c', true);
        if (enemy.hp <= 0) continue;
      }

      enemy.rig.setStatusEffects(enemy.chillTimer > 0 || enemy.freezeTimer > 0, enemy.burnTimer > 0);

      // Frozen or Stunned?
      if (enemy.freezeTimer > 0 || enemy.stunTimer > 0) {
        if (enemy.isGoldenLoot) {
          enemy.goldenEscapeTimer = Math.max(0, (enemy.goldenEscapeTimer ?? 20) - dt);
          if (enemy.goldenEscapeTimer <= 0) {
            this.enemies.splice(i, 1);
            this.entitiesRoot.remove(enemy.rig.group);
            disposeObject3D(enemy.rig.group);
            this.vfx.spawnBurst(new THREE.Vector3(enemy.x, 0.9, enemy.z), '#fde047', 16, 7, 0.25);
            this.spawnFloatingText(
              enemy.x,
              2.4,
              enemy.z,
              '💨 黄金宝藏虫溜走了...',
              '#fbbf24',
              1.25
            );
            continue;
          }
        }
        enemy.rig.update(this.simTime, dt, 0);
        continue;
      }

      // V12.1 Golden Loot Scarab AI (non-hostile curved perimeter escape + sparkle trail)
      if (enemy.isGoldenLoot) {
        enemy.goldenEscapeTimer = Math.max(0, (enemy.goldenEscapeTimer ?? 20) - dt);
        if (enemy.goldenEscapeTimer <= 0) {
          this.enemies.splice(i, 1);
          this.entitiesRoot.remove(enemy.rig.group);
          disposeObject3D(enemy.rig.group);
          this.vfx.spawnBurst(new THREE.Vector3(enemy.x, 0.9, enemy.z), '#fde047', 16, 7, 0.25);
          this.spawnFloatingText(
            enemy.x,
            2.4,
            enemy.z,
            '💨 黄金宝藏虫溜走了...',
            '#fbbf24',
            1.25
          );
          continue;
        }

        const waypoints = enemy.goldenWaypoints;
        let moveDirX = 0;
        let moveDirZ = 0;
        if (waypoints && waypoints.length > 0) {
          const wpIdx = (enemy.goldenWaypointIdx ?? 0) % waypoints.length;
          const wp = waypoints[wpIdx];
          const wdx = wp.x - enemy.x;
          const wdz = wp.z - enemy.z;
          const wDist = Math.hypot(wdx, wdz);
          if (wDist < 2.4) {
            enemy.goldenWaypointIdx = (wpIdx + 1) % waypoints.length;
          }
          if (wDist > 0.05) {
            moveDirX = wdx / wDist;
            moveDirZ = wdz / wDist;
          }
        }

        // Subtle juke away from player when player closes in (< 6m)
        const pdx = enemy.x - this.playerX;
        const pdz = enemy.z - this.playerZ;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist > 0.05 && pDist < 6.0) {
          moveDirX = moveDirX * 0.65 + (pdx / pDist) * 0.35;
          moveDirZ = moveDirZ * 0.65 + (pdz / pDist) * 0.35;
        }

        const norm = Math.hypot(moveDirX, moveDirZ);
        const moveSpeed = enemy.speed * (1 - enemy.chillStrength * 0.6);
        if (norm > 0.01) {
          const nx = moveDirX / norm;
          const nz = moveDirZ / norm;
          enemy.x += nx * moveSpeed * dt;
          enemy.z += nz * moveSpeed * dt;
          enemy.yaw = lerpAngle(enemy.yaw, Math.atan2(nx, nz), 1 - Math.exp(-10 * dt));

          const pos = { x: enemy.x, z: enemy.z };
          resolveCircleCollisions(
            pos,
            cfg.collisionRadius * 1.35,
            ARENA_PLAYABLE_LIMIT - 1.5,
            this.environment.obstacles,
            [{ x: 0, z: 0, radius: BEACON_COLLISION_RADIUS + 1.0 }]
          );
          enemy.x = pos.x;
          enemy.z = pos.z;
        }

        if (Math.random() < dt * 5.0) {
          this.vfx.spawnBurst(new THREE.Vector3(enemy.x, 0.75, enemy.z), '#fde047', 2, 3.5, 0.16);
        }

        enemy.rig.group.position.set(enemy.x, enemy.y, enemy.z);
        enemy.rig.group.rotation.y = enemy.yaw;
        enemy.rig.update(this.simTime, dt, moveSpeed);
        continue;
      }

      // Living Wasteland Day Guardian AI (dormant orbit / proximity aggro / home leash)
      if (enemy.isGuardian) {
        const homeX = enemy.guardianHomeX ?? enemy.x;
        const homeZ = enemy.guardianHomeZ ?? enemy.z;
        const distPlayerToEnemy = dist2D(enemy.x, enemy.z, this.playerX, this.playerZ);
        const distPlayerToHome = dist2D(homeX, homeZ, this.playerX, this.playerZ);

        if (!enemy.guardianAggro) {
          if (distPlayerToEnemy <= GUARDIAN_AGGRO_RADIUS) {
            this.aggroGuardian(enemy);
          }
        } else if (distPlayerToHome > GUARDIAN_LEASH_RADIUS) {
          enemy.guardianAggro = false;
        }

        if (!enemy.guardianAggro) {
          const orbitRadius = 3.2;
          const orbitAngle = this.simTime * 0.65 + enemy.uid * 1.37;
          const goalX = homeX + Math.cos(orbitAngle) * orbitRadius;
          const goalZ = homeZ + Math.sin(orbitAngle) * orbitRadius;
          const gdx = goalX - enemy.x;
          const gdz = goalZ - enemy.z;
          const gDist = Math.hypot(gdx, gdz);
          const distFromHome = dist2D(enemy.x, enemy.z, homeX, homeZ);
          const moveSpeed =
            enemy.speed * (1 - enemy.chillStrength) * (distFromHome > 5.0 ? 0.9 : 0.42);
          let currentSpeed = 0;

          if (gDist > 0.25) {
            const step = Math.min(gDist, moveSpeed * dt);
            enemy.x += (gdx / gDist) * step;
            enemy.z += (gdz / gDist) * step;
            enemy.yaw = lerpAngle(enemy.yaw, Math.atan2(gdx, gdz), 1 - Math.exp(-8 * dt));
            currentSpeed = moveSpeed;

            const pos = { x: enemy.x, z: enemy.z };
            if (!cfg.isFlying) {
              resolveCircleCollisions(
                pos,
                cfg.collisionRadius,
                ARENA_PLAYABLE_LIMIT,
                this.environment.obstacles,
                [{ x: 0, z: 0, radius: BEACON_COLLISION_RADIUS }]
              );
            } else {
              pos.x = clamp(pos.x, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
              pos.z = clamp(pos.z, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
            }
            enemy.x = pos.x;
            enemy.z = pos.z;
          }

          enemy.rig.group.position.set(enemy.x, enemy.y, enemy.z);
          enemy.rig.group.rotation.y = enemy.yaw;
          enemy.rig.update(this.simTime, dt, currentSpeed);
          continue;
        }
      }

      // Boss Special Attacks
      if (cfg.isBoss && cfg.specialAttacks) {
        const handled = this.updateBossSpecials(enemy, dt);
        if (handled) {
          enemy.rig.group.position.set(enemy.x, enemy.y, enemy.z);
          enemy.rig.group.rotation.y = enemy.yaw;
          enemy.rig.update(this.simTime, dt, enemy.activeSkill?.phase === 'active' ? enemy.speed * 1.6 : 0.2);
          continue;
        }
      }

      // Phase Stalker Periodic Blink
      if (cfg.blinkDistance && cfg.blinkCooldown) {
        enemy.blinkTimer -= dt;
        if (enemy.blinkTimer <= 0) {
          const distToPlayer = dist2D(enemy.x, enemy.z, this.playerX, this.playerZ);
          if (distToPlayer > 3.5 && distToPlayer < 26) {
            enemy.blinkTimer = cfg.blinkCooldown;
            const prevPos = new THREE.Vector3(enemy.x, 0.9, enemy.z);
            const dx = (this.playerX - enemy.x) / distToPlayer;
            const dz = (this.playerZ - enemy.z) / distToPlayer;
            const jump = Math.min(cfg.blinkDistance, distToPlayer - 1.8);
            enemy.x = clamp(enemy.x + dx * jump, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
            enemy.z = clamp(enemy.z + dz * jump, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
            const nextPos = new THREE.Vector3(enemy.x, 0.9, enemy.z);
            this.vfx.spawnBurst(prevPos, '#c084fc', 8, 6, 0.2);
            this.vfx.spawnLightning(prevPos, nextPos, '#c084fc');
            this.vfx.spawnBurst(nextPos, '#c084fc', 10, 7, 0.22);
          }
        }
      }

      // Void Carrier Periodic Mini-Drone Spawns
      if (cfg.spawnEnemyId && cfg.spawnInterval && cfg.maxActiveSpawns) {
        enemy.spawnTimer -= dt;
        if (enemy.spawnTimer <= 0) {
          enemy.spawnTimer = cfg.spawnInterval;
          if (enemy.spawnedCount < cfg.maxActiveSpawns && this.enemies.length < 95) {
            enemy.spawnedCount++;
            const ang = Math.random() * Math.PI * 2;
            const drone = this.spawnEnemyAt(
              cfg.spawnEnemyId,
              enemy.x + Math.cos(ang) * 1.8,
              enemy.z + Math.sin(ang) * 1.8,
              1.0
            );
            this.vfx.spawnBurst(new THREE.Vector3(drone.x, 1.4, drone.z), '#ec4899', 6, 5, 0.18);
          }
        }
      }

      // Target Selection
      const target = this.selectEnemyTarget(enemy);
      const dx = target.x - enemy.x;
      const dz = target.z - enemy.z;
      const distToTarget = Math.hypot(dx, dz);
      const effectiveAttackRange = cfg.attackRange + target.radius + cfg.collisionRadius * 0.45;

      enemy.yaw = lerpAngle(enemy.yaw, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt));

      const moveSpeed = enemy.speed * (1 - enemy.chillStrength);
      let currentSpeed = 0;

      if (distToTarget > effectiveAttackRange) {
        // Move toward target + gentle separation from neighbor enemies
        let dirX = dx / Math.max(0.01, distToTarget);
        let dirZ = dz / Math.max(0.01, distToTarget);

        // Soft enemy-to-enemy crowd separation
        for (let j = 0; j < this.enemies.length; j++) {
          if (i === j) continue;
          const other = this.enemies[j];
          const sepDist = cfg.collisionRadius + ENEMIES[other.enemyId].collisionRadius;
          const sdx = enemy.x - other.x;
          const sdz = enemy.z - other.z;
          const sSq = sdx * sdx + sdz * sdz;
          if (sSq > 0.0001 && sSq < sepDist * sepDist) {
            const sd = Math.sqrt(sSq);
            const push = (sepDist - sd) / sepDist;
            dirX += (sdx / sd) * push * 0.9;
            dirZ += (sdz / sd) * push * 0.9;
          }
        }

        const norm = Math.hypot(dirX, dirZ);
        if (norm > 0.01) {
          dirX /= norm;
          dirZ /= norm;
        }

        enemy.x += dirX * moveSpeed * dt;
        enemy.z += dirZ * moveSpeed * dt;
        currentSpeed = moveSpeed;

        // Ground enemies resolve obstacle & beacon collisions (flying units glide smoothly over obstacles)
        const pos = { x: enemy.x, z: enemy.z };
        if (!cfg.isFlying) {
          resolveCircleCollisions(
            pos,
            cfg.collisionRadius,
            ARENA_PLAYABLE_LIMIT,
            this.environment.obstacles,
            [{ x: 0, z: 0, radius: BEACON_COLLISION_RADIUS }]
          );
        } else {
          pos.x = clamp(pos.x, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
          pos.z = clamp(pos.z, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
        }
        enemy.x = pos.x;
        enemy.z = pos.z;
      } else if (enemy.attackTimer <= 0) {
        enemy.attackTimer = cfg.attackCooldown * (enemy.phase2Triggered ? 0.8 : 1.0);
        this.performEnemyStandardAttack(enemy, target);
      }

      enemy.rig.group.position.set(enemy.x, enemy.y, enemy.z);
      enemy.rig.group.rotation.y = enemy.yaw;
      enemy.rig.update(this.simTime, dt, currentSpeed);
    }
  }

  private selectEnemyTarget(enemy: EnemyEntity): {
    kind: 'beacon' | 'player' | 'tower';
    x: number;
    z: number;
    radius: number;
    tower?: TowerEntity;
  } {
    // Aggroed Wasteland Guardians & Ancient Star-Vault Wardens always chase & engage Echo-7
    if (enemy.isGuardian || enemy.vaultId) {
      return { kind: 'player', x: this.playerX, z: this.playerZ, radius: PLAYER_RADIUS };
    }

    const cfg = ENEMIES[enemy.enemyId];
    const distPlayer = dist2D(enemy.x, enemy.z, this.playerX, this.playerZ);

    // Phase Stalker actively hunts Echo-7
    if (cfg.targetPriority === 'player' && distPlayer <= 38) {
      return { kind: 'player', x: this.playerX, z: this.playerZ, radius: PLAYER_RADIUS };
    }

    // Find nearest tower/wall blocking or within aggro range
    let nearestTower: TowerEntity | null = null;
    let nearestTowerDist = Infinity;
    for (const tower of this.towers) {
      const d = dist2D(enemy.x, enemy.z, tower.x, tower.z);
      if (d < nearestTowerDist) {
        nearestTowerDist = d;
        nearestTower = tower;
      }
    }

    if (cfg.targetPriority === 'tower' && nearestTower && nearestTowerDist <= 28) {
      return {
        kind: 'tower',
        x: nearestTower.x,
        z: nearestTower.z,
        radius: TOWERS[nearestTower.towerId].footprintRadius,
        tower: nearestTower,
      };
    }

    if (cfg.targetPriority === 'nearest') {
      const distBeacon = dist2D(enemy.x, enemy.z, 0, 0);
      if (distPlayer < distBeacon && distPlayer < nearestTowerDist && distPlayer <= 18) {
        return { kind: 'player', x: this.playerX, z: this.playerZ, radius: PLAYER_RADIUS };
      }
      if (nearestTower && nearestTowerDist < distBeacon && nearestTowerDist <= 14) {
        return {
          kind: 'tower',
          x: nearestTower.x,
          z: nearestTower.z,
          radius: TOWERS[nearestTower.towerId].footprintRadius,
          tower: nearestTower,
        };
      }
    }

    // Even beacon-focused enemies engage Echo-7 if very close or engage blocking walls/towers
    if (distPlayer <= 6.5) {
      return { kind: 'player', x: this.playerX, z: this.playerZ, radius: PLAYER_RADIUS };
    }
    if (nearestTower && nearestTowerDist <= (nearestTower.towerId === 'alloy_wall' ? 6.0 : 4.2)) {
      return {
        kind: 'tower',
        x: nearestTower.x,
        z: nearestTower.z,
        radius: TOWERS[nearestTower.towerId].footprintRadius,
        tower: nearestTower,
      };
    }

    return { kind: 'beacon', x: 0, z: 0, radius: BEACON_COLLISION_RADIUS };
  }

  private performEnemyStandardAttack(
    enemy: EnemyEntity,
    target: { kind: 'beacon' | 'player' | 'tower'; x: number; z: number; tower?: TowerEntity }
  ): void {
    const cfg = ENEMIES[enemy.enemyId];

    if (cfg.projectileSpeed > 0) {
      // Ranged projectile attack (Spore Spitter, Void Carrier, Overlord Leviathan)
      const dx = target.x - enemy.x;
      const dz = target.z - enemy.z;
      const dist = Math.max(0.1, Math.hypot(dx, dz));
      const isAcid = enemy.enemyId === 'spore_spitter';
      const mesh = new THREE.Mesh(
        isAcid ? this.acidGlobGeo : this.playerBulletGeo,
        isAcid ? this.acidGlobMat : this.voidOrbMat
      );
      if (!isAcid) mesh.scale.setScalar(cfg.isBoss ? 2.4 : 1.5);
      mesh.position.set(enemy.x, enemy.y + 1.2, enemy.z);
      this.entitiesRoot.add(mesh);

      this.projectiles.push({
        uid: this.uidCounter++,
        owner: 'enemy',
        kind: isAcid ? 'acid' : 'void_orb',
        x: enemy.x,
        y: enemy.y + 1.2,
        z: enemy.z,
        vx: (dx / dist) * cfg.projectileSpeed,
        vy: 0,
        vz: (dz / dist) * cfg.projectileSpeed,
        startX: enemy.x,
        startZ: enemy.z,
        targetX: target.x,
        targetZ: target.z,
        flightTime: 0,
        flightDuration: dist / cfg.projectileSpeed,
        damage: enemy.damage,
        isCrit: false,
        splashRadius: cfg.splashRadius,
        pierceRemaining: 0,
        hitEnemyIds: new Set<number>(),
        applyChill: false,
        applyBurnDps: 0,
        applyBurnDuration: 0,
        applyArmorShred: 0,
        triggerChainChance: 0,
        triggerSkyBolt: false,
        age: 0,
        maxAge: 2.4,
        mesh,
      });
      return;
    }

    // Melee strike
    if (target.kind === 'player') {
      this.damagePlayer(enemy.damage, enemy.x, enemy.z);
    } else if (target.kind === 'tower' && target.tower) {
      this.damageTower(target.tower, enemy.damage * cfg.structureDamageMult, enemy);
    } else {
      this.damageBeaconInternal(enemy.damage * cfg.structureDamageMult);
    }
    this.vfx.spawnBurst(new THREE.Vector3(target.x, 1.0, target.z), cfg.accentColor, 5, 5, 0.18);
  }

  private updateBossSpecials(boss: EnemyEntity, dt: number): boolean {
    const cfg = ENEMIES[boss.enemyId];
    if (!cfg.specialAttacks) return false;

    for (const sk of cfg.specialAttacks) {
      boss.skillCooldowns[sk.id] = Math.max(0, (boss.skillCooldowns[sk.id] ?? 0) - dt);
    }

    // Active skill execution
    if (boss.activeSkill) {
      const act = boss.activeSkill;
      const sk = act.skill;
      const enemyDmgMutMult = this.hasMutator('mut_dyson_overload') ? 1.35 : 1.0;
      const skillDmg = sk.damage * enemyDmgMutMult;
      act.timer -= dt;

      if (act.phase === 'windup') {
        if (act.timer <= 0) {
          // Execute skill!
          if (sk.id === 'seismic_slam') {
            this.vfx.spawnExplosion(new THREE.Vector3(boss.x, 0.4, boss.z), sk.radius, '#ef4444');
            audioEngine.playExplosion(true);
            this.addCameraShake(0.95);
            if (dist2D(boss.x, boss.z, this.playerX, this.playerZ) <= sk.radius) {
              this.damagePlayer(skillDmg, boss.x, boss.z);
              this.playerStunTimer = Math.max(this.playerStunTimer, 1.1);
            }
            for (let t = this.towers.length - 1; t >= 0; t--) {
              const tw = this.towers[t];
              if (!tw || tw.hp <= 0) continue;
              if (dist2D(boss.x, boss.z, tw.x, tw.z) <= sk.radius) {
                this.damageTower(tw, skillDmg);
              }
            }
            if (dist2D(boss.x, boss.z, 0, 0) <= sk.radius + BEACON_COLLISION_RADIUS) {
              this.damageBeaconInternal(skillDmg);
            }
            boss.activeSkill = null;
          } else if (sk.id === 'rift_charge') {
            act.phase = 'active';
            act.timer = 1.05;
            audioEngine.playWaveStart(true);
          } else if (sk.id === 'brood_call') {
            const count = sk.summonCount ?? 6;
            const summonId = sk.summonEnemyId ?? 'skitterling';
            this.vfx.spawnShockwave(new THREE.Vector3(boss.x, 0.2, boss.z), sk.radius, '#ef4444', 0.6);
            audioEngine.playWaveStart(false);
            for (let k = 0; k < count; k++) {
              const ang = (k / count) * Math.PI * 2;
              this.spawnEnemyAt(
                summonId,
                clamp(boss.x + Math.cos(ang) * 4.2, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT),
                clamp(boss.z + Math.sin(ang) * 4.2, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT),
                1.0
              );
            }
            boss.activeSkill = null;
          } else if (sk.id === 'void_barrage') {
            audioEngine.playExplosion(true);
            this.addCameraShake(0.85);
            for (const spot of act.barrageSpots) {
              this.vfx.spawnExplosion(new THREE.Vector3(spot.x, 0.4, spot.z), sk.radius, '#dc2626');
              if (dist2D(spot.x, spot.z, this.playerX, this.playerZ) <= sk.radius) {
                this.damagePlayer(skillDmg, spot.x, spot.z);
              }
              for (let t = this.towers.length - 1; t >= 0; t--) {
                if (dist2D(spot.x, spot.z, this.towers[t].x, this.towers[t].z) <= sk.radius) {
                  this.damageTower(this.towers[t], skillDmg);
                }
              }
              if (dist2D(spot.x, spot.z, 0, 0) <= sk.radius + BEACON_COLLISION_RADIUS) {
                this.damageBeaconInternal(skillDmg * 0.7);
              }
            }
            boss.activeSkill = null;
          } else if (sk.id === 'annihilation_beam') {
            act.phase = 'active';
            act.timer = 2.6;
            act.beamTickAccum = 0;
            audioEngine.playOrbitalStrike();
          } else if (sk.id === 'hive_eclipse') {
            boss.shield += 450;
            this.vfx.spawnShockwave(new THREE.Vector3(boss.x, 1.2, boss.z), sk.radius, '#ec4899', 0.7);
            audioEngine.playOverclock();
            for (let k = 0; k < 4; k++) {
              const ang = (k / 4) * Math.PI * 2;
              this.spawnEnemyAt('mini_drone', boss.x + Math.cos(ang) * 4, boss.z + Math.sin(ang) * 4, 1.0);
            }
            for (let k = 0; k < 2; k++) {
              const ang = k * Math.PI + 0.7;
              this.spawnEnemyAt('phase_stalker', boss.x + Math.cos(ang) * 5, boss.z + Math.sin(ang) * 5, 1.0);
            }
            this.spawnFloatingText(boss.x, 4.5, boss.z, '+450 虚空护盾!', '#ec4899', 1.3);
            boss.activeSkill = null;
          } else if (sk.id === 'eclipse_spokes') {
            act.phase = 'active';
            act.timer = 2.8;
            act.beamTickAccum = 0;
            this.vfx.spawnTelegraphRing(new THREE.Vector3(boss.x, 0, boss.z), sk.radius, 2.8, '#ef4444');
            audioEngine.playOrbitalStrike();
            this.addCameraShake(0.9);
          } else if (sk.id === 'singularity_nova') {
            audioEngine.playExplosion(true);
            this.addCameraShake(0.95);
            for (const spot of act.barrageSpots) {
              this.vfx.spawnTracer(
                new THREE.Vector3(spot.x + 2.5, 24, spot.z - 2.5),
                new THREE.Vector3(spot.x, 0.4, spot.z),
                '#f59e0b',
                0.24
              );
              this.vfx.spawnExplosion(new THREE.Vector3(spot.x, 0.45, spot.z), sk.radius, '#c084fc');
              this.vfx.spawnShockwave(new THREE.Vector3(spot.x, 0.2, spot.z), sk.radius, '#f59e0b', 0.48);
              if (dist2D(spot.x, spot.z, this.playerX, this.playerZ) <= sk.radius) {
                this.damagePlayer(skillDmg, spot.x, spot.z);
              }
              for (let t = this.towers.length - 1; t >= 0; t--) {
                if (dist2D(spot.x, spot.z, this.towers[t].x, this.towers[t].z) <= sk.radius) {
                  this.damageTower(this.towers[t], skillDmg);
                }
              }
              if (dist2D(spot.x, spot.z, 0, 0) <= sk.radius + BEACON_COLLISION_RADIUS) {
                this.damageBeaconInternal(skillDmg * 0.65);
              }
            }
            boss.activeSkill = null;
          } else if (sk.id === 'void_legion') {
            boss.shield += 500;
            this.vfx.spawnShockwave(new THREE.Vector3(boss.x, 1.0, boss.z), sk.radius, '#c084fc', 0.72);
            this.vfx.spawnShockwave(new THREE.Vector3(boss.x, 0.4, boss.z), sk.radius * 0.75, '#f59e0b', 0.55);
            audioEngine.playOverclock();
            for (let k = 0; k < 3; k++) {
              const ang = (k / 3) * Math.PI * 2 + 0.4;
              this.spawnEnemyAt(
                'phase_stalker',
                clamp(boss.x + Math.cos(ang) * 5.2, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT),
                clamp(boss.z + Math.sin(ang) * 5.2, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT),
                1.0
              );
            }
            this.spawnFloatingText(boss.x, 4.8, boss.z, '+500 星蚀护盾!', '#f59e0b', 1.4);
            if (!boss.phase2Triggered) {
              this.triggerBossPhase2Enrage(boss);
            } else {
              this.showBanner(
                '星蚀卫队召令 · 虚空君主狂暴！',
                '3 名相位猎杀者降临 · 虚空君主获得 +500 护盾',
                '#f59e0b',
                4.0
              );
            }
            boss.activeSkill = null;
          } else {
            boss.activeSkill = null;
          }
        }
        return true;
      }

      // Active sustained phase ('rift_charge' or 'annihilation_beam')
      if (sk.id === 'rift_charge') {
        const chargeSpeed = 16.5;
        boss.x = clamp(boss.x + act.chargeDirX * chargeSpeed * dt, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
        boss.z = clamp(boss.z + act.chargeDirZ * chargeSpeed * dt, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
        boss.yaw = Math.atan2(act.chargeDirX, act.chargeDirZ);

        if (!act.chargeHitPlayer && dist2D(boss.x, boss.z, this.playerX, this.playerZ) <= sk.radius) {
          act.chargeHitPlayer = true;
          this.damagePlayer(skillDmg, boss.x, boss.z);
        }
        for (let t = this.towers.length - 1; t >= 0; t--) {
          const tower = this.towers[t];
          if (!act.chargeHitUids.has(tower.uid) && dist2D(boss.x, boss.z, tower.x, tower.z) <= sk.radius) {
            act.chargeHitUids.add(tower.uid);
            this.damageTower(tower, skillDmg);
          }
        }
        if (act.timer <= 0) {
          this.vfx.spawnShockwave(new THREE.Vector3(boss.x, 0.2, boss.z), 5.0, '#ef4444', 0.45);
          boss.activeSkill = null;
        }
        return true;
      }

      if (sk.id === 'annihilation_beam') {
        const progress = 1 - Math.max(0, act.timer / 2.6);
        const sweepAngle = act.beamStartAngle + (progress - 0.5) * (Math.PI / 3.5);
        boss.yaw = sweepAngle;
        const beamLen = sk.radius;
        const endX = boss.x + Math.sin(sweepAngle) * beamLen;
        const endZ = boss.z + Math.cos(sweepAngle) * beamLen;
        this.vfx.spawnTracer(
          new THREE.Vector3(boss.x, boss.y + 2.5, boss.z),
          new THREE.Vector3(endX, 0.5, endZ),
          '#ef4444',
          0.32
        );

        act.beamTickAccum += dt;
        if (act.beamTickAccum >= 0.25) {
          act.beamTickAccum -= 0.25;
          const dpsTick = 55 * 0.25 * enemyDmgMutMult;
          if (this.pointNearSegment2D(this.playerX, this.playerZ, boss.x, boss.z, endX, endZ, 1.8)) {
            this.damagePlayer(dpsTick, boss.x, boss.z);
          }
          for (let t = this.towers.length - 1; t >= 0; t--) {
            const tw = this.towers[t];
            if (this.pointNearSegment2D(tw.x, tw.z, boss.x, boss.z, endX, endZ, 1.8)) {
              this.damageTower(tw, dpsTick);
            }
          }
        }
        if (act.timer <= 0) {
          boss.activeSkill = null;
        }
        return true;
      }

      if (sk.id === 'eclipse_spokes') {
        const progress = 1 - Math.max(0, act.timer / 2.8);
        const baseAngle = act.beamStartAngle + progress * (Math.PI * 0.8);
        boss.yaw = baseAngle;
        const beamLen = 17.0;
        const originVec = new THREE.Vector3(boss.x, boss.y + 2.6, boss.z);

        const spokeEnds: Array<{ x: number; z: number }> = [];
        for (let s = 0; s < 4; s++) {
          const ang = baseAngle + s * (Math.PI / 2);
          const endX = boss.x + Math.sin(ang) * beamLen;
          const endZ = boss.z + Math.cos(ang) * beamLen;
          spokeEnds.push({ x: endX, z: endZ });
          this.vfx.spawnTracer(
            originVec,
            new THREE.Vector3(endX, 0.5, endZ),
            s % 2 === 0 ? '#f59e0b' : '#ef4444',
            0.34
          );
          this.vfx.spawnTracer(
            originVec,
            new THREE.Vector3(endX, 0.5, endZ),
            '#fde047',
            0.14
          );
        }

        act.beamTickAccum += dt;
        if (act.beamTickAccum >= 0.25) {
          act.beamTickAccum -= 0.25;
          this.addCameraShake(0.32);
          const tickDmg = Math.round(skillDmg * 0.24);
          let hitPlayer = false;
          const hitTowerUids = new Set<number>();

          for (const end of spokeEnds) {
            if (
              !hitPlayer &&
              this.pointNearSegment2D(this.playerX, this.playerZ, boss.x, boss.z, end.x, end.z, 1.75)
            ) {
              hitPlayer = true;
              this.damagePlayer(tickDmg, boss.x, boss.z);
              this.vfx.spawnBurst(new THREE.Vector3(this.playerX, 1.2, this.playerZ), '#f59e0b', 6, 7, 0.18);
            }
            for (let t = this.towers.length - 1; t >= 0; t--) {
              const tw = this.towers[t];
              if (
                !hitTowerUids.has(tw.uid) &&
                this.pointNearSegment2D(tw.x, tw.z, boss.x, boss.z, end.x, end.z, 1.75)
              ) {
                hitTowerUids.add(tw.uid);
                this.damageTower(tw, tickDmg);
              }
            }
            if (this.pointNearSegment2D(0, 0, boss.x, boss.z, end.x, end.z, BEACON_COLLISION_RADIUS + 0.8)) {
              this.damageBeaconInternal(tickDmg * 0.65);
            }
          }
        }
        if (act.timer <= 0) {
          boss.activeSkill = null;
        }
        return true;
      }

      return true;
    }

    // Try triggering an off-cooldown special attack when within engagement radius
    const distToCore = dist2D(boss.x, boss.z, 0, 0);
    const distToPlayer = dist2D(boss.x, boss.z, this.playerX, this.playerZ);
    if (distToCore > 38 && distToPlayer > 28) return false;

    const hpRatio = boss.hp / Math.max(1, boss.maxHp);
    for (const sk of cfg.specialAttacks) {
      if ((boss.skillCooldowns[sk.id] ?? 0) > 0) continue;
      if (sk.hpThreshold !== undefined && hpRatio > sk.hpThreshold) continue;

      boss.skillCooldowns[sk.id] = sk.cooldown * (boss.phase2Triggered ? 0.8 : 1.0);
      const targetX = distToPlayer < distToCore ? this.playerX : 0;
      const targetZ = distToPlayer < distToCore ? this.playerZ : 0;
      const dx = targetX - boss.x;
      const dz = targetZ - boss.z;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      boss.yaw = Math.atan2(dx, dz);

      const barrageSpots: Array<{ x: number; z: number }> = [];
      if (sk.id === 'seismic_slam') {
        this.vfx.spawnTelegraphRing(new THREE.Vector3(boss.x, 0, boss.z), sk.radius, sk.windup, '#ef4444');
        this.vfx.spawnTelegraphRing(new THREE.Vector3(boss.x, 0, boss.z), sk.radius * 0.52, sk.windup, '#fb923c');
      } else if (sk.id === 'rift_charge') {
        const midX = boss.x + (dx / d) * 8;
        const midZ = boss.z + (dz / d) * 8;
        this.vfx.spawnTelegraphRing(new THREE.Vector3(midX, 0, midZ), sk.radius * 1.4, sk.windup, '#f97316');
      } else if (sk.id === 'brood_call' || sk.id === 'hive_eclipse') {
        this.vfx.spawnTelegraphRing(new THREE.Vector3(boss.x, 0, boss.z), sk.radius, sk.windup, '#c084fc');
      } else if (sk.id === 'void_barrage') {
        barrageSpots.push({ x: this.playerX, z: this.playerZ });
        for (let k = 0; k < 4; k++) {
          const t = this.towers[k % Math.max(1, this.towers.length)];
          const sx = t ? t.x + (Math.random() - 0.5) * 3 : (Math.random() - 0.5) * 24;
          const sz = t ? t.z + (Math.random() - 0.5) * 3 : (Math.random() - 0.5) * 24;
          barrageSpots.push({ x: sx, z: sz });
        }
        for (const spot of barrageSpots) {
          this.vfx.spawnTelegraphRing(new THREE.Vector3(spot.x, 0, spot.z), sk.radius, sk.windup, '#dc2626');
        }
      } else if (sk.id === 'annihilation_beam') {
        this.vfx.spawnTelegraphRing(new THREE.Vector3(targetX, 0, targetZ), 4.5, sk.windup, '#ef4444');
      } else if (sk.id === 'eclipse_spokes') {
        this.vfx.spawnTelegraphRing(new THREE.Vector3(boss.x, 0, boss.z), sk.radius, sk.windup, '#f59e0b');
        this.vfx.spawnTelegraphRing(new THREE.Vector3(boss.x, 0, boss.z), 9.5, sk.windup, '#ef4444');
      } else if (sk.id === 'singularity_nova') {
        barrageSpots.push({ x: this.playerX, z: this.playerZ });
        barrageSpots.push({
          x: clamp(this.playerX + (Math.random() - 0.5) * 6.5, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT),
          z: clamp(this.playerZ + (Math.random() - 0.5) * 6.5, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT),
        });
        for (let k = 0; k < 4; k++) {
          const t = this.towers[k % Math.max(1, this.towers.length)];
          const sx = t ? t.x + (Math.random() - 0.5) * 3.5 : (Math.random() - 0.5) * 26;
          const sz = t ? t.z + (Math.random() - 0.5) * 3.5 : (Math.random() - 0.5) * 26;
          barrageSpots.push({ x: sx, z: sz });
        }
        for (const spot of barrageSpots) {
          this.vfx.spawnTelegraphRing(new THREE.Vector3(spot.x, 0, spot.z), sk.radius, sk.windup, '#c084fc');
        }
      } else if (sk.id === 'void_legion') {
        this.vfx.spawnTelegraphRing(new THREE.Vector3(boss.x, 0, boss.z), sk.radius, sk.windup, '#f59e0b');
      }

      boss.activeSkill = {
        skill: sk,
        timer: sk.windup,
        phase: 'windup',
        targetX,
        targetZ,
        barrageSpots,
        beamStartAngle: boss.yaw,
        beamTickAccum: 0,
        chargeDirX: dx / d,
        chargeDirZ: dz / d,
        chargeHitUids: new Set<number>(),
        chargeHitPlayer: false,
      };
      audioEngine.playAlert();
      return true;
    }

    return false;
  }

  private pointNearSegment2D(
    px: number,
    pz: number,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    threshold: number
  ): boolean {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 0.001) return dist2D(px, pz, ax, az) <= threshold;
    const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
    const cx = ax + abx * t;
    const cz = az + abz * t;
    return dist2D(px, pz, cx, cz) <= threshold;
  }

  // ==========================================================================
  // Damage Pipeline, Elemental Procs & Enemy Death Drops
  // ==========================================================================

  private applyBurnToEnemy(enemy: EnemyEntity, dps: number, duration: number): void {
    const stats = this.upgradeSystem.getStats();
    const maxStacks = (stats.flags['synergy_scorched_earth_evo'] ?? 0) > 0 ? 3 : 1;
    enemy.burnTimer = Math.max(enemy.burnTimer, duration);
    enemy.burnDps = Math.max(enemy.burnDps, dps);
    enemy.burnStacks = Math.min(maxStacks, enemy.burnStacks + 1);
  }

  private recordDamageForSource(sourceKey: DamageSourceKey, roundedDmg: number): void {
    const runRec = this.runDamageBySource[sourceKey];
    if (runRec) {
      runRec.damage += roundedDmg;
    } else {
      this.runDamageBySource[sourceKey] = { damage: roundedDmg, kills: 0 };
    }
    const waveRec = this.waveDamageBySource[sourceKey];
    if (waveRec) {
      waveRec.damage += roundedDmg;
    } else {
      this.waveDamageBySource[sourceKey] = { damage: roundedDmg, kills: 0 };
    }
  }

  private recordKillForSource(sourceKey: DamageSourceKey): void {
    const runRec = this.runDamageBySource[sourceKey];
    if (runRec) {
      runRec.kills += 1;
    } else {
      this.runDamageBySource[sourceKey] = { damage: 0, kills: 1 };
    }
    const waveRec = this.waveDamageBySource[sourceKey];
    if (waveRec) {
      waveRec.kills += 1;
    } else {
      this.waveDamageBySource[sourceKey] = { damage: 0, kills: 1 };
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    rawDamage: number,
    source: 'player' | 'tower',
    isCrit: boolean,
    sourceTower?: TowerEntity,
    textColor?: string,
    silentDot = false,
    armorIgnore = 0
  ): void {
    // Capture & immediately clear superweapon tag so nested chain kills never inherit it
    let sourceKey: DamageSourceKey | null = null;
    if (this.isSuperweaponDamage) {
      sourceKey = 'superweapon';
      this.isSuperweaponDamage = false;
    } else if (source === 'player') {
      sourceKey = 'player';
    } else if (sourceTower) {
      sourceKey = sourceTower.towerId;
    }

    if (enemy.hp <= 0) return;

    // Taking any damage immediately awakens a dormant Wasteland Guardian
    if (enemy.isGuardian && !enemy.guardianAggro) {
      this.aggroGuardian(enemy);
    }

    const cfg = ENEMIES[enemy.enemyId];
    const stats = this.upgradeSystem.getStats();

    // Armor + Armor Shred + Weapon/Railgun Armor Penetration
    const baseArmor = clamp(enemy.armor - stats.armorShred - enemy.tempArmorShred, 0, 0.75);
    const effArmor = baseArmor * (1 - clamp(armorIgnore, 0, 1));
    let dmg = rawDamage * (1 - effArmor);
    let effectiveCrit = isCrit;

    // Chilled / Brittle bonus damage
    const isChilledOrFrozen = enemy.chillTimer > 0 || enemy.freezeTimer > 0;
    if (isChilledOrFrozen) {
      dmg *= 1 + stats.chillBonusDamage + (enemy.brittleTimer > 0 ? 0.12 : 0);
    }

    // Factorio / Riftbreaker real tower crossfire synergies
    let synergyKind: 'brittle' | 'thermal' | null = null;
    if (!silentDot && !this.isDebugKill && source === 'tower' && sourceTower) {
      if (
        (sourceTower.towerId === 'arc_tesla' || sourceTower.towerId === 'railgun_spire') &&
        (isChilledOrFrozen || enemy.brittleTimer > 0)
      ) {
        synergyKind = 'brittle';
        dmg *= 1.35;
        effectiveCrit = true;
        sourceTower.synergyTriggers += 1;
        this.runStats.synergyTriggers = (this.runStats.synergyTriggers ?? 0) + 1;
        this.vfx.spawnBurst(
          new THREE.Vector3(enemy.x, enemy.y + 0.9, enemy.z),
          '#c084fc',
          5,
          7,
          0.18
        );
        if (this.simTime - this.lastBrittleTextTime >= SYNERGY_TEXT_COOLDOWN_SEC) {
          this.lastBrittleTextTime = this.simTime;
          this.spawnFloatingText(enemy.x, enemy.y + 2.45, enemy.z, '脆裂过载!', '#c084fc', 1.15);
        }
      } else if (sourceTower.towerId === 'plasma_mortar' && isChilledOrFrozen) {
        synergyKind = 'thermal';
        dmg *= 1.3;
        effectiveCrit = true;
        sourceTower.synergyTriggers += 1;
        this.runStats.synergyTriggers = (this.runStats.synergyTriggers ?? 0) + 1;
        this.vfx.spawnShockwave(
          new THREE.Vector3(enemy.x, 0.28, enemy.z),
          3.4,
          '#fb923c',
          0.34
        );
        if (this.simTime - this.lastThermalTextTime >= SYNERGY_TEXT_COOLDOWN_SEC) {
          this.lastThermalTextTime = this.simTime;
          this.spawnFloatingText(enemy.x, enemy.y + 2.45, enemy.z, '热能蒸爆!', '#fb923c', 1.15);
        }
      }
      if (synergyKind) {
        audioEngine.playSynergyReaction(synergyKind);
      }
    }

    // Executioner Optics bonus vs low HP or Bosses
    if (
      source === 'player' &&
      this.upgradeSystem.getOwnedStacks('executioner_optics') > 0 &&
      (cfg.isBoss || enemy.hp / enemy.maxHp <= 0.35)
    ) {
      dmg *= 1.15;
    }

    // V8: Glass Cannon Mutator (+45% player & tower damage)
    if (!this.isDebugKill && this.hasMutator('mut_glass_cannon')) {
      dmg *= 1.45;
    }

    const finalDamage = Math.max(1, dmg);

    let remaining = finalDamage;
    if (enemy.shield > 0) {
      const absorbed = Math.min(enemy.shield, remaining);
      enemy.shield -= absorbed;
      remaining -= absorbed;
    }
    enemy.hp -= remaining;

    const roundedDmg = Math.round(finalDamage);
    if (!this.isDebugKill && sourceKey) {
      this.recordDamageForSource(sourceKey, roundedDmg);
    }
    if (source === 'player') {
      this.runStats.damageDealtPlayer += roundedDmg;
      if (!this.isDebugKill) {
        this.playerDmgSamples.push({ t: this.simTime, dmg: finalDamage });
      }
    } else {
      this.runStats.damageDealtTowers += roundedDmg;
      if (!this.isDebugKill) {
        this.towerDmgSamples.push({ t: this.simTime, dmg: finalDamage });
      }
      if (sourceTower) {
        sourceTower.totalDamage += roundedDmg;
      }
    }

    if (!silentDot) {
      enemy.hitFlash = 1.0;
      enemy.rig.setHitFlash(1.0);
      audioEngine.playHit(effectiveCrit);

      const displayDmg = Math.round(finalDamage);
      if (displayDmg >= 2) {
        const col = effectiveCrit ? '#fde047' : textColor ?? '#f8fafc';
        this.spawnFloatingText(
          enemy.x + (Math.random() - 0.5) * 1.1,
          enemy.y + (cfg.isBoss ? 3.2 : 1.5),
          enemy.z + (Math.random() - 0.5) * 1.1,
          effectiveCrit ? `${displayDmg}!` : `${displayDmg}`,
          col,
          effectiveCrit ? (cfg.isBoss ? 1.38 : 1.28) : 0.92
        );
      }
      if (effectiveCrit && !this.isDebugKill) {
        if (source === 'player') {
          this.addCameraShake(cfg.isBoss ? 0.16 : 0.075);
        }
        if (cfg.isBoss && (enemy.hp <= 0 || finalDamage >= enemy.maxHp * 0.055)) {
          this.triggerHitStop(enemy.hp <= 0 ? 0.042 : 0.026);
        }
      }
    }

    enemy.rig.setHealthRatio(enemy.hp / Math.max(1, enemy.maxHp));

    // Boss Phase 2 Enrage at 50% HP
    if (
      cfg.isBoss &&
      !enemy.phase2Triggered &&
      enemy.hp > 0 &&
      enemy.hp <= enemy.maxHp * 0.5 &&
      !this.isDebugKill
    ) {
      this.triggerBossPhase2Enrage(enemy);
    }

    if (enemy.hp <= 0) {
      if (synergyKind) {
        this.vfx.spawnBurst(
          new THREE.Vector3(enemy.x, enemy.y + 1.0, enemy.z),
          synergyKind === 'brittle' ? '#7dd3fc' : '#fb923c',
          10,
          9,
          0.24
        );
        this.triggerHitStop(0.022);
      }
      this.handleEnemyKilled(enemy, source, sourceTower, sourceKey);
    }
  }

  private triggerBossPhase2Enrage(boss: EnemyEntity): void {
    boss.phase2Triggered = true;
    boss.speed *= 1.15;
    // Immediately reduce remaining cooldowns by 20%
    boss.attackTimer *= 0.8;
    for (const key of Object.keys(boss.skillCooldowns)) {
      boss.skillCooldowns[key] *= 0.8;
    }

    const cfg = ENEMIES[boss.enemyId];
    const pos = new THREE.Vector3(boss.x, 0.35, boss.z);
    this.vfx.spawnShockwave(pos, 14.5, '#ef4444', 0.85);
    this.vfx.spawnShockwave(pos, 9.5, '#fb923c', 0.6);
    this.vfx.spawnExplosion(new THREE.Vector3(boss.x, 1.8, boss.z), 6.5, '#dc2626');
    audioEngine.playWaveStart(true);
    this.addCameraShake(1.15);

    // Immediate burst shockwave around the enraged Boss (radius 10m)
    const burstRadius = 10.0;
    const burstDmg = Math.round(boss.damage * 0.65);
    if (dist2D(boss.x, boss.z, this.playerX, this.playerZ) <= burstRadius) {
      this.damagePlayer(burstDmg, boss.x, boss.z);
    }
    for (let t = this.towers.length - 1; t >= 0; t--) {
      const tw = this.towers[t];
      if (dist2D(boss.x, boss.z, tw.x, tw.z) <= burstRadius) {
        this.damageTower(tw, burstDmg);
      }
    }

    this.showBanner(
      '领主二阶段狂暴！',
      `${cfg.name} 进入过载形态 · 攻击节奏 +20%`,
      '#ef4444',
      4.2
    );
    this.spawnFloatingText(boss.x, 4.4, boss.z, 'PHASE II · 狂暴!', '#ef4444', 1.5);
    this.broadcastSnapshot();
  }

  private handleEnemyKilled(
    enemy: EnemyEntity,
    source: 'player' | 'tower',
    sourceTower?: TowerEntity,
    sourceKey?: DamageSourceKey | null
  ): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx < 0) return;
    this.enemies.splice(idx, 1);

    const cfg = ENEMIES[enemy.enemyId];
    const diffCfg = DIFFICULTIES[this.difficulty];
    const stats = this.upgradeSystem.getStats();

    this.entitiesRoot.remove(enemy.rig.group);
    disposeObject3D(enemy.rig.group);

    const mutMult = this.getMutatorChronoMult();
    const scrapMutMult = this.hasMutator('mut_swarm_surge') ? 1.15 : 1.0;
    const crystalMutMult = this.hasMutator('mut_iron_shell') ? 1.18 : 1.0;
    const swChargeMutMult = this.hasMutator('mut_dyson_overload') ? 1.4 : 1.0;

    this.runStats.enemiesKilled += 1;
    if (!this.isDebugKill) {
      this.comboCount += 1;
      this.comboTimer = COMBO_DURATION;
      this.reportBountyProgress('kill_enemies_60', 1, 'add');
      this.reportBountyProgress('combo_20', this.comboCount, 'max');

      // V12.0 Combo Milestones (10 / 25 / 50)
      if (this.comboCount >= 50 && this.lastComboMilestone < 50) {
        this.lastComboMilestone = 50;
        audioEngine.playComboMilestone(50);
        this.spawnFloatingText(this.playerX, 3.15, this.playerZ, '👑 50连杀 · 战神降临!', '#fde047', 1.45);
      } else if (this.comboCount >= 25 && this.lastComboMilestone < 25) {
        this.lastComboMilestone = 25;
        audioEngine.playComboMilestone(25);
        this.spawnFloatingText(this.playerX, 2.95, this.playerZ, '⚡ 25连杀 · 火力全开!', '#fb923c', 1.32);
      } else if (this.comboCount >= 10 && this.lastComboMilestone < 10) {
        this.lastComboMilestone = 10;
        audioEngine.playComboMilestone(10);
        this.spawnFloatingText(this.playerX, 2.8, this.playerZ, '🔥 10连杀!', '#facc15', 1.2);
      }

      // V12.0 FEVER OVERDRIVE ignition & kill extension (+0.35s, cap +4.0s)
      if (this.feverTimer > 0) {
        if (this.feverBonusAdded < 4.0) {
          const addSec = Math.min(0.35, 4.0 - this.feverBonusAdded);
          this.feverTimer += addSec;
          this.feverBonusAdded += addSec;
        }
      } else if (this.comboCount >= 20 && this.feverCooldownLock <= 0) {
        this.igniteFeverOverdrive();
      }

      const chargeGain =
        (cfg.isBoss
          ? SUPERWEAPON_CONSTANTS.bossKillCharge
          : enemy.eliteAffix
            ? SUPERWEAPON_CONSTANTS.eliteKillCharge
            : SUPERWEAPON_CONSTANTS.killCharge) * swChargeMutMult;
      this.superweaponCharge = Math.min(
        SUPERWEAPON_CONSTANTS.maxCharge,
        this.superweaponCharge + chargeGain
      );
    }
    const baseKillScore = cfg.isBoss ? 2500 : cfg.xpDrop * 4;
    this.runStats.score += Math.round(baseKillScore * this.getComboScoreMultiplier() * mutMult);
    if (cfg.isBoss) {
      this.runStats.bossesKilled += 1;
      this.triggerHitStop(0.042);
      const bossChrono = Math.round(cfg.chronoShardDrop * diffCfg.chronoShardMult * mutMult);
      this.runStats.chronoShardsEarned += bossChrono;
      this.spawnFloatingText(enemy.x, 3.6, enemy.z, `+${bossChrono} 时空碎片!`, '#fde047', 1.45);
      if (enemy.enemyId === 'rift_behemoth') {
        this.tryUnlockAchievement('ach_titan_slayer');
      } else if (enemy.enemyId === 'overlord_leviathan') {
        this.tryUnlockAchievement('ach_dawn_of_terra');
      } else if (enemy.enemyId === 'void_sovereign') {
        this.tryUnlockAchievement('ach_sovereign_bane');
        this.rollAndGrantWaveGearDrop(15);
      }
      // Drop music back to night if no other boss remains
      if (!this.enemies.some((e) => ENEMIES[e.enemyId].isBoss)) {
        audioEngine.setGameIntensity('night');
      }
    }
    if (sourceTower) {
      sourceTower.kills += 1;
    }
    if (!this.isDebugKill && sourceKey) {
      this.recordKillForSource(sourceKey);
    }

    // Lifesteal on kill
    if (stats.lifestealOnKill > 0 && (source === 'player' || this.playerHp < this.playerMaxHp)) {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + stats.lifestealOnKill);
    }

    // V12.1 Golden Loot Scarab Jackpot Kill Piñata!
    if (enemy.isGoldenLoot) {
      // Fountain of 16 magnetized loot orbs (6 Scrap + 5 Crystal + 5 XP)
      const fountainKinds: ReadonlyArray<'scrap' | 'crystal' | 'xp'> = [
        'scrap', 'crystal', 'xp', 'scrap',
        'crystal', 'xp', 'scrap', 'crystal',
        'xp', 'scrap', 'crystal', 'xp',
        'scrap', 'crystal', 'xp', 'scrap',
      ];
      for (let k = 0; k < fountainKinds.length; k++) {
        const kind = fountainKinds[k];
        const ang = (k / fountainKinds.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const spread = 0.8 + (k % 3) * 0.65;
        const ox = clamp(enemy.x + Math.cos(ang) * spread, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
        const oz = clamp(enemy.z + Math.sin(ang) * spread, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
        const amt =
          kind === 'scrap'
            ? Math.max(8, Math.round(12 * stats.scrapGainMult * diffCfg.resourceDropMult))
            : kind === 'crystal'
              ? Math.max(2, Math.round(3 * stats.crystalGainMult * diffCfg.resourceDropMult))
              : Math.max(12, Math.round(18 * stats.xpGainMult * diffCfg.xpMult));
        const beforeLen = this.pickups.length;
        this.spawnPickup(kind, ox, oz, amt);
        if (this.pickups.length > beforeLen) {
          this.pickups[this.pickups.length - 1].magnetized = true;
        }
      }

      // Immediate +15 Chrono Shards committed to MetaStore (avoid double-commit at run end)
      this.runStats.chronoShardsEarned += 15;
      this.chronoAlreadyCommitted += 15;
      metaStore.addChronoShards(15);

      this.vfx.spawnShockwave(new THREE.Vector3(enemy.x, 0.25, enemy.z), 8.5, '#fde047', 0.72);
      this.vfx.spawnExplosion(new THREE.Vector3(enemy.x, 1.0, enemy.z), 5.5, '#fbbf24');
      this.addCameraShake(0.72);
      audioEngine.playJackpotFanfare();
      this.spawnFloatingText(
        enemy.x,
        3.2,
        enemy.z,
        '💰 击杀黄金宝藏虫！+15碎片 · 欧皇3选2！',
        '#fde047',
        1.48
      );
      this.reportBountyProgress('golden_loot_1', 1, 'add');
      if (!this.isDebugKill) {
        this.openDraft('golden_loot', true);
      }
      return;
    }

    // Cryo Shatter 4pc Evolution: chilled/frozen enemies explode in Frost Shatter Nova!
    if (
      !this.isDebugKill &&
      (stats.flags['synergy_cryo_shatter_evo'] ?? 0) > 0 &&
      (enemy.chillTimer > 0 || enemy.freezeTimer > 0) &&
      this.cryoShatterDepth < 3
    ) {
      this.vfx.spawnShockwave(new THREE.Vector3(enemy.x, 0.2, enemy.z), 4.5, '#22d3ee', 0.45);
      audioEngine.playCryoPulse();
      this.cryoShatterDepth += 1;
      try {
        const shatterTargets = this.enemies.slice();
        for (let j = 0; j < shatterTargets.length; j++) {
          const other = shatterTargets[j];
          if (!other || other.hp <= 0) continue;
          if (dist2D(enemy.x, enemy.z, other.x, other.z) <= 4.5) {
            other.freezeTimer = Math.max(other.freezeTimer, 1.2);
            other.chillTimer = Math.max(other.chillTimer, 2.5);
            other.chillStrength = Math.max(other.chillStrength, 0.45);
            this.damageEnemy(other, 95, 'player', false, undefined, '#22d3ee');
          }
        }
      } finally {
        this.cryoShatterDepth = Math.max(0, this.cryoShatterDepth - 1);
      }
    }

    // V6 Void Cataclysm 2pc/4pc Set Bonus: Violet Void Nova splash on enemy death
    const voidNovaTier = stats.flags['set_void_death_nova'] ?? 0;
    if (!this.isDebugKill && voidNovaTier > 0 && this.voidNovaDepth < 3) {
      const novaRadius = voidNovaTier >= 2 ? 5.2 : 3.4;
      const novaDmg = Math.round(stats.playerDamage * (voidNovaTier >= 2 ? 1.8 : 0.95));
      this.vfx.spawnExplosion(new THREE.Vector3(enemy.x, 0.55, enemy.z), novaRadius * 0.85, '#c084fc');
      this.vfx.spawnShockwave(new THREE.Vector3(enemy.x, 0.22, enemy.z), novaRadius, '#a855f7', 0.45);
      this.voidNovaDepth += 1;
      try {
        const novaTargets = this.enemies.slice();
        for (let j = 0; j < novaTargets.length; j++) {
          const other = novaTargets[j];
          if (!other || other.hp <= 0) continue;
          if (
            dist2D(enemy.x, enemy.z, other.x, other.z) <=
            novaRadius + ENEMIES[other.enemyId].collisionRadius
          ) {
            this.damageEnemy(other, novaDmg, 'player', false, undefined, '#c084fc');
          }
        }
      } finally {
        this.voidNovaDepth = Math.max(0, this.voidNovaDepth - 1);
      }
    }

    // Scorched Earth 4pc Evolution: burning spreads on death
    if ((stats.flags['synergy_scorched_earth_evo'] ?? 0) > 0 && enemy.burnTimer > 0) {
      for (const other of this.enemies) {
        if (dist2D(enemy.x, enemy.z, other.x, other.z) <= 4.5) {
          this.applyBurnToEnemy(other, enemy.burnDps, 3.0);
        }
      }
    }

    // Void Carrier death burst spawns mini_drones
    if (cfg.deathSpawnCount && cfg.spawnEnemyId) {
      for (let k = 0; k < cfg.deathSpawnCount; k++) {
        const ang = (k / cfg.deathSpawnCount) * Math.PI * 2;
        this.spawnEnemyAt(cfg.spawnEnemyId, enemy.x + Math.cos(ang) * 1.4, enemy.z + Math.sin(ang) * 1.4, 1.0);
      }
    }

    // Death VFX & Audio
    audioEngine.playEnemyDeath(cfg.isBoss, this.comboCount);
    if (cfg.isBoss) {
      this.vfx.spawnExplosion(new THREE.Vector3(enemy.x, 1.8, enemy.z), 8.5, cfg.accentColor);
      this.addCameraShake(1.2);
    } else {
      this.vfx.spawnBurst(new THREE.Vector3(enemy.x, enemy.y + 0.8, enemy.z), cfg.accentColor, 10, 8, 0.22);
    }

    // Spawn magnetized loot orbs
    if (cfg.xpDrop > 0) {
      this.spawnPickup('xp', enemy.x, enemy.z, Math.round(cfg.xpDrop * stats.xpGainMult * diffCfg.xpMult));
    }
    if (cfg.scrapDrop > 0) {
      this.spawnPickup(
        'scrap',
        enemy.x,
        enemy.z,
        Math.max(
          1,
          Math.round(cfg.scrapDrop * stats.scrapGainMult * diffCfg.resourceDropMult * scrapMutMult)
        )
      );
    }
    if (cfg.crystalDrop > 0) {
      this.spawnPickup(
        'crystal',
        enemy.x,
        enemy.z,
        Math.max(
          1,
          Math.round(
            cfg.crystalDrop * stats.crystalGainMult * diffCfg.resourceDropMult * crystalMutMult
          )
        )
      );
    }
    if (this.playerHp < this.playerMaxHp * 0.78 && Math.random() < (cfg.isBoss ? 1.0 : 0.08)) {
      this.spawnPickup('heal', enemy.x, enemy.z, Math.round(this.playerMaxHp * 0.16));
    }

    // Living Wasteland Guardian bonus bounty (+12 Scrap, +4 Crystal, +25 XP)
    if (enemy.isGuardian) {
      this.spawnPickup('scrap', enemy.x, enemy.z, 12);
      this.spawnPickup('crystal', enemy.x, enemy.z, 4);
      this.spawnPickup('xp', enemy.x, enemy.z, 25);
      this.spawnFloatingText(enemy.x, 2.6, enemy.z, '守卫击破! +12废料 +4晶核', '#f59e0b', 1.15);
    }

    // V7 Elite Variant bonus bounty (Crystal, XP, Chrono Shards + Achievement)
    if (enemy.eliteAffix) {
      this.triggerHitStop(0.026);
      const affix = ELITE_AFFIXES[enemy.eliteAffix];
      const bonusChrono = Math.max(1, Math.round(affix.bonusChrono * diffCfg.chronoShardMult * mutMult));
      const bonusCrystal = Math.max(
        1,
        Math.round(affix.bonusCrystal * stats.crystalGainMult * diffCfg.resourceDropMult * crystalMutMult)
      );
      const bonusXp = Math.max(1, Math.round(affix.bonusXp * stats.xpGainMult * diffCfg.xpMult));
      this.spawnPickup('crystal', enemy.x, enemy.z, bonusCrystal);
      this.spawnPickup('xp', enemy.x, enemy.z, bonusXp);
      this.runStats.chronoShardsEarned += bonusChrono;
      this.runStats.score += Math.round(450 * this.getComboScoreMultiplier() * mutMult);
      this.elitesKilledThisRun += 1;
      this.spawnFloatingText(
        enemy.x,
        2.9,
        enemy.z,
        `★ 击杀精英 (+${bonusChrono} 碎片)`,
        affix.accentColor,
        1.28
      );
      this.vfx.spawnShockwave(new THREE.Vector3(enemy.x, 0.25, enemy.z), 4.2, affix.accentColor, 0.48);
      if (this.elitesKilledThisRun >= 5) {
        this.tryUnlockAchievement('ach_elite_hunter');
      }
    }

    // V8 Ancient Star-Vault Warden tracking
    if (enemy.vaultId) {
      const vault = this.worldVaults.find((v) => v.config.id === enemy.vaultId);
      if (vault && vault.state === 'awakened') {
        const wIdx = vault.wardenUids.indexOf(enemy.uid);
        if (wIdx >= 0) {
          vault.wardenUids.splice(wIdx, 1);
        }
        if (vault.wardenUids.length === 0) {
          this.completeVaultUnlock(vault);
        }
      }
    }
  }

  private triggerChainLightningProc(
    originEnemy: EnemyEntity,
    source: 'player' | 'tower',
    sourceTower?: TowerEntity
  ): void {
    const stats = this.upgradeSystem.getStats();
    const hops = 2 + stats.towerChainBonus;
    const baseDmg = Math.max(25, stats.chainLightningDamage);
    const visited = new Set<number>([originEnemy.uid]);
    let prevPos = new THREE.Vector3(originEnemy.x, originEnemy.y + 0.9, originEnemy.z);
    let refX = originEnemy.x;
    let refZ = originEnemy.z;

    audioEngine.playTeslaZap();

    for (let h = 0; h < hops; h++) {
      let next: EnemyEntity | null = null;
      let bestSq = 8.0 * 8.0;
      for (const cand of this.enemies) {
        if (visited.has(cand.uid) || cand.hp <= 0) continue;
        const dSq = distSq2D(refX, refZ, cand.x, cand.z);
        if (dSq < bestSq) {
          bestSq = dSq;
          next = cand;
        }
      }
      if (!next) break;
      visited.add(next.uid);
      const nextPos = new THREE.Vector3(next.x, next.y + 0.9, next.z);
      this.vfx.spawnLightning(prevPos, nextPos, '#a855f7');
      refX = next.x;
      refZ = next.z;
      prevPos = nextPos;
      this.damageEnemy(next, baseDmg * Math.pow(0.85, h), source, false, sourceTower, '#c084fc');
    }
  }

  // ==========================================================================
  // Projectiles Update
  // ==========================================================================

  private updateProjectiles(dt: number): void {
    const stats = this.upgradeSystem.getStats();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.age += dt;

      let remove = proj.age >= proj.maxAge;

      if (proj.kind === 'mortar') {
        // Parabolic Mortar Trajectory
        proj.flightTime += dt;
        const t = clamp(proj.flightTime / Math.max(0.05, proj.flightDuration), 0, 1);
        proj.x = lerp(proj.startX, proj.targetX, t);
        proj.z = lerp(proj.startZ, proj.targetZ, t);
        const arcPeak = 6.5 + dist2D(proj.startX, proj.startZ, proj.targetX, proj.targetZ) * 0.24;
        proj.y = 1.6 * (1 - t) + Math.sin(t * Math.PI) * arcPeak;
        proj.mesh.position.set(proj.x, proj.y, proj.z);

        if (t >= 1) {
          remove = true;
          const impactPos = new THREE.Vector3(proj.targetX, 0.2, proj.targetZ);
          this.vfx.spawnExplosion(impactPos, proj.splashRadius, '#fb923c');
          audioEngine.playExplosion(false);
          this.addCameraShake(0.24);

          const sourceTower =
            proj.sourceTowerUid !== undefined
              ? this.towers.find((tw) => tw.uid === proj.sourceTowerUid)
              : undefined;

          for (let eIdx = this.enemies.length - 1; eIdx >= 0; eIdx--) {
            const enemy = this.enemies[eIdx];
            if (!enemy || enemy.hp <= 0) continue;
            if (
              dist2D(proj.targetX, proj.targetZ, enemy.x, enemy.z) <=
              proj.splashRadius + ENEMIES[enemy.enemyId].collisionRadius
            ) {
              if (proj.applyBurnDps > 0) {
                this.applyBurnToEnemy(enemy, proj.applyBurnDps, proj.applyBurnDuration);
              }
              if (proj.applyArmorShred > 0) {
                enemy.tempArmorShred = Math.max(enemy.tempArmorShred, proj.applyArmorShred);
                enemy.tempArmorShredTimer = 4.0;
              }
              this.damageEnemy(enemy, proj.damage, 'tower', false, sourceTower, '#fb923c');
            }
          }

          if ((stats.flags['explosions_leave_napalm'] ?? 0) > 0) {
            this.spawnNapalmZone(
              proj.targetX,
              proj.targetZ,
              proj.splashRadius * 0.72,
              Math.max(20, proj.applyBurnDps || stats.burnDpsBonus),
              3.5
            );
          }
        }
      } else {
        // Linear Bullet / Acid / Void Orb
        proj.x += proj.vx * dt;
        proj.z += proj.vz * dt;
        proj.mesh.position.set(proj.x, proj.y, proj.z);

        if (proj.owner === 'enemy') {
          // Check hit on Player
          if (dist2D(proj.x, proj.z, this.playerX, this.playerZ) <= PLAYER_RADIUS + 0.45) {
            this.damagePlayer(proj.damage, proj.startX, proj.startZ);
            remove = true;
          }
          // Check hit on Towers
          if (!remove) {
            for (let tIdx = this.towers.length - 1; tIdx >= 0; tIdx--) {
              const tw = this.towers[tIdx];
              if (dist2D(proj.x, proj.z, tw.x, tw.z) <= TOWERS[tw.towerId].footprintRadius + 0.4) {
                this.damageTower(tw, proj.damage);
                remove = true;
                break;
              }
            }
          }
          // Check hit on Beacon
          if (!remove && dist2D(proj.x, proj.z, 0, 0) <= BEACON_COLLISION_RADIUS) {
            this.damageBeaconInternal(proj.damage);
            remove = true;
          }
          if (remove) {
            this.vfx.spawnBurst(
              new THREE.Vector3(proj.x, 0.9, proj.z),
              proj.kind === 'acid' ? '#a3e635' : '#ec4899',
              8,
              6,
              0.2
            );
          }
        } else {
          // Friendly projectile: check enemies
          const sourceTower =
            proj.sourceTowerUid !== undefined
              ? this.towers.find((tw) => tw.uid === proj.sourceTowerUid)
              : undefined;

          for (let eIdx = this.enemies.length - 1; eIdx >= 0; eIdx--) {
            const enemy = this.enemies[eIdx];
            if (!enemy || enemy.hp <= 0) continue;
            if (proj.hitEnemyIds.has(enemy.uid)) continue;
            const hitR = ENEMIES[enemy.enemyId].collisionRadius + 0.42;
            if (distSq2D(proj.x, proj.z, enemy.x, enemy.z) <= hitR * hitR) {
              proj.hitEnemyIds.add(enemy.uid);

              if (proj.applyChill) {
                enemy.chillTimer = Math.max(enemy.chillTimer, 2.0);
                enemy.chillStrength = Math.max(enemy.chillStrength, 0.2);
              }
              if (proj.applyBurnDps > 0) {
                this.applyBurnToEnemy(enemy, proj.applyBurnDps, proj.applyBurnDuration);
              }
              if (proj.applyArmorShred > 0) {
                enemy.tempArmorShred = Math.max(enemy.tempArmorShred, proj.applyArmorShred);
                enemy.tempArmorShredTimer = 3.0;
              }

              const hitX = enemy.x;
              const hitZ = enemy.z;
              // Shotgun / kinetic knockback impulse
              if (proj.knockback && proj.knockback > 0) {
                const pSpeed = Math.hypot(proj.vx, proj.vz);
                if (pSpeed > 0.01) {
                  const isBoss = ENEMIES[enemy.enemyId].isBoss;
                  const pushDist = proj.knockback * (isBoss ? 0.08 : 0.42);
                  enemy.x = clamp(
                    enemy.x + (proj.vx / pSpeed) * pushDist,
                    -ARENA_PLAYABLE_LIMIT,
                    ARENA_PLAYABLE_LIMIT
                  );
                  enemy.z = clamp(
                    enemy.z + (proj.vz / pSpeed) * pushDist,
                    -ARENA_PLAYABLE_LIMIT,
                    ARENA_PLAYABLE_LIMIT
                  );
                }
              }

              this.damageEnemy(
                enemy,
                proj.damage,
                proj.owner,
                proj.isCrit,
                sourceTower,
                undefined,
                false,
                proj.armorIgnore ?? 0
              );

              if (proj.triggerChainChance > 0 && Math.random() < proj.triggerChainChance) {
                this.triggerChainLightningProc(enemy, proj.owner, sourceTower);
              } else if (
                proj.owner === 'player' &&
                proj.isCrit &&
                (stats.flags['valkyrie_q_crit_arc'] ?? 0) > 0
              ) {
                this.triggerValkyrieCritArc(enemy, Math.max(24, proj.damage * 0.45));
              }

              // Stormfront 4pc Evolution: Sky Bolt on every 5th player shot!
              if (proj.triggerSkyBolt) {
                proj.triggerSkyBolt = false;
                this.vfx.spawnLightning(
                  new THREE.Vector3(hitX, 26, hitZ),
                  new THREE.Vector3(hitX, 0.4, hitZ),
                  '#c084fc'
                );
                this.vfx.spawnShockwave(new THREE.Vector3(hitX, 0.2, hitZ), 4.2, '#a855f7', 0.42);
                audioEngine.playTeslaZap();
                for (let k = this.enemies.length - 1; k >= 0; k--) {
                  const boltTarget = this.enemies[k];
                  if (!boltTarget || boltTarget.hp <= 0) continue;
                  if (dist2D(hitX, hitZ, boltTarget.x, boltTarget.z) <= 4.2) {
                    this.damageEnemy(boltTarget, 120, 'player', true, undefined, '#c084fc');
                  }
                }
              }

              if (proj.pierceRemaining > 0) {
                proj.pierceRemaining--;
              } else {
                remove = true;
                break;
              }
            }
          }

          // Player bullets can also mine Resource Nodes & crack Relic Pods!
          if (!remove && proj.owner === 'player') {
            const miningMult = WEAPON_MODES[this.weaponMode].miningMult;
            for (let nIdx = this.resourceNodes.length - 1; nIdx >= 0; nIdx--) {
              const node = this.resourceNodes[nIdx];
              if (node.kind === 'field_log') continue;
              if (distSq2D(proj.x, proj.z, node.x, node.z) <= 1.65 * 1.65) {
                this.damageResourceNode(node, proj.damage * miningMult);
                remove = true;
                break;
              }
            }
          }
        }
      }

      if (remove) {
        this.entitiesRoot.remove(proj.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  // ==========================================================================
  // Exploration, Scavenging Nodes, Relics & 8 Field Logs
  // ==========================================================================

  private populateWastelandNodes(): void {
    // 1. Place all 8 canonical Field Logs (skipping already-unlocked ones? Keep them all discoverable per run for rewards, highlight undiscovered!)
    for (const log of FIELD_LOGS) {
      const [lx, lz] = log.worldPos;
      if (!this.combatArt) continue;
      const rig = this.combatArt.createResourceNodeMesh('field_log');
      rig.group.position.set(lx, 0, lz);
      rig.group.visible =
        distSq2D(lx, lz, this.cameraTarget.x, this.cameraTarget.z) <= RESOURCE_NODE_CULL_DIST_SQ;
      this.entitiesRoot.add(rig.group);
      this.resourceNodes.push({
        uid: this.uidCounter++,
        kind: 'field_log',
        x: lx,
        z: lz,
        hp: 100,
        maxHp: 100,
        hitFlash: 0,
        scrapAmount: log.rewardScrap,
        crystalAmount: log.rewardCrystal,
        fieldLog: log,
        rig,
      });
    }

    // 2. Populate Scrap Wrecks, Aether Crystal Clusters, and 5 Relic Drop Pods across the 4 Biomes
    this.spawnBiomeResourceBatch(24, 18, 5);
    // 3. Populate Living Wasteland Day Guardians near outer-biome Relics & Crystal clusters
    this.spawnWastelandGuardians();
  }

  private replenishWastelandNodes(): void {
    const scrapCount = this.resourceNodes.filter((n) => n.kind === 'scrap').length;
    const crystalCount = this.resourceNodes.filter((n) => n.kind === 'crystal').length;
    const relicCount = this.resourceNodes.filter((n) => n.kind === 'relic').length;

    const addScrap = Math.max(0, 22 - scrapCount);
    const addCrystal = Math.max(0, 16 - crystalCount);
    const addRelic = relicCount < 4 ? 1 : 0;

    if (addScrap > 0 || addCrystal > 0 || addRelic > 0) {
      this.spawnBiomeResourceBatch(addScrap, addCrystal, addRelic);
    }
  }

  private spawnBiomeResourceBatch(scrapTarget: number, crystalTarget: number, relicTarget: number): void {
    const pickWeightedBiome = (kind: 'scrap' | 'crystal' | 'relic') => {
      let total = 0;
      for (const b of BIOME_LIST) {
        total += kind === 'scrap' ? b.scrapNodeDensity : kind === 'crystal' ? b.crystalNodeDensity : b.relicChance;
      }
      let r = Math.random() * total;
      for (const b of BIOME_LIST) {
        r -= kind === 'scrap' ? b.scrapNodeDensity : kind === 'crystal' ? b.crystalNodeDensity : b.relicChance;
        if (r <= 0) return b;
      }
      return BIOME_LIST[0];
    };

    const trySpawnNode = (kind: 'scrap' | 'crystal' | 'relic'): void => {
      const biome = pickWeightedBiome(kind);
      const minR = kind === 'relic' ? 38 : Math.max(29, biome.innerRadius + 4);
      const maxR = Math.min(81, biome.outerRadius - 3);
      const centerRad = (biome.sectorAngleDeg * Math.PI) / 180;

      for (let attempt = 0; attempt < 25; attempt++) {
        // Quadrant sign matching Three.js Y-up (+X East, -Z North)
        const angleOffset = (Math.random() - 0.5) * (Math.PI * 0.42);
        const angle = centerRad + angleOffset;
        const r = minR + Math.random() * (maxR - minR);
        const x = clamp(Math.cos(angle) * r, -82, 82);
        const z = clamp(-Math.sin(angle) * r, -82, 82); // +90 deg = North = -Z

        if (!this.isValidResourceSpot(x, z)) continue;

        if (!this.combatArt) continue;
        const rig = this.combatArt.createResourceNodeMesh(kind);
        rig.group.position.set(x, 0, z);
        if (x * x + z * z > 52 * 52) {
          rig.group.traverse((o) => {
            if (o instanceof THREE.Mesh) o.castShadow = false;
          });
        }
        rig.group.visible =
          distSq2D(x, z, this.cameraTarget.x, this.cameraTarget.z) <= RESOURCE_NODE_CULL_DIST_SQ;
        this.entitiesRoot.add(rig.group);

        const hazardScale = 1 + (biome.hazardLevel - 1) * 0.2;
        this.resourceNodes.push({
          uid: this.uidCounter++,
          kind,
          x,
          z,
          hp: kind === 'relic' ? 60 : kind === 'crystal' ? 75 : 65,
          maxHp: kind === 'relic' ? 60 : kind === 'crystal' ? 75 : 65,
          hitFlash: 0,
          scrapAmount: kind === 'scrap' ? Math.round((26 + Math.random() * 14) * hazardScale) : kind === 'relic' ? 30 : 0,
          crystalAmount: kind === 'crystal' ? Math.round((9 + Math.random() * 6) * hazardScale) : kind === 'relic' ? 12 : 0,
          rig,
        });
        return;
      }
    };

    for (let i = 0; i < scrapTarget; i++) trySpawnNode('scrap');
    for (let i = 0; i < crystalTarget; i++) trySpawnNode('crystal');
    for (let i = 0; i < relicTarget; i++) trySpawnNode('relic');
  }

  private isValidResourceSpot(x: number, z: number): boolean {
    if (dist2D(0, 0, x, z) < 30) return false;
    // Keep cardinal causeways clear
    if (Math.abs(x) < 4.5 || Math.abs(z) < 4.5) return false;
    for (const obs of this.environment.obstacles) {
      if (dist2D(x, z, obs.x, obs.z) < obs.radius + 3.0) return false;
    }
    for (const n of this.resourceNodes) {
      if (dist2D(x, z, n.x, n.z) < 5.5) return false;
    }
    for (const r of WORLD_RELAYS) {
      if (dist2D(x, z, r.worldPos[0], r.worldPos[1]) < 7.5) return false;
    }
    for (const v of WORLD_VAULTS) {
      if (dist2D(x, z, v.worldPos[0], v.worldPos[1]) < 7.5) return false;
    }
    return true;
  }

  private damageResourceNode(node: ResourceNodeEntity, damage: number): void {
    node.hp -= damage;
    node.hitFlash = 1.0;
    node.rig.setHitFlash(1.0);
    audioEngine.playMineHit();
    this.vfx.spawnBurst(
      new THREE.Vector3(node.x, 0.9, node.z),
      node.kind === 'crystal' ? '#22d3ee' : node.kind === 'relic' ? '#fde047' : '#fb923c',
      6,
      6,
      0.2
    );

    if (node.hp <= 0) {
      this.harvestResourceNode(node);
    }
  }

  private harvestResourceNode(node: ResourceNodeEntity): void {
    const idx = this.resourceNodes.indexOf(node);
    if (idx < 0) return;
    this.resourceNodes.splice(idx, 1);

    this.entitiesRoot.remove(node.rig.group);
    disposeObject3D(node.rig.group);

    const stats = this.upgradeSystem.getStats();
    const diffCfg = DIFFICULTIES[this.difficulty];

    if (node.kind === 'relic') {
      this.runStats.relicsOpened += 1;
      this.runStats.score += 350;
      if (this.runStats.relicsOpened >= 3) {
        this.tryUnlockAchievement('ach_relic_hunter');
      }
      const bonusScrap = Math.round(node.scrapAmount * stats.scrapGainMult * diffCfg.resourceDropMult);
      const bonusCrystal = Math.round(node.crystalAmount * stats.crystalGainMult * diffCfg.resourceDropMult);
      if (bonusScrap > 0) this.spawnPickup('scrap', node.x, node.z, bonusScrap);
      if (bonusCrystal > 0) this.spawnPickup('crystal', node.x, node.z, bonusCrystal);

      this.vfx.spawnLevelUpPillar(new THREE.Vector3(node.x, 0, node.z));
      audioEngine.playLevelUp();
      this.narrative.trigger('relic_discovered');
      this.spawnFloatingText(node.x, 2.8, node.z, '遗物解码!', '#fde047', 1.35);
      this.enqueueDraft('relic');
      return;
    }

    // Scrap or Crystal burst into 3-4 magnetized orbs
    const orbCount = 3 + Math.floor(Math.random() * 2);
    if (node.kind === 'scrap') {
      const total = Math.round(node.scrapAmount * stats.scrapGainMult * diffCfg.resourceDropMult);
      const perOrb = Math.max(1, Math.round(total / orbCount));
      for (let k = 0; k < orbCount; k++) {
        this.spawnPickup('scrap', node.x, node.z, perOrb);
      }
      this.vfx.spawnBurst(new THREE.Vector3(node.x, 0.8, node.z), '#fb923c', 14, 8, 0.24);
    } else if (node.kind === 'crystal') {
      const crystalMutMult = this.hasMutator('mut_iron_shell') ? 1.18 : 1.0;
      const total = Math.round(
        node.crystalAmount * stats.crystalGainMult * diffCfg.resourceDropMult * crystalMutMult
      );
      const perOrb = Math.max(1, Math.round(total / orbCount));
      for (let k = 0; k < orbCount; k++) {
        this.spawnPickup('crystal', node.x, node.z, perOrb);
      }
      this.vfx.spawnBurst(new THREE.Vector3(node.x, 1.0, node.z), '#22d3ee', 16, 8, 0.25);
    }
    audioEngine.playExplosion(false);
  }

  private updateResourceNodes(dt: number): void {
    const camX = this.cameraTarget.x;
    const camZ = this.cameraTarget.z;
    for (let i = this.resourceNodes.length - 1; i >= 0; i--) {
      const node = this.resourceNodes[i];
      if (distSq2D(node.x, node.z, camX, camZ) > RESOURCE_NODE_CULL_DIST_SQ) {
        node.rig.group.visible = false;
        continue;
      }
      node.rig.group.visible = true;

      if (node.hitFlash > 0) {
        node.hitFlash = Math.max(0, node.hitFlash - dt * 5.0);
        node.rig.setHitFlash(node.hitFlash);
      }
      node.rig.update(this.simTime, dt, node.hp / Math.max(1, node.maxHp));

      const distToPlayer = dist2D(this.playerX, this.playerZ, node.x, node.z);

      // Walk-up discovery for Field Logs (4.5m)
      if (node.kind === 'field_log' && node.fieldLog && distToPlayer <= 4.5) {
        const log = node.fieldLog;
        this.resourceNodes.splice(i, 1);
        this.entitiesRoot.remove(node.rig.group);
        disposeObject3D(node.rig.group);

        metaStore.unlockFieldLog(log.id);
        if (metaStore.getProfile().unlockedLogIds.length >= 4) {
          this.tryUnlockAchievement('ach_wasteland_archivist');
        }
        this.scrap += log.rewardScrap;
        this.crystal += log.rewardCrystal;
        this.runStats.scrapHarvested += log.rewardScrap;
        this.runStats.crystalHarvested += log.rewardCrystal;
        this.runStats.chronoShardsEarned += log.rewardChronoShards;
        this.runStats.logsDiscovered += 1;
        this.runStats.score += 300;

        this.narrative.showFieldLogToast(log);
        audioEngine.playUpgrade();
        this.vfx.spawnShockwave(new THREE.Vector3(node.x, 0.2, node.z), 5.0, '#38bdf8', 0.6);
        this.spawnFloatingText(
          node.x,
          2.6,
          node.z,
          `日志解锁! +${log.rewardScrap}废料 +${log.rewardCrystal}晶核`,
          '#38bdf8',
          1.25
        );
        this.broadcastSnapshot();
        continue;
      }

      // Walk-up auto-open for Orbital Relic Drop Pods (3.8m)
      if (node.kind === 'relic' && distToPlayer <= 3.8) {
        this.harvestResourceNode(node);
      }
    }
  }

  // ==========================================================================
  // Magnetized Pickups & XP Level-Up Drafts
  // ==========================================================================

  private spawnPickup(kind: 'scrap' | 'crystal' | 'xp' | 'heal', x: number, z: number, amount: number): void {
    if (amount <= 0) return;
    // Cap total pickups gracefully by merging or skipping excess if overcrowded
    if (this.pickups.length >= 140) {
      this.collectPickupValue(kind, amount, x, z);
      return;
    }

    if (!this.combatArt) return;
    const mesh = this.combatArt.createPickupMesh(kind);
    const angle = Math.random() * Math.PI * 2;
    const speed = 3.0 + Math.random() * 3.5;
    mesh.position.set(x, 0.6, z);
    this.entitiesRoot.add(mesh);

    this.pickups.push({
      uid: this.uidCounter++,
      kind,
      x,
      y: 0.6,
      z,
      vx: Math.cos(angle) * speed,
      vy: 4.5 + Math.random() * 2.5,
      vz: Math.sin(angle) * speed,
      amount,
      age: 0,
      magnetized: false,
      mesh,
    });
  }

  private updatePickups(dt: number): void {
    const stats = this.upgradeSystem.getStats();
    const pickupRadius = stats.playerPickupRadius * (this.feverTimer > 0 ? 2.2 : 1.0);
    const camX = this.cameraTarget.x;
    const camZ = this.cameraTarget.z;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;

      const d = dist2D(this.playerX, this.playerZ, p.x, p.z);
      if (d <= pickupRadius || p.age > 18) {
        p.magnetized = true;
      }

      if (p.magnetized) {
        const pullSpeed = 20 + Math.min(20, p.age * 4);
        const inv = 1 / Math.max(0.01, d);
        p.x += (this.playerX - p.x) * inv * pullSpeed * dt;
        p.z += (this.playerZ - p.z) * inv * pullSpeed * dt;
        p.y = lerp(p.y, 1.0, Math.min(1, dt * 10));
      } else {
        p.vy -= 16 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= Math.exp(-4.5 * dt);
        p.vz *= Math.exp(-4.5 * dt);
        if (p.y < 0.45) {
          p.y = 0.45;
          p.vy = 0;
        }
      }

      if (d <= 1.25 || p.age > 35) {
        this.entitiesRoot.remove(p.mesh);
        disposeObject3D(p.mesh);
        this.pickups.splice(i, 1);
        this.collectPickupValue(p.kind, p.amount, this.playerX, this.playerZ);
        continue;
      }

      const visible = distSq2D(p.x, p.z, camX, camZ) <= PICKUP_CULL_DIST_SQ;
      p.mesh.visible = visible;
      if (visible) {
        p.mesh.position.set(p.x, p.y + Math.sin(this.simTime * 5 + p.uid) * 0.08, p.z);
        p.mesh.rotation.y += dt * 3.0;
      }
    }
  }

  private collectPickupValue(
    kind: 'scrap' | 'crystal' | 'xp' | 'heal',
    amount: number,
    fxX: number,
    fxZ: number
  ): void {
    const stats = this.upgradeSystem.getStats();
    audioEngine.playPickup(kind);

    if (kind === 'scrap') {
      this.scrap += amount;
      this.runStats.scrapHarvested += amount;
      if ((stats.flags['scrap_heals_player'] ?? 0) > 0) {
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 4);
      }
      this.spawnFloatingText(fxX, 2.0, fxZ, `+${amount} 废料`, '#fb923c', 0.9);
    } else if (kind === 'crystal') {
      this.crystal += amount;
      this.runStats.crystalHarvested += amount;
      this.spawnFloatingText(fxX, 2.2, fxZ, `+${amount} 晶核`, '#22d3ee', 0.95);
    } else if (kind === 'heal') {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + amount);
      this.spawnFloatingText(fxX, 2.2, fxZ, `+${amount} HP`, '#4ade80', 1.0);
    } else {
      this.addXp(amount);
    }
  }

  private addXp(amount: number): void {
    if (amount <= 0) return;
    this.xp += amount;

    let levelsGained = 0;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = getXpForNextLevel(this.level);
      levelsGained += 1;
    }

    if (levelsGained > 0) {
      this.syncPlayerLevelAndEvolution(true);
      audioEngine.playLevelUp();
      this.vfx.spawnLevelUpPillar(new THREE.Vector3(this.playerX, 0, this.playerZ));
      this.spawnFloatingText(this.playerX, 3.0, this.playerZ, `LEVEL UP! LV.${this.level}`, '#fde047', 1.4);
      for (let i = 0; i < levelsGained; i++) {
        this.enqueueDraft('level_up');
      }
      this.broadcastSnapshot();
    }
  }

  private enqueueDraft(source: DraftSource, forceJackpot = false): void {
    this.openDraft(source, forceJackpot);
  }

  private openDraft(source: DraftSource, forceJackpot = false): void {
    if (this.screen === 'draft' && this.activeDraft) {
      this.pendingDraftQueue.push({ source, forceJackpot });
      return;
    }
    const allowJackpotRoll = source === 'level_up' || source === 'relic';
    const draft = this.upgradeSystem.rollDraftChoices(source, undefined, {
      forceJackpot,
      allowJackpotRoll,
    });
    if (draft.choices.length === 0) return;

    this.activeDraft = draft;
    this.screen = 'draft';
    this.keysDown.clear();
    this.mouseLeftDown = false;
    if (draft.isJackpot) {
      audioEngine.playJackpotFanfare();
    }
    this.broadcastSnapshot();
  }

  // ==========================================================================
  // Spatial Query Helpers
  // ==========================================================================

  private findNearestEnemy(x: number, z: number, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestSq = maxRange * maxRange;
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      const dSq = distSq2D(x, z, enemy.x, enemy.z);
      if (dSq < bestSq) {
        bestSq = dSq;
        best = enemy;
      }
    }
    return best;
  }

  private findNearestHarvestableNode(x: number, z: number, maxRange: number): ResourceNodeEntity | null {
    let best: ResourceNodeEntity | null = null;
    let bestSq = maxRange * maxRange;
    for (const node of this.resourceNodes) {
      if (node.kind === 'field_log') continue;
      const dSq = distSq2D(x, z, node.x, node.z);
      if (dSq < bestSq) {
        bestSq = dSq;
        best = node;
      }
    }
    return best;
  }

  // ==========================================================================
  // Floating Combat Text & Banners
  // ==========================================================================

  private showBanner(text: string, subtext: string | null, accent: string, durationSec: number): void {
    this.bannerText = text;
    this.bannerSubtext = subtext;
    this.bannerAccent = accent;
    this.bannerTimer = durationSec;
  }

  private triggerHitStop(durationSec: number): void {
    if (this.isDebugKill || this.screen !== 'playing') return;
    if (this.hitStopCooldown > 0) return;
    const clamped = clamp(durationSec, 0.025, 0.042);
    this.hitStopTimer = Math.max(this.hitStopTimer, clamped);
    this.hitStopCooldown = 0.22;
  }

  private estimateFloatingTextHalfWidth(ft: FloatingTextEvent): number {
    // Wide CJK glyphs read ~14-15px at scale 1.0; ASCII/digits ~8.5px
    let px = 0;
    for (let i = 0; i < ft.text.length; i++) {
      px += ft.text.charCodeAt(i) > 255 ? 14.5 : 8.5;
    }
    return Math.max(44, px * ft.scale * 0.52 + 10);
  }

  private spawnFloatingText(
    worldX: number,
    worldY: number,
    worldZ: number,
    text: string,
    color: string,
    scale = 1.0
  ): void {
    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
      const evicted = this.floatingTexts.shift();
      if (evicted) {
        this.floatingTextSlotOffsets.delete(evicted.id);
      }
    }
    const ev: FloatingTextEvent = {
      id: this.uidCounter++,
      worldX,
      worldY,
      worldZ,
      screenX: 0,
      screenY: 0,
      visible: false,
      text,
      color,
      scale,
      age: 0,
      duration: scale >= 1.25 ? 1.35 : 0.95,
    };
    this.floatingTextSlotOffsets.set(ev.id, 0);
    this.projectFloatingText(ev);

    // Assign a clean non-overlapping vertical screen-space slot against recent labels (< 0.9s)
    const evHalfW = this.estimateFloatingTextHalfWidth(ev);
    const baseScreenY = ev.screenY;
    const isLarge = ev.scale >= 1.15 || ev.text.length >= 10;
    const slotStep = isLarge ? 34 : 24;
    const slotCandidates = [
      0,
      -slotStep,
      slotStep,
      -slotStep * 2,
      slotStep * 2,
      -slotStep * 3,
      slotStep * 3,
      -slotStep * 4,
      slotStep * 4,
    ];

    let chosenOffset = 0;
    for (const offset of slotCandidates) {
      const candidateY = baseScreenY + offset;
      let overlaps = false;
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const other = this.floatingTexts[i];
        if (!other.visible || other.age > 0.9) continue;
        const otherHalfW = this.estimateFloatingTextHalfWidth(other);
        const minSepY =
          ev.scale >= 1.15 || other.scale >= 1.15 ? 34 : 24;
        if (
          Math.abs(other.screenX - ev.screenX) < evHalfW + otherHalfW &&
          Math.abs(other.screenY - candidateY) < minSepY
        ) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        chosenOffset = offset;
        break;
      }
      chosenOffset = offset;
    }

    this.floatingTextSlotOffsets.set(ev.id, chosenOffset);
    this.floatingTexts.push(ev);
    this.projectFloatingText(ev);
    this.resolveFloatingTextOverlaps();
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.age += dt;
      ft.worldY += dt * (ft.scale >= 1.25 ? 1.05 : 1.45);
      if (ft.age >= ft.duration) {
        this.floatingTexts.splice(i, 1);
        this.floatingTextSlotOffsets.delete(ft.id);
      } else {
        this.projectFloatingText(ft);
      }
    }
    this.resolveFloatingTextOverlaps();
  }

  private updateFloatingTextProjections(): void {
    for (const ft of this.floatingTexts) {
      this.projectFloatingText(ft);
    }
    this.resolveFloatingTextOverlaps();
  }

  private projectFloatingText(ft: FloatingTextEvent): void {
    TEMP_VEC3_B.set(ft.worldX, ft.worldY, ft.worldZ);
    TEMP_VEC3_B.project(this.camera);
    const inFront = TEMP_VEC3_B.z >= -1 && TEMP_VEC3_B.z <= 1;
    const width = this.container.clientWidth || window.innerWidth || 1280;
    const height = this.container.clientHeight || window.innerHeight || 720;
    ft.screenX = (TEMP_VEC3_B.x * 0.5 + 0.5) * width;
    ft.screenY =
      (-TEMP_VEC3_B.y * 0.5 + 0.5) * height +
      (this.floatingTextSlotOffsets.get(ft.id) ?? 0);
    // Keep floating labels clear of the center wave banner while active
    if (
      this.bannerTimer > 0 &&
      Math.abs(ft.screenX - width * 0.5) < width * 0.24 &&
      ft.screenY > height * 0.18 &&
      ft.screenY < height * 0.37
    ) {
      ft.screenY = ft.screenY < height * 0.275 ? height * 0.165 : height * 0.39;
    }
    ft.visible =
      inFront &&
      ft.screenX >= -60 &&
      ft.screenX <= width + 60 &&
      ft.screenY >= -40 &&
      ft.screenY <= height + 40;
  }

  private resolveFloatingTextOverlaps(): void {
    if (this.floatingTexts.length < 2) return;
    const height = this.container.clientHeight || window.innerHeight || 720;
    const placed: Array<{ ft: FloatingTextEvent; halfW: number }> = [];

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.visible) continue;
      const halfW = this.estimateFloatingTextHalfWidth(ft);

      // Push colliding newer labels into distinct vertical rows (min >= 34px for large/celebration labels)
      for (let pass = 0; pass < 6; pass++) {
        let shifted = false;
        for (let j = 0; j < placed.length; j++) {
          const other = placed[j];
          if (Math.abs(other.ft.screenX - ft.screenX) >= halfW + other.halfW) {
            continue;
          }
          const minSepY =
            ft.scale >= 1.15 || other.ft.scale >= 1.15 ? 34 : 24;
          const dy = ft.screenY - other.ft.screenY;
          if (Math.abs(dy) < minSepY) {
            // Prefer stacking downward cleanly beneath active top banners, or upward near viewport bottom
            const preferDown =
              other.ft.screenY < height * 0.72 ? dy >= 0 || other.ft.screenY < height * 0.42 : dy > 0;
            ft.screenY = preferDown
              ? other.ft.screenY + minSepY
              : other.ft.screenY - minSepY;
            ft.screenY = clamp(ft.screenY, 26, height - 26);
            shifted = true;
          }
        }
        if (!shifted) break;
      }

      placed.push({ ft, halfW });
    }
  }

  // ==========================================================================
  // Living Wasteland Day Guardians, Wave Warning Chevrons, Combo & Medals (V3)
  // ==========================================================================

  private spawnWastelandGuardians(): void {
    const existingGuardians = this.enemies.filter((e) => e.isGuardian);
    const maxGuardians = 6;
    if (existingGuardians.length >= maxGuardians) return;

    const targetTotal = 5;
    let remainingSlots = Math.max(0, targetTotal - existingGuardians.length);
    if (remainingSlots === 0) return;

    // Prioritize outer-biome Relic Drop Pods, then rare Crystal clusters (strictly r >= 34m)
    const relicNodes = this.resourceNodes.filter(
      (n) => n.kind === 'relic' && dist2D(0, 0, n.x, n.z) >= GUARDIAN_SAFE_RADIUS
    );
    const crystalNodes = this.resourceNodes.filter(
      (n) => n.kind === 'crystal' && dist2D(0, 0, n.x, n.z) >= GUARDIAN_SAFE_RADIUS
    );
    const candidateNodes = [...relicNodes, ...crystalNodes];

    for (const node of candidateNodes) {
      if (remainingSlots <= 0) break;
      // Avoid spawning right on top of Echo-7 or on a node already guarded
      if (dist2D(node.x, node.z, this.playerX, this.playerZ) < 18) continue;
      const alreadyGuarded = this.enemies.some(
        (e) =>
          e.isGuardian &&
          dist2D(e.guardianHomeX ?? e.x, e.guardianHomeZ ?? e.z, node.x, node.z) < 9.0
      );
      if (alreadyGuarded) continue;

      const biome = getBiomeAt(node.x, node.z);
      let enemyId: EnemyId = 'skitterling';
      let spawnCount = 1;

      if (biome === 'sunken_relay') {
        enemyId = 'spore_spitter';
        spawnCount = 1;
      } else if (biome === 'obsidian_rift') {
        enemyId = 'phase_stalker';
        spawnCount = 1;
      } else {
        // crystal_crater / ashen_flats -> 1-2 skitterlings
        enemyId = 'skitterling';
        spawnCount = node.kind === 'relic' && remainingSlots >= 2 ? 2 : 1;
      }

      for (let k = 0; k < spawnCount && remainingSlots > 0; k++) {
        this.spawnGuardianNear(enemyId, node.x, node.z, k);
        remainingSlots--;
      }
    }
  }

  private spawnGuardianNear(enemyId: EnemyId, homeX: number, homeZ: number, slotIndex: number): void {
    const angle = slotIndex * Math.PI + Math.random() * 1.4;
    const offset = 3.0;
    let gx = clamp(homeX + Math.cos(angle) * offset, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
    let gz = clamp(homeZ + Math.sin(angle) * offset, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);

    // Ensure spawned position also respects Outpost Dawn safe radius (r >= 34m)
    const r = Math.hypot(gx, gz);
    if (r < GUARDIAN_SAFE_RADIUS && r > 0.01) {
      gx = (gx / r) * GUARDIAN_SAFE_RADIUS;
      gz = (gz / r) * GUARDIAN_SAFE_RADIUS;
    }

    const guardian = this.spawnEnemyAt(enemyId, gx, gz, 1.0);
    guardian.isGuardian = true;
    guardian.guardianHomeX = homeX;
    guardian.guardianHomeZ = homeZ;
    guardian.guardianAggro = false;
  }

  private aggroGuardian(enemy: EnemyEntity): void {
    if (enemy.guardianAggro) return;
    enemy.guardianAggro = true;
    this.vfx.spawnShockwave(new THREE.Vector3(enemy.x, 0.25, enemy.z), 4.5, '#f59e0b', 0.45);
    audioEngine.playAlert();
    this.spawnFloatingText(enemy.x, enemy.y + 2.0, enemy.z, '警戒!', '#f59e0b', 1.05);
  }

  private clearWaveWarningChevrons(): void {
    while (this.waveWarningGroup.children.length > 0) {
      const child = this.waveWarningGroup.children[0];
      this.waveWarningGroup.remove(child);
      disposeObject3D(child);
    }
    this.waveWarningChevrons = [];
  }

  private rebuildWaveWarningChevrons(): void {
    this.clearWaveWarningChevrons();
    if (this.screen === 'title') return;

    // Double-chevron decal shape (tip at -Y -> points along +Z after rotateX(-PI/2))
    const shape = new THREE.Shape();
    shape.moveTo(0, -1.35);
    shape.lineTo(1.75, 0.35);
    shape.lineTo(1.22, 0.85);
    shape.lineTo(0, -0.32);
    shape.lineTo(-1.22, 0.85);
    shape.lineTo(-1.75, 0.35);
    shape.closePath();

    const baseGeo = new THREE.ShapeGeometry(shape);
    baseGeo.rotateX(-Math.PI / 2);

    const crimsonHdr = new THREE.Color('#ef4444').multiplyScalar(1.65);

    for (const dir of this.currentWaveConfig.directions) {
      const dirVec = directionToVector(dir);
      const dirGroup = new THREE.Group();
      dirGroup.position.set(
        dirVec.x * WAVE_WARNING_RADIUS,
        0.09,
        dirVec.z * WAVE_WARNING_RADIUS
      );
      // Point INWARD toward (0, 0)
      dirGroup.rotation.y = Math.atan2(-dirVec.x, -dirVec.z);

      const materials: THREE.MeshBasicMaterial[] = [];
      const offsets = [0.95, -0.95];
      for (const localZ of offsets) {
        const mat = new THREE.MeshBasicMaterial({
          color: crimsonHdr.clone(),
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(baseGeo.clone(), mat);
        mesh.position.set(0, 0, localZ);
        dirGroup.add(mesh);
        materials.push(mat);
      }

      this.waveWarningGroup.add(dirGroup);
      this.waveWarningChevrons.push({
        group: dirGroup,
        dirX: dirVec.x,
        dirZ: dirVec.z,
        materials,
      });
    }

    baseGeo.dispose();
    this.tacticalTelegraph.setWaveDirections(
      this.currentWaveConfig.directions,
      this.currentWaveConfig.isBossWave
    );
    this.updateWaveWarningChevrons();
  }

  private updateWaveWarningChevrons(): void {
    if (this.waveWarningChevrons.length === 0) return;

    const isDay = this.phase === 'day';
    const glide = isDay ? ((this.simTime * 0.95) % 1) * 1.6 - 0.8 : 0;

    for (let i = 0; i < this.waveWarningChevrons.length; i++) {
      const entry = this.waveWarningChevrons[i];
      const radius = WAVE_WARNING_RADIUS - glide;
      entry.group.position.set(entry.dirX * radius, 0.09, entry.dirZ * radius);

      for (let mIdx = 0; mIdx < entry.materials.length; mIdx++) {
        const mat = entry.materials[mIdx];
        if (isDay) {
          const wave = 0.5 + 0.5 * Math.sin(this.simTime * 5.0 + mIdx * 0.85 - i * 0.4);
          mat.opacity = 0.32 + wave * 0.52;
        } else {
          const wave = 0.5 + 0.5 * Math.sin(this.simTime * 2.4 + mIdx * 0.6);
          mat.opacity = 0.14 + wave * 0.14;
        }
      }
    }
  }

  private getComboFireRateMultiplier(): number {
    if (this.comboCount >= 30) return 1.15;
    if (this.comboCount >= 15) return 1.1;
    if (this.comboCount >= 5) return 1.05;
    return 1.0;
  }

  private getComboScoreMultiplier(): number {
    if (this.comboCount >= 30) return 1.4;
    if (this.comboCount >= 15) return 1.25;
    if (this.comboCount >= 5) return 1.1;
    return 1.0;
  }

  private getComboTierLabel(): string | null {
    if (this.comboCount >= 30) return '虚空屠戮者';
    if (this.comboCount >= 15) return '势不可挡';
    if (this.comboCount >= 5) return '连杀热潮';
    return null;
  }

  private igniteFeverOverdrive(): void {
    this.feverTimer = 8.0;
    this.feverDuration = 8.0;
    this.feverBonusAdded = 0;
    this.feverSurgeCount += 1;
    this.feverCooldownLock = 0;

    audioEngine.playFeverStart();
    this.addCameraShake(0.45);
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.25, this.playerZ), 7.5, '#f59e0b', 0.6);
    this.vfx.spawnShockwave(new THREE.Vector3(this.playerX, 0.35, this.playerZ), 4.5, '#fde047', 0.45);
    this.vfx.spawnBurst(new THREE.Vector3(this.playerX, 1.3, this.playerZ), '#fde047', 22, 10, 0.28);
    this.spawnFloatingText(
      this.playerX,
      3.4,
      this.playerZ,
      '🔥 狂热过载 · 暴击+25% 射速+25%!',
      '#fde047',
      1.45
    );
    this.reportBountyProgress('fever_2', 1, 'add');
  }

  private reportBountyProgress(
    kind: BountyType,
    value: number,
    mode: 'add' | 'max' = 'add'
  ): void {
    const toast = metaStore.progressBounty(kind, value, mode);
    if (!toast) return;

    this.activeBountyToast = toast;
    this.bountyToastTimer = 4.2;
    this.runStats.chronoShardsEarned += toast.rewardChrono;
    this.chronoAlreadyCommitted += toast.rewardChrono;
    audioEngine.playBountyComplete();
    this.spawnFloatingText(
      this.playerX,
      3.55,
      this.playerZ,
      `🎯 悬赏完成 +${toast.rewardChrono}碎片`,
      '#fde047',
      1.38
    );
  }

  private tryUnlockAchievement(id: AchievementId): void {
    const { newlyUnlocked, rewardShards } = metaStore.unlockAchievement(id);
    if (!newlyUnlocked) return;

    const cfg = ACHIEVEMENTS[id];
    this.runStats.chronoShardsEarned += rewardShards;
    this.chronoAlreadyCommitted += rewardShards;
    audioEngine.playLevelUp();

    this.achievementToastQueue.push(cfg);
    if (!this.activeAchievementToast) {
      this.activeAchievementToast = this.achievementToastQueue.shift() ?? null;
      this.achievementToastTimer = 4.5;
    }

    this.broadcastSnapshot();
  }

  private updateAchievementToasts(dt: number): void {
    if (!this.activeAchievementToast) {
      if (this.achievementToastQueue.length > 0) {
        this.activeAchievementToast = this.achievementToastQueue.shift() ?? null;
        this.achievementToastTimer = 4.5;
      }
      return;
    }
    this.achievementToastTimer -= dt;
    if (this.achievementToastTimer <= 0) {
      this.activeAchievementToast = this.achievementToastQueue.shift() ?? null;
      this.achievementToastTimer = this.activeAchievementToast ? 4.5 : 0;
    }
  }

  // ==========================================================================
  // V4.0 Dyson Power Grid, Orbital Megastructure, World Relays, Drones & Weather
  // ==========================================================================

  private getCapturedRelayIds(): string[] {
    const ids: string[] = [];
    for (const r of this.worldRelays) {
      if (r.captured) ids.push(r.config.id);
    }
    return ids;
  }

  private computeArkMegastructurePct(): number {
    if (this.screen === 'title') return 45;
    if (this.screen === 'victory' || this.isEndless) return 100;
    const capturedCount = this.getCapturedRelayIds().length;
    return Math.min(100, Math.round((this.runStats.wavesCleared / 10) * 85 + capturedCount * 7.5));
  }

  private computeWeatherState(isBossAlive: boolean): WeatherState {
    if (this.screen === 'title') return 'clear';
    if (isBossAlive || (this.phase === 'night' && this.currentWaveConfig.isBossWave)) {
      return 'crimson_eclipse';
    }
    if (this.phase === 'night' && this.waveNumber >= 4) {
      return 'ion_storm';
    }
    if (this.phase === 'night' || this.waveNumber >= 2) {
      return 'dust_wind';
    }
    return 'clear';
  }

  private updateDysonSystems(
    dt: number,
    ringPct: number,
    isBoss: boolean,
    centerX: number,
    centerZ: number
  ): void {
    this.skyDome.update(this.simTime, this.nightFactor, isBoss, this.weatherState);
    this.orbitalArkRing.update(this.simTime, dt, ringPct, this.nightFactor);
    this.powerGridVisuals.update(this.simTime, dt, this.powerEfficiency, this.powerOverdrive);
    this.orbitalRocketSystem.update(dt);
    this.weatherSystem?.update(dt, this.simTime, this.weatherState, centerX, centerZ);

    // Process staggered celebratory rocket salvos
    for (let i = this.pendingRocketSalvos.length - 1; i >= 0; i--) {
      const salvo = this.pendingRocketSalvos[i];
      salvo.timer -= dt;
      if (salvo.timer <= 0) {
        this.pendingRocketSalvos.splice(i, 1);
        this.orbitalRocketSystem.launchFrom(salvo.x, salvo.y, salvo.z, salvo.color);
        audioEngine.playRocketLaunch();
      }
    }
  }

  private updateOrbitalSupplyRockets(dt: number): void {
    if (this.phase !== 'day') return;
    const solars = this.towers.filter((t) => t.towerId === 'solar_collector');
    if (solars.length === 0) return;

    this.solarRocketTimer -= dt;
    if (this.solarRocketTimer <= 0) {
      this.solarRocketTimer = 12.0;
      const launcher = solars[this.solarRocketCursor % solars.length];
      this.solarRocketCursor += 1;
      if (launcher) {
        this.orbitalRocketSystem.launchFrom(launcher.x, 3.2, launcher.z, '#facc15');
        audioEngine.playRocketLaunch();
      }
    }
  }

  private recomputePowerGrid(): void {
    let produced = POWER_CONSTANTS.beaconBasePowerMw;
    let consumed = 0;

    for (const tower of this.towers) {
      const pmw = TOWERS[tower.towerId].levels[tower.level - 1].powerMw;
      if (pmw > 0) {
        produced += pmw;
      } else if (pmw < 0) {
        consumed += Math.abs(pmw);
      }
    }

    for (const relay of this.worldRelays) {
      if (relay.captured) {
        produced += relay.config.powerBonusMw;
      }
    }

    // V5 Dyson Halo back-unit grants +15 MW directly to the power grid
    if (this.equippedBackUnit === 'gear_b_dyson_halo') {
      produced += 15;
    }

    // V6 Solaris-0 passive + Dyson Plate + Dyson Sovereign 2pc + active Dyson Matrix pylon (+40 MW)
    const stats = this.upgradeSystem.getStats();
    produced += Math.round(
      (stats.flags['solaris_grid_mw_bonus'] ?? 0) +
        (stats.flags['gear_dyson_plate_mw'] ?? 0) +
        (stats.flags['set_dyson_grid_mw'] ?? 0) +
        (this.solarisMatrixTimer > 0 ? 40 : 0)
    );

    // V8 Dyson Overload Mutator (+30 MW permanent power grid boost)
    if (this.hasMutator('mut_dyson_overload')) {
      produced += 30;
    }

    this.powerProducedMw = produced;
    this.powerConsumedMw = consumed;
    this.powerOverdrive =
      consumed > 0 ? produced >= consumed * POWER_CONSTANTS.surplusOverdriveRatio : true;
    this.powerEfficiency =
      consumed <= produced
        ? 1.0
        : Math.max(POWER_CONSTANTS.lowPowerMinEfficiency, produced / Math.max(1, consumed));

    // Build radial spanning tree of visual 3D Power Conduits
    const links: PowerLinkEndpoint[] = [];
    const beaconX = 0;
    const beaconY = 4.2;
    const beaconZ = 0;

    // Power sources: Ark Beacon + Solar Collectors + Captured Relays
    interface PowerNode {
      x: number;
      y: number;
      z: number;
      uid: number;
      isBeacon: boolean;
    }
    const powerSources: PowerNode[] = [
      { x: beaconX, y: beaconY, z: beaconZ, uid: -1, isBeacon: true },
    ];

    const solarTowers = this.towers
      .filter((t) => t.towerId === 'solar_collector')
      .sort((a, b) => distSq2D(0, 0, a.x, a.z) - distSq2D(0, 0, b.x, b.z));

    for (const solar of solarTowers) {
      let nearest = powerSources[0];
      let bestDistSq = distSq2D(solar.x, solar.z, nearest.x, nearest.z);
      for (const src of powerSources) {
        const dSq = distSq2D(solar.x, solar.z, src.x, src.z);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          nearest = src;
        }
      }
      solar.isPowered = true;
      links.push({
        fromX: nearest.x,
        fromY: nearest.y,
        fromZ: nearest.z,
        toX: solar.x,
        toY: 2.6,
        toZ: solar.z,
      });
      powerSources.push({ x: solar.x, y: 2.6, z: solar.z, uid: solar.uid, isBeacon: false });
    }

    // Captured World Relays shoot dramatic high-energy transmission conduits straight to Ark Beacon
    for (const relay of this.worldRelays) {
      if (!relay.captured) continue;
      const anchor = relay.rig.getBeamAnchor();
      links.push({
        fromX: anchor.x,
        fromY: anchor.y,
        fromZ: anchor.z,
        toX: beaconX,
        toY: beaconY,
        toZ: beaconZ,
        isRelay: true,
      });
      powerSources.push({ x: anchor.x, y: anchor.y, z: anchor.z, uid: -2, isBeacon: false });
    }

    // Connect all defense / utility towers to nearest power source within powerLinkRange (or Beacon within 28m)
    const linkRangeSq = POWER_CONSTANTS.powerLinkRange * POWER_CONSTANTS.powerLinkRange;
    const beaconFallbackSq = 28 * 28;

    for (const tower of this.towers) {
      if (tower.towerId === 'solar_collector') continue;
      const lvStats = TOWERS[tower.towerId].levels[tower.level - 1];

      let bestSrc: PowerNode | null = null;
      let bestDistSq = linkRangeSq;
      for (const src of powerSources) {
        const dSq = distSq2D(tower.x, tower.z, src.x, src.z);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestSrc = src;
        }
      }

      if (!bestSrc && distSq2D(tower.x, tower.z, beaconX, beaconZ) <= beaconFallbackSq) {
        bestSrc = powerSources[0];
      }

      if (bestSrc) {
        tower.isPowered = true;
        // Skip visual cable clutter on zero-power passive walls unless directly linked to solar/beacon? Keep clean grid for powered consumers!
        if (lvStats.powerMw < 0) {
          links.push({
            fromX: bestSrc.x,
            fromY: bestSrc.y,
            fromZ: bestSrc.z,
            toX: tower.x,
            toY: 2.0,
            toZ: tower.z,
          });
        }
      } else {
        tower.isPowered = lvStats.powerMw >= 0;
      }
    }

    this.powerGridVisuals.rebuildLinks(links);

    // Recompute tactical tower synergy links (solar aura, brittle crossfire, thermal blast)
    const synergyLinks: SynergyLinkEndpoint[] = [];
    const solarRangeMult =
      stats.towerRangeMult * (stats.perTowerRangeMult.solar_collector ?? 1);
    for (const solar of solarTowers) {
      const auraRange = TOWERS.solar_collector.levels[solar.level - 1].range * solarRangeMult;
      const auraRangeSq = auraRange * auraRange;
      for (const other of this.towers) {
        if (other.uid === solar.uid) continue;
        if (other.towerId === 'solar_collector' || other.towerId === 'alloy_wall') continue;
        if (distSq2D(solar.x, solar.z, other.x, other.z) <= auraRangeSq) {
          synergyLinks.push({
            fromX: solar.x,
            fromY: 2.3,
            fromZ: solar.z,
            toX: other.x,
            toY: 1.8,
            toZ: other.z,
            kind: 'solar',
          });
        }
      }
    }

    for (const cryo of this.towers) {
      if (cryo.towerId !== 'cryo_pylon') continue;
      for (const other of this.towers) {
        if (other.uid === cryo.uid) continue;
        const dSq = distSq2D(cryo.x, cryo.z, other.x, other.z);
        if (
          (other.towerId === 'arc_tesla' || other.towerId === 'railgun_spire') &&
          dSq <= SYNERGY_BRITTLE_RANGE_SQ
        ) {
          synergyLinks.push({
            fromX: cryo.x,
            fromY: 2.0,
            fromZ: cryo.z,
            toX: other.x,
            toY: 2.0,
            toZ: other.z,
            kind: 'brittle',
          });
        } else if (other.towerId === 'plasma_mortar' && dSq <= SYNERGY_THERMAL_RANGE_SQ) {
          synergyLinks.push({
            fromX: cryo.x,
            fromY: 2.0,
            fromZ: cryo.z,
            toX: other.x,
            toY: 1.9,
            toZ: other.z,
            kind: 'thermal',
          });
        }
      }
    }

    this.tacticalTelegraph.setSynergyLinks(synergyLinks);
    // Force build preview links to re-evaluate after grid topology changes
    this.lastBuildPreviewSig = '';
  }

  private spawnWorldRelays(): void {
    for (const cfg of WORLD_RELAYS) {
      const [rx, rz] = cfg.worldPos;
      if (!this.combatArt) continue;
      const rig = this.combatArt.createWorldRelayMesh(cfg);
      rig.group.position.set(rx, 0, rz);
      this.entitiesRoot.add(rig.group);
      this.worldRelays.push({
        config: cfg,
        x: rx,
        z: rz,
        captureProgress: 0,
        captured: false,
        fireCooldown: 0,
        rig,
      });
    }
  }

  private updateWorldRelays(dt: number): void {
    this.capturingRelay = null;

    for (const relay of this.worldRelays) {
      if (!relay.captured) {
        const dist = dist2D(this.playerX, this.playerZ, relay.x, relay.z);
        if (dist <= 7.5) {
          relay.captureProgress = Math.min(
            1,
            relay.captureProgress + dt / Math.max(0.5, relay.config.captureSeconds)
          );
          this.capturingRelay = {
            id: relay.config.id,
            name: relay.config.name,
            progress: relay.captureProgress,
          };
          if (Math.random() < dt * 4.5) {
            this.vfx.spawnBurst(
              new THREE.Vector3(relay.x, 1.5, relay.z),
              relay.config.accentColor,
              4,
              5,
              0.16
            );
          }
          if (relay.captureProgress >= 1) {
            this.completeRelayCapture(relay);
          }
        }
      } else if (relay.config.isDefenseBastion) {
        // V7: Capturable Ancient Defense Bastion autonomous long-range cannon
        relay.fireCooldown = Math.max(0, relay.fireCooldown - dt);
        if (relay.fireCooldown <= 0 && this.enemies.length > 0) {
          const range = relay.config.turretRange ?? 36;
          const rangeSq = range * range;
          let bestTarget: EnemyEntity | null = null;
          let bestScore = -Infinity;

          for (const enemy of this.enemies) {
            if (enemy.hp <= 0) continue;
            if (enemy.isGuardian && !enemy.guardianAggro) continue;
            const dSq = distSq2D(relay.x, relay.z, enemy.x, enemy.z);
            if (dSq > rangeSq) continue;
            const eCfg = ENEMIES[enemy.enemyId];
            const dist = Math.sqrt(dSq);
            const score =
              (eCfg.isBoss ? 100000 : 0) +
              (enemy.eliteAffix ? 12000 : 0) +
              enemy.maxHp * 2.5 -
              dist * 40;
            if (score > bestScore) {
              bestScore = score;
              bestTarget = enemy;
            }
          }

          if (bestTarget) {
            const yaw = Math.atan2(bestTarget.x - relay.x, bestTarget.z - relay.z);
            relay.rig.aimTurret?.(yaw);
            relay.rig.triggerFireRecoil?.();
            relay.fireCooldown = 1 / Math.max(0.2, relay.config.turretFireRate ?? 1.0);

            const dmg = Math.round(
              (relay.config.turretDamage ?? 88) * (1 + this.waveNumber * 0.08)
            );
            const splashDmg = Math.round(dmg * 0.55);
            const splashRadius = 2.2;
            const armorIgnore = relay.config.id === 'relay_obsidian_bastion' ? 0.35 : 0.15;

            const tx = bestTarget.x;
            const ty = bestTarget.y;
            const tz = bestTarget.z;
            const targetUid = bestTarget.uid;

            const from = relay.rig.getBeamAnchor();
            const to = new THREE.Vector3(tx, ty + 0.9, tz);
            this.vfx.spawnTracer(from, to, relay.config.accentColor, 0.22);
            this.vfx.spawnBurst(to, relay.config.accentColor, 10, 8, 0.24);
            this.vfx.spawnShockwave(
              new THREE.Vector3(tx, 0.2, tz),
              splashRadius * 1.15,
              relay.config.accentColor,
              0.32
            );
            audioEngine.playBastionFire();

            this.damageEnemy(
              bestTarget,
              dmg,
              'tower',
              false,
              undefined,
              relay.config.accentColor,
              false,
              armorIgnore
            );

            // Small splash damage (2.2m) around impact point
            for (let j = this.enemies.length - 1; j >= 0; j--) {
              const other = this.enemies[j];
              if (!other || other.hp <= 0 || other.uid === targetUid) continue;
              if (
                dist2D(tx, tz, other.x, other.z) <=
                splashRadius + ENEMIES[other.enemyId].collisionRadius
              ) {
                this.damageEnemy(
                  other,
                  splashDmg,
                  'tower',
                  false,
                  undefined,
                  relay.config.accentColor,
                  false,
                  armorIgnore * 0.5
                );
              }
            }
          }
        }
      }
      relay.rig.update(this.simTime, dt, relay.captureProgress, relay.captured);
    }
  }

  private completeRelayCapture(relay: WorldRelayEntity): void {
    if (relay.captured) return;
    relay.captured = true;
    relay.captureProgress = 1;
    this.capturingRelay = null;
    this.runStats.score += 600;

    audioEngine.playRelayCaptured();
    this.vfx.spawnLevelUpPillar(new THREE.Vector3(relay.x, 0, relay.z));
    this.vfx.spawnShockwave(
      new THREE.Vector3(relay.x, 0.25, relay.z),
      11.5,
      relay.config.accentColor,
      0.75
    );
    this.addCameraShake(0.45);
    this.orbitalRocketSystem.launchFrom(relay.x, 4.0, relay.z, relay.config.accentColor);
    audioEngine.playRocketLaunch();

    this.recomputePowerGrid();
    if (Math.hypot(relay.x, relay.z) > GAME_CONSTANTS.beaconPlateauRadius) {
      this.pendingLootReturnName = relay.config.name;
    }

    if (relay.config.isDefenseBastion) {
      this.tryUnlockAchievement('ach_bastion_commander');
      const range = relay.config.turretRange ?? 36;
      this.spawnFloatingText(
        relay.x,
        3.4,
        relay.z,
        `重炮堡上线! +${relay.config.powerBonusMw} MW`,
        relay.config.accentColor,
        1.35
      );
      this.showBanner(
        `防卫炮堡上线 · ${relay.config.name}`,
        `自动重炮火力激活 (${range}m射程) · +${relay.config.powerBonusMw} MW 永久电力`,
        relay.config.accentColor,
        4.6
      );
      this.narrative.triggerCustom(
        'A.R.I.A.',
        '方舟战略核心 AI',
        `${relay.config.name}已完成重启并接入防线！永久并网 +${relay.config.powerBonusMw} MW，炮塔将以 ${range}m 超远射程自动狙杀入侵异星单位。`,
        6.2,
        'urgent'
      );
    } else {
      this.spawnFloatingText(
        relay.x,
        3.4,
        relay.z,
        `中继并网! +${relay.config.powerBonusMw} MW`,
        relay.config.accentColor,
        1.35
      );
      this.showBanner(
        `中继站并网 · ${relay.config.name}`,
        `+${relay.config.powerBonusMw} MW 永久电网功率 · 每波 +${relay.config.waveScrapBonus}废料 +${relay.config.waveCrystalBonus}晶核`,
        relay.config.accentColor,
        4.5
      );
      this.narrative.triggerCustom(
        'A.R.I.A.',
        '方舟战略核心 AI',
        `${relay.config.name}已接入曙光前哨电网！永久供电 +${relay.config.powerBonusMw} MW，每波次将自动回传 +${relay.config.waveScrapBonus} 废料与 +${relay.config.waveCrystalBonus} 晶核。`,
        6.0,
        'urgent'
      );
    }
    this.broadcastSnapshot();
  }

  // ==========================================================================
  // V8.0 Ancient Star-Vault Monolith Challenges (秘境挑战密室)
  // ==========================================================================

  private spawnWorldVaults(): void {
    for (const cfg of WORLD_VAULTS) {
      const [vx, vz] = cfg.worldPos;
      if (!this.combatArt) continue;
      const rig = this.combatArt.createWorldVaultMesh(cfg);
      rig.group.position.set(vx, 0, vz);
      this.entitiesRoot.add(rig.group);
      this.worldVaults.push({
        config: cfg,
        rig,
        state: 'sealed',
        activationProgress: 0,
        wardenUids: [],
      });
    }
  }

  private updateWorldVaults(dt: number): void {
    for (const vault of this.worldVaults) {
      const [vx, vz] = vault.config.worldPos;
      if (vault.state === 'sealed') {
        const dist = dist2D(this.playerX, this.playerZ, vx, vz);
        if (dist <= 6.2) {
          vault.activationProgress = Math.min(
            1,
            vault.activationProgress + dt / Math.max(0.5, vault.config.activationSeconds)
          );
          if (Math.random() < dt * 4.5) {
            this.vfx.spawnBurst(
              new THREE.Vector3(vx, 1.6, vz),
              vault.config.accentColor,
              4,
              5,
              0.18
            );
          }
          if (vault.activationProgress >= 1) {
            this.awakenVaultEntity(vault);
          }
        }
      }
      vault.rig.update(this.simTime, dt, vault.state, vault.activationProgress);
    }
  }

  private awakenVaultEntity(vault: WorldVaultEntity): boolean {
    if (vault.state !== 'sealed') return false;

    const cfg = vault.config;
    const [vx, vz] = cfg.worldPos;
    vault.state = 'awakened';
    vault.activationProgress = 1;
    vault.wardenUids = [];

    audioEngine.playVaultAwaken();
    this.vfx.spawnShockwave(new THREE.Vector3(vx, 0.28, vz), 11.5, '#c084fc', 0.72);
    this.vfx.spawnShockwave(new THREE.Vector3(vx, 0.35, vz), 7.5, '#facc15', 0.55);
    this.vfx.spawnBurst(new THREE.Vector3(vx, 1.8, vz), '#c084fc', 20, 9, 0.26);
    this.addCameraShake(0.65);

    const wardenSpecs: Array<{
      enemyId: EnemyId;
      dx: number;
      dz: number;
      affix: EliteAffixId;
    }> = [
      { enemyId: 'carapace_brute', dx: 4.4, dz: -2.4, affix: 'frost_carapace' },
      { enemyId: 'phase_stalker', dx: -4.4, dz: 2.4, affix: 'swift_hunter' },
    ];

    for (const spec of wardenSpecs) {
      const sx = clamp(vx + spec.dx, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
      const sz = clamp(vz + spec.dz, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
      const warden = this.spawnEnemyAt(spec.enemyId, sx, sz, 1.0, spec.affix);
      warden.vaultId = cfg.id;
      vault.wardenUids.push(warden.uid);
      this.vfx.spawnShockwave(new THREE.Vector3(sx, 0.25, sz), 4.6, '#c084fc', 0.45);
    }

    this.showBanner(
      `星核密室苏醒 · ${cfg.name}`,
      '击溃 2 名精英守卫夺取密室秘宝',
      '#c084fc',
      3.8
    );
    this.spawnFloatingText(vx, 3.4, vz, '密室苏醒! 精英守卫现身!', '#c084fc', 1.35);
    this.broadcastSnapshot();
    return true;
  }

  private completeVaultUnlock(vault: WorldVaultEntity): void {
    if (vault.state !== 'awakened') return;

    const cfg = vault.config;
    const [vx, vz] = cfg.worldPos;
    vault.state = 'opened';
    this.pendingLootReturnName = cfg.name;

    audioEngine.playVaultUnlock();
    this.vfx.spawnLevelUpPillar(new THREE.Vector3(vx, 0, vz));
    this.vfx.spawnShockwave(new THREE.Vector3(vx, 0.28, vz), 12.5, '#fde047', 0.78);
    this.vfx.spawnBurst(new THREE.Vector3(vx, 1.8, vz), '#fde047', 24, 11, 0.3);
    this.addCameraShake(0.65);

    const mutMult = this.getMutatorChronoMult();
    const chronoGain = Math.round(cfg.rewardChrono * mutMult);
    this.scrap += cfg.rewardScrap;
    this.crystal += cfg.rewardCrystal;
    this.runStats.scrapHarvested += cfg.rewardScrap;
    this.runStats.crystalHarvested += cfg.rewardCrystal;
    this.runStats.chronoShardsEarned += chronoGain;
    this.runStats.vaultsOpened = (this.runStats.vaultsOpened ?? 0) + 1;
    this.runStats.score += Math.round(900 * mutMult);

    this.spawnFloatingText(
      vx,
      3.6,
      vz,
      `密室秘宝! +${cfg.rewardScrap}废料 +${cfg.rewardCrystal}晶核 +${chronoGain}碎片`,
      '#fde047',
      1.4
    );
    this.showBanner(
      `密室开启 · ${cfg.name}`,
      `+${cfg.rewardScrap}废料 +${cfg.rewardCrystal}晶核 +遗物三选一`,
      '#fde047',
      4.0
    );
    this.tryUnlockAchievement('ach_vault_breaker');
    this.rollAndGrantWaveGearDrop(Math.max(5, this.waveNumber + 2));
    this.enqueueDraft('relic');
    this.broadcastSnapshot();
  }

  private spawnArkBuilderDrones(): void {
    for (let i = 0; i < 2; i++) {
      const ang = i * Math.PI + 0.5;
      const dx = Math.cos(ang) * 7.5;
      const dz = Math.sin(ang) * 7.5;
      if (!this.combatArt) break;
      const rig = this.combatArt.createAutonomousDroneMesh('builder');
      rig.group.position.set(dx, 3.0, dz);
      this.entitiesRoot.add(rig.group);
      this.drones.push({
        uid: this.uidCounter++,
        role: 'builder',
        ownerTowerUid: null,
        x: dx,
        y: 3.0,
        z: dz,
        yaw: ang,
        orbitAngle: ang,
        fireCooldown: 0,
        weldTimer: 0,
        weldTargetX: 0,
        weldTargetY: 1.5,
        weldTargetZ: 0,
        weldBeamAccum: 0,
        working: false,
        rig,
      });
    }
  }

  private syncDroneHubDrones(tower: TowerEntity): void {
    if (tower.towerId !== 'drone_hub') return;
    const lvStats = TOWERS.drone_hub.levels[tower.level - 1];
    const desired = lvStats.droneCount ?? 2;
    const existing = this.drones.filter((d) => d.ownerTowerUid === tower.uid);

    for (let i = existing.length; i < desired; i++) {
      const ang = (i / Math.max(1, desired)) * Math.PI * 2;
      const dx = tower.x + Math.cos(ang) * 3.5;
      const dz = tower.z + Math.sin(ang) * 3.5;
      if (!this.combatArt) break;
      const rig = this.combatArt.createAutonomousDroneMesh('interceptor');
      rig.group.position.set(dx, 2.7, dz);
      this.entitiesRoot.add(rig.group);
      this.drones.push({
        uid: this.uidCounter++,
        role: 'interceptor',
        ownerTowerUid: tower.uid,
        x: dx,
        y: 2.7,
        z: dz,
        yaw: ang,
        orbitAngle: ang,
        fireCooldown: 0.25 + i * 0.12,
        weldTimer: 0,
        weldTargetX: tower.x,
        weldTargetY: 1.2,
        weldTargetZ: tower.z,
        weldBeamAccum: 0,
        working: false,
        rig,
      });
    }
  }

  private removeTowerDrones(towerUid: number): void {
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      if (d.ownerTowerUid === towerUid) {
        this.entitiesRoot.remove(d.rig.group);
        disposeObject3D(d.rig.group);
        this.drones.splice(i, 1);
      }
    }
  }

  private dispatchBuilderDrone(targetX: number, targetY: number, targetZ: number): void {
    const builders = this.drones.filter((d) => d.role === 'builder');
    if (builders.length === 0) return;

    // Pick idle builder closest to target, or closest builder overall
    let chosen = builders[0];
    let bestScore = Infinity;
    for (const b of builders) {
      const d = dist2D(b.x, b.z, targetX, targetZ);
      const score = d + (b.weldTimer > 0 ? 50 : 0);
      if (score < bestScore) {
        bestScore = score;
        chosen = b;
      }
    }

    chosen.weldTimer = 0.9;
    chosen.weldTargetX = targetX;
    chosen.weldTargetY = targetY;
    chosen.weldTargetZ = targetZ;
    chosen.weldBeamAccum = 0;
    audioEngine.playDroneWhir();
  }

  private findDroneHubTarget(hub: TowerEntity, effectiveRange: number): EnemyEntity | null {
    // Drone Hubs naturally excel at air interception while respecting explicit targetPriority
    if (hub.targetPriority === 'nearest') {
      const maxSq = effectiveRange * effectiveRange;
      let bestAir: EnemyEntity | null = null;
      let bestAirDist = Infinity;
      for (const e of this.enemies) {
        if (e.hp <= 0 || (e.isGuardian && !e.guardianAggro)) continue;
        if (!ENEMIES[e.enemyId].isFlying) continue;
        const dSq = distSq2D(hub.x, hub.z, e.x, e.z);
        if (dSq <= maxSq && dSq < bestAirDist) {
          bestAirDist = dSq;
          bestAir = e;
        }
      }
      if (bestAir) return bestAir;
    }
    return this.findTowerTarget(hub, effectiveRange, 0);
  }

  private updateDrones(dt: number): void {
    const stats = this.upgradeSystem.getStats();
    const pCfg = GAME_CONSTANTS.player;
    const shieldDamageBonus = (stats.flags['synergy_ark_aegis_evo'] ?? 0) > 0;

    for (const drone of this.drones) {
      drone.fireCooldown = Math.max(0, drone.fireCooldown - dt);
      drone.orbitAngle += dt * (drone.role === 'builder' ? 0.55 : 1.15);
      drone.working = false;

      if (drone.role === 'builder') {
        if (drone.weldTimer > 0) {
          const hoverX = drone.weldTargetX + Math.cos(drone.orbitAngle * 2.2) * 1.4;
          const hoverZ = drone.weldTargetZ + Math.sin(drone.orbitAngle * 2.2) * 1.4;
          const dx = hoverX - drone.x;
          const dz = hoverZ - drone.z;
          const dist = Math.hypot(dx, dz);
          const speed = 22.0;

          if (dist > 0.25) {
            const step = Math.min(dist, speed * dt);
            drone.x += (dx / dist) * step;
            drone.z += (dz / dist) * step;
          }
          drone.y = lerp(drone.y, drone.weldTargetY + 1.3, 1 - Math.exp(-8 * dt));
          drone.yaw = lerpAngle(
            drone.yaw,
            Math.atan2(drone.weldTargetX - drone.x, drone.weldTargetZ - drone.z),
            1 - Math.exp(-14 * dt)
          );

          if (dist <= 3.0) {
            drone.weldTimer -= dt;
            drone.working = true;
            drone.weldBeamAccum -= dt;
            if (drone.weldBeamAccum <= 0) {
              drone.weldBeamAccum = 0.12;
              this.vfx.spawnTracer(
                new THREE.Vector3(drone.x, drone.y - 0.12, drone.z),
                new THREE.Vector3(drone.weldTargetX, drone.weldTargetY, drone.weldTargetZ),
                '#22d3ee',
                0.085
              );
              this.vfx.spawnBurst(
                new THREE.Vector3(drone.weldTargetX, drone.weldTargetY, drone.weldTargetZ),
                '#38bdf8',
                3,
                4.5,
                0.13
              );
            }
          } else {
            // Safety decay while zooming across the outpost
            drone.weldTimer -= dt * 0.25;
          }
        } else {
          // Gentle patrol around Outpost Dawn
          const patrolR = 9.0 + (drone.uid % 2) * 2.5;
          const goalX = Math.cos(drone.orbitAngle) * patrolR;
          const goalZ = Math.sin(drone.orbitAngle) * patrolR;
          const dx = goalX - drone.x;
          const dz = goalZ - drone.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.1) {
            const step = Math.min(dist, 8.5 * dt);
            drone.x += (dx / dist) * step;
            drone.z += (dz / dist) * step;
            drone.yaw = lerpAngle(drone.yaw, Math.atan2(dx, dz), 1 - Math.exp(-6 * dt));
          }
          drone.y = lerp(
            drone.y,
            3.0 + Math.sin(this.simTime * 2.2 + drone.uid) * 0.35,
            1 - Math.exp(-6 * dt)
          );
        }
      } else {
        // Interceptor & Repair Drone attached to a drone_hub tower
        const hub = this.towers.find((t) => t.uid === drone.ownerTowerUid);
        if (!hub) continue;

        const lvStats = TOWERS.drone_hub.levels[hub.level - 1];
        const effectiveRange =
          lvStats.range * stats.towerRangeMult * (stats.perTowerRangeMult.drone_hub ?? 1);
        const powerRateMult = this.getTowerPowerRateMult(hub);
        const overclockBonus =
          hub.overclockTimer > 0 ? pCfg.overclockFireRateBonus * stats.overclockPower : 0;

        const targetEnemy = this.findDroneHubTarget(hub, effectiveRange);
        if (targetEnemy) {
          // Swoop toward engagement orbit around enemy
          const orbR = 4.6;
          const goalX = targetEnemy.x + Math.cos(drone.orbitAngle * 1.4) * orbR;
          const goalZ = targetEnemy.z + Math.sin(drone.orbitAngle * 1.4) * orbR;
          const dx = goalX - drone.x;
          const dz = goalZ - drone.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.15) {
            const step = Math.min(dist, 17.5 * dt);
            drone.x += (dx / dist) * step;
            drone.z += (dz / dist) * step;
          }
          drone.y = lerp(
            drone.y,
            Math.max(2.5, targetEnemy.y + 1.5),
            1 - Math.exp(-8 * dt)
          );
          drone.yaw = lerpAngle(
            drone.yaw,
            Math.atan2(targetEnemy.x - drone.x, targetEnemy.z - drone.z),
            1 - Math.exp(-15 * dt)
          );
          drone.working = true;

          if (dist2D(drone.x, drone.z, targetEnemy.x, targetEnemy.z) <= 10.5 && drone.fireCooldown <= 0) {
            const totalFireRate =
              lvStats.fireRate *
              stats.towerFireRateMult *
              (stats.perTowerFireRateMult.drone_hub ?? 1) *
              (1 + hub.auraFireRateBonus + overclockBonus) *
              powerRateMult;
            drone.fireCooldown = 1 / Math.max(0.3, totalFireRate);

            const aegisMult = shieldDamageBonus && hub.shield > 1 ? 1.25 : 1.0;
            const droneDmg =
              (lvStats.droneDamage ?? lvStats.damage) *
              stats.towerDamageMult *
              (stats.perTowerDamageMult.drone_hub ?? 1) *
              aegisMult;

            this.vfx.spawnTracer(
              new THREE.Vector3(drone.x, drone.y - 0.1, drone.z),
              new THREE.Vector3(targetEnemy.x, targetEnemy.y + 0.85, targetEnemy.z),
              '#2dd4bf',
              0.09
            );
            this.vfx.spawnBurst(
              new THREE.Vector3(targetEnemy.x, targetEnemy.y + 0.85, targetEnemy.z),
              '#2dd4bf',
              4,
              6,
              0.15
            );
            this.damageEnemy(targetEnemy, droneDmg, 'tower', false, hub, '#2dd4bf');
          }
        } else {
          // No enemy in range -> check for damaged nearby towers to repair!
          let damagedTower: TowerEntity | null = null;
          let lowestRatio = 1.0;
          for (const tw of this.towers) {
            if (tw.hp >= tw.maxHp) continue;
            if (dist2D(hub.x, hub.z, tw.x, tw.z) > effectiveRange) continue;
            const ratio = tw.hp / Math.max(1, tw.maxHp);
            if (ratio < lowestRatio) {
              lowestRatio = ratio;
              damagedTower = tw;
            }
          }

          if (damagedTower) {
            const goalX = damagedTower.x + Math.cos(drone.orbitAngle * 1.5) * 2.0;
            const goalZ = damagedTower.z + Math.sin(drone.orbitAngle * 1.5) * 2.0;
            const dx = goalX - drone.x;
            const dz = goalZ - drone.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.15) {
              const step = Math.min(dist, 14.5 * dt);
              drone.x += (dx / dist) * step;
              drone.z += (dz / dist) * step;
            }
            drone.y = lerp(drone.y, 2.7, 1 - Math.exp(-8 * dt));
            drone.yaw = lerpAngle(
              drone.yaw,
              Math.atan2(damagedTower.x - drone.x, damagedTower.z - drone.z),
              1 - Math.exp(-12 * dt)
            );

            if (dist2D(drone.x, drone.z, damagedTower.x, damagedTower.z) <= 4.5) {
              const repairRate = (lvStats.droneRepairPerSec ?? 8) * powerRateMult;
              damagedTower.hp = Math.min(damagedTower.maxHp, damagedTower.hp + repairRate * dt);
              damagedTower.rig.setHealthRatio(damagedTower.hp / Math.max(1, damagedTower.maxHp));
              drone.working = true;
              drone.weldBeamAccum -= dt;
              if (drone.weldBeamAccum <= 0) {
                drone.weldBeamAccum = 0.16;
                this.vfx.spawnTracer(
                  new THREE.Vector3(drone.x, drone.y - 0.15, drone.z),
                  new THREE.Vector3(damagedTower.x, 1.15, damagedTower.z),
                  '#22d3ee',
                  0.08
                );
              }
            }
          } else {
            // Orbit around parent drone hub
            const orbitR = 4.2 + (drone.uid % 3) * 1.25;
            const goalX = hub.x + Math.cos(drone.orbitAngle) * orbitR;
            const goalZ = hub.z + Math.sin(drone.orbitAngle) * orbitR;
            const dx = goalX - drone.x;
            const dz = goalZ - drone.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.1) {
              const step = Math.min(dist, 11.5 * dt);
              drone.x += (dx / dist) * step;
              drone.z += (dz / dist) * step;
              drone.yaw = lerpAngle(drone.yaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
            }
            drone.y = lerp(
              drone.y,
              2.6 + Math.sin(this.simTime * 2.8 + drone.uid) * 0.28,
              1 - Math.exp(-6 * dt)
            );
          }
        }
      }

      drone.rig.group.position.set(drone.x, drone.y, drone.z);
      drone.rig.group.rotation.y = drone.yaw;
      drone.rig.update(this.simTime, dt, drone.working);
    }
  }

  // ==========================================================================
  // Snapshot Generation & Broadcast
  // ==========================================================================

  private projectWorldToEdgeClamped(
    wx: number,
    wy: number,
    wz: number
  ): { screenX: number; screenY: number; angleDeg: number; offscreen: boolean } {
    this.tempBossProjVec.set(wx, wy, wz).project(this.camera);
    let nx = this.tempBossProjVec.x;
    let ny = this.tempBossProjVec.y;
    const behind = this.tempBossProjVec.z > 1;
    if (behind) {
      nx = -nx;
      ny = -ny;
    }
    const offscreen = behind || Math.abs(nx) > 0.88 || Math.abs(ny) > 0.82;
    const sxRaw = nx * 0.5 + 0.5;
    const syRaw = -ny * 0.5 + 0.5;
    const dxScreen = sxRaw - 0.5;
    const dyScreen = syRaw - 0.5;
    const angleDeg = (Math.atan2(dyScreen, dxScreen) * 180) / Math.PI;
    const halfW = 0.43;
    const halfH = 0.34;
    const scaleEdge = Math.max(
      Math.abs(dxScreen) / halfW,
      Math.abs(dyScreen) / halfH,
      1
    );
    const clampedX = clamp(0.5 + dxScreen / scaleEdge, 0.08, 0.92);
    const topFloor = Math.abs(clampedX - 0.5) < 0.24 ? 0.23 : 0.14;
    const clampedY = clamp(0.5 + dyScreen / scaleEdge, topFloor, 0.8);
    return { screenX: clampedX, screenY: clampedY, angleDeg, offscreen };
  }

  private computeTopContributors(
    map: Partial<Record<DamageSourceKey, { damage: number; kills: number }>>
  ): DamageContributionEntry[] {
    const entries = (Object.keys(map) as DamageSourceKey[])
      .map((k) => ({ key: k, damage: map[k]?.damage ?? 0, kills: map[k]?.kills ?? 0 }))
      .filter((e) => e.damage > 0)
      .sort((a, b) => b.damage - a.damage)
      .slice(0, 5);
    if (entries.length === 0) return [];

    const total = entries.reduce((acc, e) => acc + e.damage, 0);
    const rawPcts = entries.map((e) => (e.damage / Math.max(1, total)) * 100);
    const roundedPcts = rawPcts.map((p) => Math.floor(p));
    let rem = 100 - roundedPcts.reduce((acc, p) => acc + p, 0);
    const order = rawPcts
      .map((p, i) => ({ i, frac: p - roundedPcts[i] }))
      .sort((a, b) => b.frac - a.frac);
    for (let k = 0; k < order.length && rem > 0; k++) {
      roundedPcts[order[k].i] += 1;
      rem--;
    }

    return entries.map((e, i) => {
      const meta =
        e.key === 'player'
          ? { label: '主控机甲', color: '#38bdf8' }
          : e.key === 'superweapon'
            ? { label: '天基裁决', color: '#fde047' }
            : { label: TOWERS[e.key].name, color: TOWERS[e.key].accentColor };
      return {
        source: e.key,
        label: meta.label,
        color: meta.color,
        damage: Math.round(e.damage),
        kills: e.kills,
        pct: roundedPcts[i],
      };
    });
  }

  private computeTowerSynergyTags(t: TowerEntity): TowerSynergyTag[] {
    const tags: TowerSynergyTag[] = [];
    const lvStats = TOWERS[t.towerId].levels[t.level - 1];
    if (!t.isPowered) {
      tags.push({ kind: 'power', label: '未供电 · 55%射速', color: '#f97316' });
    } else if (this.powerOverdrive && lvStats.powerMw < 0) {
      tags.push({ kind: 'power', label: '超载供电 +15%', color: '#38bdf8' });
    }

    if (t.towerId === 'solar_collector') {
      const stats = this.upgradeSystem.getStats();
      const auraRange =
        lvStats.range * stats.towerRangeMult * (stats.perTowerRangeMult.solar_collector ?? 1);
      const auraRangeSq = auraRange * auraRange;
      const buffsAny = this.towers.some(
        (other) =>
          other.uid !== t.uid &&
          other.towerId !== 'solar_collector' &&
          other.towerId !== 'alloy_wall' &&
          distSq2D(t.x, t.z, other.x, other.z) <= auraRangeSq
      );
      if (buffsAny) {
        tags.push({ kind: 'solar', label: '日耀供能 · 增益中', color: '#facc15' });
      }
    } else if (t.towerId !== 'alloy_wall' && t.auraFireRateBonus > 0) {
      tags.push({
        kind: 'solar',
        label: `日耀增幅 +${Math.round(t.auraFireRateBonus * 100)}%`,
        color: '#facc15',
      });
    }

    if (t.towerId === 'arc_tesla' || t.towerId === 'railgun_spire') {
      if (
        this.towers.some(
          (other) =>
            other.towerId === 'cryo_pylon' &&
            distSq2D(t.x, t.z, other.x, other.z) <= SYNERGY_BRITTLE_RANGE_SQ
        )
      ) {
        tags.push({ kind: 'brittle', label: '脆裂过载 +35%', color: '#c084fc' });
      }
    } else if (t.towerId === 'plasma_mortar') {
      if (
        this.towers.some(
          (other) =>
            other.towerId === 'cryo_pylon' &&
            distSq2D(t.x, t.z, other.x, other.z) <= SYNERGY_THERMAL_RANGE_SQ
        )
      ) {
        tags.push({ kind: 'thermal', label: '热能蒸爆 +30%', color: '#fb923c' });
      }
    } else if (t.towerId === 'cryo_pylon') {
      if (
        this.towers.some(
          (other) =>
            (other.towerId === 'arc_tesla' || other.towerId === 'railgun_spire') &&
            distSq2D(t.x, t.z, other.x, other.z) <= SYNERGY_BRITTLE_RANGE_SQ
        )
      ) {
        tags.push({ kind: 'brittle', label: '脆裂过载 +35%', color: '#c084fc' });
      }
      if (
        this.towers.some(
          (other) =>
            other.towerId === 'plasma_mortar' &&
            distSq2D(t.x, t.z, other.x, other.z) <= SYNERGY_THERMAL_RANGE_SQ
        )
      ) {
        tags.push({ kind: 'thermal', label: '热能蒸爆 +30%', color: '#fb923c' });
      }
    }

    return tags;
  }

  private computeWaveLaneIntel(): WaveLaneIntel[] {
    if (this.screen !== 'playing' || this.phase !== 'day') return [];

    const laneMap = new Map<
      SpawnDirection,
      { totalCount: number; hasBoss: boolean; counts: Map<EnemyId, number> }
    >();
    for (const g of this.currentWaveConfig.groups) {
      let lane = laneMap.get(g.direction);
      if (!lane) {
        lane = { totalCount: 0, hasBoss: false, counts: new Map<EnemyId, number>() };
        laneMap.set(g.direction, lane);
      }
      const cnt = this.getMutatedGroupCount(g.enemyId, g.count);
      lane.totalCount += cnt;
      if (ENEMIES[g.enemyId].isBoss) lane.hasBoss = true;
      lane.counts.set(g.enemyId, (lane.counts.get(g.enemyId) ?? 0) + cnt);
    }

    const result: WaveLaneIntel[] = [];
    for (const [direction, lane] of laneMap.entries()) {
      const enemies: WaveLaneEnemySummary[] = Array.from(lane.counts.entries())
        .map(([enemyId, count]) => ({
          enemyId,
          label: WAVE_ENEMY_SHORT_LABELS[enemyId] ?? ENEMIES[enemyId].name,
          count,
          isBoss: ENEMIES[enemyId].isBoss,
        }))
        .sort((a, b) => (b.isBoss ? 1 : 0) - (a.isBoss ? 1 : 0) || b.count - a.count)
        .slice(0, 3);

      const dv = directionToVector(direction);
      const worldX = dv.x * WAVE_LANE_MARKER_RADIUS;
      const worldZ = dv.z * WAVE_LANE_MARKER_RADIUS;
      const proj = this.projectWorldToEdgeClamped(worldX, 1.4, worldZ);

      result.push({
        direction,
        directionLabel: SPAWN_DIRECTION_LABELS[direction],
        hasBoss: lane.hasBoss,
        totalCount: lane.totalCount,
        enemies,
        worldX,
        worldZ,
        screenX: proj.screenX,
        screenY: proj.screenY,
        angleDeg: proj.angleDeg,
        offscreen: proj.offscreen,
      });
    }
    return result;
  }

  private computePoiLocators(): PoiLocatorSnapshot[] {
    if (this.screen !== 'playing' || this.phase !== 'day') return [];
    const result: PoiLocatorSnapshot[] = [];

    // Nearest sealed Ancient Star-Vault (>8m away)
    let nearestVault: WorldVaultEntity | null = null;
    let nearestVaultDist = Infinity;
    for (const v of this.worldVaults) {
      if (v.state !== 'sealed') continue;
      const d = dist2D(this.playerX, this.playerZ, v.config.worldPos[0], v.config.worldPos[1]);
      if (d < nearestVaultDist) {
        nearestVaultDist = d;
        nearestVault = v;
      }
    }
    if (nearestVault && nearestVaultDist > 8) {
      const [vx, vz] = nearestVault.config.worldPos;
      const proj = this.projectWorldToEdgeClamped(vx, 2.2, vz);
      result.push({
        id: nearestVault.config.id,
        kind: 'vault',
        name: '星核密室',
        directionLabel: this.getDirectionLabelFromOrigin(vx - this.playerX, vz - this.playerZ),
        distanceMeters: Math.round(nearestVaultDist),
        screenX: proj.screenX,
        screenY: proj.screenY,
        angleDeg: proj.angleDeg,
        offscreen: proj.offscreen,
        accentColor: '#c084fc',
      });
    }

    // Nearest uncaptured World Relay (>8m away)
    let nearestRelay: WorldRelayEntity | null = null;
    let nearestRelayDist = Infinity;
    for (const r of this.worldRelays) {
      if (r.captured) continue;
      const d = dist2D(this.playerX, this.playerZ, r.x, r.z);
      if (d < nearestRelayDist) {
        nearestRelayDist = d;
        nearestRelay = r;
      }
    }
    if (nearestRelay && nearestRelayDist > 8) {
      const proj = this.projectWorldToEdgeClamped(nearestRelay.x, 3.0, nearestRelay.z);
      result.push({
        id: nearestRelay.config.id,
        kind: 'relay',
        name: nearestRelay.config.name,
        directionLabel: this.getDirectionLabelFromOrigin(
          nearestRelay.x - this.playerX,
          nearestRelay.z - this.playerZ
        ),
        distanceMeters: Math.round(nearestRelayDist),
        screenX: proj.screenX,
        screenY: proj.screenY,
        angleDeg: proj.angleDeg,
        offscreen: proj.offscreen,
        accentColor: '#f59e0b',
      });
    }

    // Urgent return-to-Beacon indicator when <=10s prep remaining outside safe plateau
    const distToBeacon = Math.hypot(this.playerX, this.playerZ);
    if (this.prepTimeRemaining <= 10.0 && distToBeacon > GAME_CONSTANTS.beaconPlateauRadius) {
      const proj = this.projectWorldToEdgeClamped(0, 4.0, 0);
      result.push({
        id: 'beacon_return',
        kind: 'beacon_return',
        name: '回防信标',
        directionLabel: this.getDirectionLabelFromOrigin(-this.playerX, -this.playerZ),
        distanceMeters: Math.round(distToBeacon),
        screenX: proj.screenX,
        screenY: proj.screenY,
        angleDeg: proj.angleDeg,
        offscreen: proj.offscreen,
        accentColor: '#fbbf24',
        urgent: true,
      });
    }

    return result;
  }

  private buildSnapshot(): GameStateSnapshot {
    const stats = this.upgradeSystem.getStats();

    // Remaining wave enemies count (unspawned + alive non-guardian wave enemies)
    let unspawned = 0;
    for (const g of this.activeSpawnGroups) unspawned += g.remaining;
    let aliveWaveEnemies = 0;
    let guardiansRemaining = 0;
    for (const e of this.enemies) {
      if (e.isGuardian) {
        guardiansRemaining++;
      } else if (!e.vaultId && !e.isGoldenLoot) {
        aliveWaveEnemies++;
      }
    }
    const enemiesRemaining = this.phase === 'night' ? unspawned + aliveWaveEnemies : 0;

    // Damaged towers summary for Repair All (KeyF)
    let damagedTowerCount = 0;
    let repairAllTowersCost = 0;
    for (const t of this.towers) {
      if (t.hp < t.maxHp) {
        damagedTowerCount++;
        repairAllTowersCost += this.computeTowerRepairCost(t);
      }
    }

    // Selected tower snapshot
    let selectedTower: SelectedTowerSnapshot | null = null;
    if (this.selectedTowerUid !== null) {
      const t = this.towers.find((tw) => tw.uid === this.selectedTowerUid);
      if (t) {
        const cfg = TOWERS[t.towerId];
        const canUpgrade = t.level < 3;
        const nextLevelStats = t.level === 1 ? cfg.levels[1] : t.level === 2 ? cfg.levels[2] : null;
        const nextCost = nextLevelStats
          ? this.upgradeSystem.getDiscountedTowerCost(
              nextLevelStats.scrapCost,
              nextLevelStats.crystalCost
            )
          : { scrap: 0, crystal: 0 };
        const refundRatio = this.phase === 'day' ? TOWER_SELL_REFUND_PREP : TOWER_SELL_REFUND_COMBAT;
        let sameTypeUpgradeCount = 0;
        let sameTypeUpgradeScrapCost = 0;
        let sameTypeUpgradeCrystalCost = 0;
        let sameTypeAffordableCount = 0;
        if (canUpgrade) {
          for (const tw of this.towers) {
            if (tw.towerId === t.towerId && tw.level === t.level) {
              sameTypeUpgradeCount++;
            }
          }
          sameTypeUpgradeScrapCost = sameTypeUpgradeCount * nextCost.scrap;
          sameTypeUpgradeCrystalCost = sameTypeUpgradeCount * nextCost.crystal;
          const maxByScrap =
            nextCost.scrap > 0 ? Math.floor(this.scrap / nextCost.scrap) : sameTypeUpgradeCount;
          const maxByCrystal =
            nextCost.crystal > 0
              ? Math.floor(this.crystal / nextCost.crystal)
              : sameTypeUpgradeCount;
          sameTypeAffordableCount = Math.max(
            0,
            Math.min(sameTypeUpgradeCount, maxByScrap, maxByCrystal)
          );
        }
        selectedTower = {
          uid: t.uid,
          towerId: t.towerId,
          level: t.level,
          hp: Math.ceil(t.hp),
          maxHp: t.maxHp,
          kills: t.kills,
          totalDamage: t.totalDamage,
          canUpgrade,
          upgradeScrapCost: nextCost.scrap,
          upgradeCrystalCost: nextCost.crystal,
          repairScrapCost: this.computeTowerRepairCost(t),
          sellScrapRefund: Math.round(t.investedScrap * refundRatio),
          sellCrystalRefund: Math.round(t.investedCrystal * refundRatio),
          overclocked: t.overclockTimer > 0,
          targetPriority: t.targetPriority,
          powerMw: cfg.levels[t.level - 1].powerMw,
          isPowered: t.isPowered,
          synergyTags: this.computeTowerSynergyTags(t),
          synergyTriggers: t.synergyTriggers,
          sameTypeUpgradeCount,
          sameTypeUpgradeScrapCost,
          sameTypeUpgradeCrystalCost,
          sameTypeAffordableCount,
        };
      }
    }

    // Active Boss HUD Snapshot + Boss Arrival Intro + Persistent Off-Screen Locator
    let activeBoss: BossHudSnapshot | null = null;
    let bossIntro: BossIntroSnapshot | null = null;
    let bossLocator: BossLocatorSnapshot | null = null;
    const boss = this.enemies.find((e) => ENEMIES[e.enemyId].isBoss);
    if (boss) {
      const bCfg = ENEMIES[boss.enemyId];
      activeBoss = {
        enemyId: boss.enemyId,
        name: bCfg.name,
        callsign: bCfg.callsign,
        hp: Math.max(0, Math.ceil(boss.hp)),
        maxHp: boss.maxHp,
        activeSkillName: boss.activeSkill ? boss.activeSkill.skill.name : null,
      };

      const distMeters = Math.round(dist2D(this.playerX, this.playerZ, boss.x, boss.z));
      const directionLabel = this.getDirectionLabelFromOrigin(
        boss.x - this.playerX,
        boss.z - this.playerZ
      );

      if (this.bossIntroTimer > 0 && this.bossIntroMeta) {
        bossIntro = {
          enemyId: this.bossIntroMeta.enemyId,
          name: this.bossIntroMeta.name,
          callsign: this.bossIntroMeta.callsign,
          directionLabel,
          distanceMeters: distMeters,
          tip: this.bossIntroMeta.tip,
          accentColor: this.bossIntroMeta.accentColor,
          progress: clamp(1 - this.bossIntroTimer / Math.max(0.1, this.bossIntroDuration), 0, 1),
        };
      }

      // Project Boss world position to screen for persistent off-screen directional pointer
      const bossProj = this.projectWorldToEdgeClamped(boss.x, boss.y + 2.0, boss.z);

      bossLocator = {
        name: bCfg.name,
        directionLabel,
        distanceMeters: distMeters,
        screenX: bossProj.screenX,
        screenY: bossProj.screenY,
        angleDeg: bossProj.angleDeg,
        offscreen: bossProj.offscreen,
        accentColor: bCfg.accentColor || '#ef4444',
      };
    }

    // V12.1 Active Golden Loot Scarab Locator & HUD Snapshot
    let activeGoldenLoot: GoldenLootSnapshot | null = null;
    const goldenLoot = this.enemies.find((e) => e.isGoldenLoot && e.hp > 0);
    if (goldenLoot) {
      const distMeters = Math.round(dist2D(this.playerX, this.playerZ, goldenLoot.x, goldenLoot.z));
      const directionLabel = this.getDirectionLabelFromOrigin(
        goldenLoot.x - this.playerX,
        goldenLoot.z - this.playerZ
      );

      const lootProj = this.projectWorldToEdgeClamped(
        goldenLoot.x,
        goldenLoot.y + 1.4,
        goldenLoot.z
      );

      activeGoldenLoot = {
        name: '黄金宝藏虫',
        hp: Math.max(0, Math.ceil(goldenLoot.hp)),
        maxHp: goldenLoot.maxHp,
        remainingSec: Number(Math.max(0, goldenLoot.goldenEscapeTimer ?? 0).toFixed(1)),
        durationSec: goldenLoot.goldenEscapeDuration ?? 20,
        directionLabel,
        distanceMeters: distMeters,
        screenX: lootProj.screenX,
        screenY: lootProj.screenY,
        angleDeg: lootProj.angleDeg,
        offscreen: lootProj.offscreen,
      };
    }

    // Minimap Blips
    const blips: MinimapBlip[] = [
      { x: 0, z: 0, kind: 'beacon', color: '#38bdf8' },
      { x: this.playerX, z: this.playerZ, kind: 'player', color: '#ffffff' },
    ];
    for (const t of this.towers) {
      blips.push({ x: t.x, z: t.z, kind: 'tower', color: TOWERS[t.towerId].accentColor });
    }
    for (const e of this.enemies) {
      if (e.isGoldenLoot) {
        blips.push({
          x: e.x,
          z: e.z,
          kind: 'golden_loot',
          color: '#fde047',
        });
        continue;
      }
      const isBoss = ENEMIES[e.enemyId].isBoss;
      blips.push({
        x: e.x,
        z: e.z,
        kind: isBoss ? 'boss' : 'enemy',
        color: isBoss
          ? '#ef4444'
          : e.eliteAffix
            ? ELITE_AFFIXES[e.eliteAffix].accentColor
            : e.isGuardian && !e.guardianAggro
              ? '#f59e0b'
              : '#f43f5e',
      });
    }
    for (const n of this.resourceNodes) {
      blips.push({
        x: n.x,
        z: n.z,
        kind: n.kind,
        color:
          n.kind === 'relic'
            ? '#fde047'
            : n.kind === 'field_log'
              ? '#38bdf8'
              : n.kind === 'crystal'
                ? '#22d3ee'
                : '#fb923c',
      });
    }
    for (const relay of this.worldRelays) {
      blips.push({
        x: relay.x,
        z: relay.z,
        kind: 'relay',
        color: relay.captured ? relay.config.accentColor : '#facc15',
      });
    }
    for (const vault of this.worldVaults) {
      if (vault.state !== 'opened') {
        blips.push({
          x: vault.config.worldPos[0],
          z: vault.config.worldPos[1],
          kind: 'relic',
          color: vault.config.accentColor,
        });
      }
    }
    for (const d of this.drones) {
      blips.push({
        x: d.x,
        z: d.z,
        kind: 'drone',
        color: d.role === 'builder' ? '#38bdf8' : '#2dd4bf',
      });
    }

    const currentBiome: BiomeId = getBiomeAt(this.playerX, this.playerZ);
    const inOutpostSafeZone = Math.hypot(this.playerX, this.playerZ) < GAME_CONSTANTS.beaconPlateauRadius;
    const synergies: ActiveSynergyStatus[] = this.upgradeSystem.getSynergyStatuses();
    let capturedBastionCount = 0;
    for (const relay of this.worldRelays) {
      if (relay.captured && relay.config.isDefenseBastion) {
        capturedBastionCount++;
      }
    }
    const telemetry = this.computeTelemetrySnapshot(stats);
    const openedVaultIds: string[] = [];
    let activeVaultEvent: { id: string; name: string; wardensRemaining: number } | null = null;
    for (const vault of this.worldVaults) {
      if (vault.state === 'opened') {
        openedVaultIds.push(vault.config.id);
      } else if (vault.state === 'awakened' && !activeVaultEvent) {
        activeVaultEvent = {
          id: vault.config.id,
          name: vault.config.name,
          wardensRemaining: vault.wardenUids.length,
        };
      }
    }

    return {
      screen: this.screen,
      difficulty: this.difficulty,
      phase: this.phase,
      waveNumber: this.waveNumber,
      waveTitle: this.currentWaveConfig.title,
      waveSubtitle: this.currentWaveConfig.subtitle,
      isBossWave: this.currentWaveConfig.isBossWave,
      isEndless: this.isEndless,
      prepTimeRemaining: Math.max(0, this.prepTimeRemaining),
      prepTimeTotal: this.prepTimeTotal,
      earlyLaunchScrapBonus: this.computeEarlyLaunchBonus(),
      earlyLaunchCrystalBonus: this.computeEarlyLaunchCrystalBonus(),
      enemiesRemaining,
      enemiesTotalInWave: this.enemiesTotalInWave,
      spawnDirections: this.currentWaveConfig.directions,
      currentBiome,
      inOutpostSafeZone,

      scrap: Math.floor(this.scrap),
      crystal: Math.floor(this.crystal),
      level: this.level,
      xp: Math.floor(this.xp),
      xpToNext: this.xpToNext,

      beaconHp: Math.max(0, Math.ceil(this.beaconHp)),
      beaconMaxHp: this.beaconMaxHp,
      beaconRepairCost: GAME_CONSTANTS.beaconManualRepairScrapCost,

      playerHp: Math.max(0, Math.ceil(this.playerHp)),
      playerMaxHp: this.playerMaxHp,
      playerShield: Math.max(0, Math.ceil(this.playerShield)),
      playerMaxShield: this.playerMaxShield,
      dashCooldownRemaining: this.dashCooldownRemaining,
      dashCooldownMax: stats.dashCooldown,
      orbitalCooldownRemaining: this.orbitalCooldownRemaining,
      orbitalCooldownMax: stats.orbitalCooldown,
      orbitalAiming: this.orbitalAiming,
      overclockCooldownRemaining: this.overclockCooldownRemaining,
      overclockCooldownMax: stats.overclockCooldown,
      autoAimEnabled: this.autoAimEnabled,
      phoenixAvailable: this.phoenixAvailable,
      weaponMode: this.weaponMode,
      selectedMechId: this.upgradeSystem.getMechId(),
      evolutionTier: this.evolutionTier,
      activeGearDropToast: this.activeGearDropToast,
      isArmoryPreviewing: this.isArmoryPreviewing,
      armoryPreviewEvoTier: this.armoryPreviewEvoTier,
      activeGearSets: this.upgradeSystem.getGearSetStatuses(),

      powerProducedMw: this.powerProducedMw,
      powerConsumedMw: this.powerConsumedMw,
      powerEfficiency: this.powerEfficiency,
      powerOverdrive: this.powerOverdrive,
      arkMegastructurePct: this.computeArkMegastructurePct(),
      capturedRelayIds: this.getCapturedRelayIds(),
      capturingRelay: this.capturingRelay ? { ...this.capturingRelay } : null,
      activeDronesCount: this.drones.length,
      weatherState: this.weatherState,

      superweaponCharge: Number(
        clamp(this.superweaponCharge, 0, SUPERWEAPON_CONSTANTS.maxCharge).toFixed(1)
      ),
      superweaponReady: this.superweaponCharge >= SUPERWEAPON_CONSTANTS.maxCharge,
      superweaponActive: this.superweaponActiveTimer > 0 || this.superweaponLockTimer > 0,
      superweaponLocking: this.superweaponLockTimer > 0,
      superweaponLockProgress:
        this.superweaponLockTimer > 0
          ? clamp(1 - this.superweaponLockTimer / this.superweaponLockDuration, 0, 1)
          : 0,
      capturedBastionCount,
      telemetry,

      waveLaneIntel: this.computeWaveLaneIntel(),
      poiLocators: this.computePoiLocators(),
      buildPreviewHint: this.buildPreviewHint ? { ...this.buildPreviewHint } : null,
      hurtArc:
        this.hurtArcTimer > 0
          ? {
              angleDeg: this.hurtArcAngleDeg,
              intensity: clamp(this.hurtArcTimer / HURT_ARC_DURATION, 0, 1),
            }
          : null,

      activeMutators: [...this.activeMutators],
      isDailyTrial: this.isDailyTrial,
      mutatorChronoMult: this.getMutatorChronoMult(),
      openedVaultIds,
      activeVaultEvent,
      waveEnemyPreview: this.computeWaveEnemyPreview(),

      buildModeTowerId: this.buildModeTowerId,
      selectedTower,
      towerCount: this.towers.length,
      damagedTowerCount,
      repairAllTowersCost,

      comboCount: this.comboCount,
      comboTimerRatio: this.comboCount > 0 ? clamp(this.comboTimer / COMBO_DURATION, 0, 1) : 0,
      comboTierLabel: this.getComboTierLabel(),
      fever: {
        active: this.feverTimer > 0,
        meterRatio:
          this.feverTimer > 0
            ? clamp(this.feverTimer / Math.max(0.01, this.feverDuration), 0, 1)
            : clamp(this.comboCount / 20, 0, 1),
        remainingSec: Number(this.feverTimer.toFixed(2)),
        durationSec: this.feverDuration,
        surgeCount: this.feverSurgeCount,
      } satisfies FeverStateSnapshot,
      activeWaveGrade: this.activeWaveGrade ? { ...this.activeWaveGrade } : null,
      guardiansRemaining,

      draft: this.activeDraft,
      ownedUpgrades: this.upgradeSystem.getOwnedList(),
      synergies,

      activeBoss,
      bossIntro,
      bossLocator,
      activeGoldenLoot,
      activeBountyToast: this.activeBountyToast ? { ...this.activeBountyToast } : null,
      onboarding: {
        moved: this.onboardingMoved,
        builtTower: this.onboardingBuiltTower || this.towers.length > 0,
        usedSkill: this.onboardingUsedSkill,
        startedWave: this.onboardingStartedWave || this.phase === 'night' || this.waveNumber > 1,
        completedCount:
          (this.onboardingMoved ? 1 : 0) +
          (this.onboardingBuiltTower || this.towers.length > 0 ? 1 : 0) +
          (this.onboardingUsedSkill ? 1 : 0) +
          (this.onboardingStartedWave || this.phase === 'night' || this.waveNumber > 1 ? 1 : 0),
        rewardGranted: this.onboardingRewardGranted,
      } satisfies OnboardingProgressSnapshot,
      activeTransmission: this.narrative.getActiveTransmission(),
      discoveredLogToast: this.narrative.getActiveLogToast(),
      activeAchievementToast: this.activeAchievementToast,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      bannerAccent: this.bannerAccent,

      stats: {
        ...this.runStats,
        damageBySource: Object.fromEntries(
          (Object.keys(this.runDamageBySource) as DamageSourceKey[]).map((k) => {
            const rec = this.runDamageBySource[k]!;
            return [k, { damage: rec.damage, kills: rec.kills }];
          })
        ) as Partial<Record<DamageSourceKey, { damage: number; kills: number }>>,
        synergyTriggers: this.runStats.synergyTriggers ?? 0,
      },
      blips,
      floatingTexts: this.floatingTexts.map((ft) => ({ ...ft })),
      fps: Math.round(this.fpsSmoothed),
      profile: metaStore.getProfile(),
    };
  }

  private broadcastSnapshot(): void {
    this.latestSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener(this.latestSnapshot);
    }
  }

  // ==========================================================================
  // Cleanup & Graphics Quality
  // ==========================================================================

  private clearRunEntities(): void {
    for (const t of this.towers) {
      this.entitiesRoot.remove(t.rig.group);
      disposeObject3D(t.rig.group);
    }
    this.towers = [];

    for (const e of this.enemies) {
      this.entitiesRoot.remove(e.rig.group);
      disposeObject3D(e.rig.group);
    }
    this.enemies = [];

    for (const p of this.projectiles) {
      this.entitiesRoot.remove(p.mesh);
    }
    this.projectiles = [];

    for (const n of this.resourceNodes) {
      this.entitiesRoot.remove(n.rig.group);
      disposeObject3D(n.rig.group);
    }
    this.resourceNodes = [];

    for (const pk of this.pickups) {
      this.entitiesRoot.remove(pk.mesh);
      disposeObject3D(pk.mesh);
    }
    this.pickups = [];

    for (const nz of this.napalmZones) {
      this.entitiesRoot.remove(nz.mesh);
      (nz.mesh.material as THREE.Material).dispose();
    }
    this.napalmZones = [];

    for (const r of this.worldRelays) {
      this.entitiesRoot.remove(r.rig.group);
      disposeObject3D(r.rig.group);
    }
    this.worldRelays = [];
    this.capturingRelay = null;

    for (const v of this.worldVaults) {
      this.entitiesRoot.remove(v.rig.group);
      v.rig.dispose();
    }
    this.worldVaults = [];

    for (const d of this.drones) {
      this.entitiesRoot.remove(d.rig.group);
      disposeObject3D(d.rig.group);
    }
    this.drones = [];

    this.pendingOrbitalStrikes = [];
    this.pendingTitanAftershocks = [];
    this.pendingRocketSalvos = [];
    this.titanDomeTimer = 0;
    this.titanDomeThornsAccum = 0;
    this.titanDomeMesh.visible = false;
    this.valkyrieOverdriveTimer = 0;
    this.solarisMatrixTimer = 0;
    this.solarisMatrixPulseAccum = 0;
    this.solarisMatrixMidNovaFired = false;
    this.solarisMatrixGroup.visible = false;
    this.usedSolarisMatrixThisRun = false;
    this.dysonAutoFlareTimer = 12.0;
    this.orbitalArrayTimer = 1.6;
    this.voidNovaDepth = 0;
    this.superweaponLockTimer = 0;
    this.hurtArcTimer = 0;
    this.lastPrepTickSec = 6;
    this.superweaponActiveTimer = 0;
    this.superweaponElapsed = 0;
    this.superweaponBaseDamage = 0;
    this.superweaponPulseStage = 0;
    this.isSuperweaponDamage = false;
    this.playerDmgSamples = [];
    this.towerDmgSamples = [];
    this.floatingTexts = [];
    this.floatingTextSlotOffsets.clear();
    this.activeSpawnGroups = [];
    this.buildPreviewHint = null;
    this.lastBuildPreviewSig = '';
    this.upgradeRangePreviewActive = false;
    this.clearUpgradePreviewRing();
    this.pendingLootReturnName = null;
    this.lootReturnBoostTimer = 0;
    this.dashGhostAccum = 0;
    this.powerGridVisuals.rebuildLinks([]);
    this.tacticalTelegraph.setWaveDirections([], false);
    this.tacticalTelegraph.setSynergyLinks([]);
    this.tacticalTelegraph.setPreviewLinks([]);
    this.clearWaveWarningChevrons();
  }

  private applyGraphicsQuality(q: GraphicsQuality): void {
    this.activeQuality = q;
    const dpr = window.devicePixelRatio || 1;
    const isSw = this.postFX.getIsSoftwareGpu();

    if (q === 'high') {
      this.renderer.setPixelRatio(isSw ? 1 : Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = isSw ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(isSw ? 512 : 2048, isSw ? 512 : 2048);
    } else if (q === 'medium') {
      this.renderer.setPixelRatio(isSw ? 1 : Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = isSw ? THREE.BasicShadowMap : THREE.PCFShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(isSw ? 512 : 1024, isSw ? 512 : 1024);
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    }

    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.postFX.setQuality(q);
  }

  // ==========================================================================
  // Input & Resize Event Wiring
  // ==========================================================================

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.handleResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('wheel', this.onWheel, { passive: false });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.handleResize);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('wheel', this.onWheel);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  private readonly handleResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth || 1280;
    const height = this.container.clientHeight || window.innerHeight || 720;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.postFX.setSize(width, height);
  };

  private readonly onWindowBlur = (): void => {
    this.keysDown.clear();
    this.mouseLeftDown = false;
    this.armoryDragActive = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.screen !== 'playing') return;
    e.preventDefault();
    this.adjustCameraZoom(Math.sign(e.deltaY) * 2.0);
  };

  private updateMouseWorldFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(GROUND_PLANE, TEMP_VEC3);
    if (hit) {
      this.mouseWorld.copy(hit);
      if (this.orbitalAiming) {
        this.orbitalAimReticle.position.set(hit.x, 0.14, hit.z);
      }
    }
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.armoryDragActive && this.screen === 'title' && this.isArmoryPreviewing) {
      const dx = e.clientX - this.armoryDragLastX;
      this.armoryDragLastX = e.clientX;
      this.rotateArmoryPreview(dx * 0.011);
      return;
    }
    this.updateMouseWorldFromEvent(e);
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    audioEngine.unlock();
    if (this.screen === 'title' && this.isArmoryPreviewing && e.button === 0) {
      this.armoryDragActive = true;
      this.armoryDragLastX = e.clientX;
      return;
    }
    this.updateMouseWorldFromEvent(e);
    if (this.screen !== 'playing') return;

    // Right click cancels build / orbital / tower selection
    if (e.button === 2) {
      this.cancelBuildOrSelection();
      return;
    }

    if (e.button !== 0) return;

    // 1. Orbital Strike targeting
    if (this.orbitalAiming) {
      this.launchOrbitalStrikeAt(this.mouseWorld.x, this.mouseWorld.z);
      return;
    }

    // 2. Build Mode placement
    if (this.buildModeTowerId !== null) {
      this.placeTowerAt(this.buildModeTowerId, this.mouseWorld.x, this.mouseWorld.z);
      return;
    }

    // 3. Click on an existing tower to select it (generous 2.15m ground-plane pick radius)
    const clickedTower = this.findTowerNearPoint(this.mouseWorld.x, this.mouseWorld.z, 2.15);
    if (clickedTower) {
      this.setSelectedTower(clickedTower.uid);
      audioEngine.playUiClick();
      this.broadcastSnapshot();
      return;
    }

    // 4. Deselect tower if clicking elsewhere & begin manual firing
    if (this.selectedTowerUid !== null) {
      this.setSelectedTower(null);
      this.broadcastSnapshot();
    }
    this.mouseLeftDown = true;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.button === 0) {
      this.mouseLeftDown = false;
      this.armoryDragActive = false;
    }
  };

  private findTowerNearPoint(x: number, z: number, radius: number): TowerEntity | null {
    let best: TowerEntity | null = null;
    let bestSq = radius * radius;
    for (const tower of this.towers) {
      const dSq = distSq2D(x, z, tower.x, tower.z);
      if (dSq < bestSq) {
        bestSq = dSq;
        best = tower;
      }
    }
    return best;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    audioEngine.unlock();
    this.keysDown.add(e.code);

    if (e.code === 'Escape') {
      if (this.screen === 'paused') {
        e.preventDefault();
        this.setPaused(false);
      } else if (this.screen === 'playing') {
        e.preventDefault();
        if (this.buildModeTowerId !== null || this.orbitalAiming || this.selectedTowerUid !== null) {
          this.cancelBuildOrSelection();
        } else {
          this.setPaused(true);
        }
      }
      return;
    }

    if (this.screen !== 'playing') return;

    if (e.code === 'Tab') {
      e.preventDefault();
      this.toggleAutoAim();
      return;
    }

    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault();
      if (this.bossIntroTimer > 0 && e.code === 'Space') {
        this.skipBossIntro();
        return;
      }
      this.triggerDash();
      return;
    }

    if (e.code === 'KeyQ') {
      this.triggerOrbitalStrikeMode();
      return;
    }

    if (e.code === 'KeyE') {
      this.triggerOverclockPulse();
      return;
    }

    if (e.code === 'KeyG') {
      this.launchWaveEarly();
      return;
    }

    if (e.code === 'KeyF') {
      this.repairAllTowers();
      return;
    }

    if (this.selectedTowerUid !== null) {
      if (e.code === 'KeyU') {
        this.upgradeSelectedTower();
        return;
      }
      if (e.code === 'KeyH') {
        this.repairSelectedTower();
        return;
      }
      if (e.code === 'KeyX') {
        this.sellSelectedTower();
        return;
      }
    }

    if (e.code === 'KeyR') {
      if (this.superweaponCharge >= SUPERWEAPON_CONSTANTS.maxCharge) {
        this.triggerSuperweapon();
      }
      return;
    }

    if (e.code === 'KeyB') {
      this.deployQuickBlueprint();
      return;
    }

    // Echo-7 Weapon Mode Hotkeys (Z = Carbine, C = Shotgun, V = Thermal Mining Beam)
    if (e.code === 'KeyZ') {
      this.setWeaponMode('carbine');
      return;
    }
    if (e.code === 'KeyC') {
      this.setWeaponMode('shotgun');
      return;
    }
    if (e.code === 'KeyV') {
      this.setWeaponMode('beam');
      return;
    }

    // Tower hotkeys 1..8
    const digitMatch = /^Digit([1-8])$/.exec(e.code);
    if (digitMatch) {
      const idx = Number(digitMatch[1]) - 1;
      const towerCfg = TOWER_LIST[idx];
      if (towerCfg) {
        this.selectBuildTower(towerCfg.id);
      }
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  // ==========================================================================
  // Automated Headless Playwright QA Debug Hook (`window.__GAME_DEBUG__`)
  // ==========================================================================

  private installDebugHook(): void {
    window.__GAME_DEBUG__ = {
      getSnapshot: () => this.getSnapshot(),
      getCameraInfo: () => ({
        position: {
          x: Number(this.camera.position.x.toFixed(2)),
          y: Number(this.camera.position.y.toFixed(2)),
          z: Number(this.camera.position.z.toFixed(2)),
        },
        zoomHeight: this.zoomHeight,
        playerPos: {
          x: Number(this.playerX.toFixed(2)),
          z: Number(this.playerZ.toFixed(2)),
        },
      }),
      getEntityCounts: () => ({
        towers: this.towers.length,
        enemies: this.enemies.length,
        projectiles: this.projectiles.length,
        resourceNodes: this.resourceNodes.length,
        pickups: this.pickups.length,
        floatingTexts: this.floatingTexts.length,
      }),
      grantResources: (scrap: number, crystal: number) => {
        this.scrap = Math.max(0, this.scrap + scrap);
        this.crystal = Math.max(0, this.crystal + crystal);
        this.broadcastSnapshot();
      },
      grantXp: (amount: number) => {
        this.addXp(amount);
        this.broadcastSnapshot();
      },
      placeTowerAt: (towerId: TowerId, x: number, z: number) => this.placeTowerAt(towerId, x, z),
      launchWaveNow: () => {
        if (this.screen === 'playing' && this.phase === 'day') {
          this.startNightWave();
        }
      },
      killAllEnemies: () => {
        for (const g of this.activeSpawnGroups) g.remaining = 0;
        this.isDebugKill = true;
        try {
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (!e || e.hp <= 0) continue;
            e.shield = 0;
            const exactKillDmg = Math.ceil(e.hp / Math.max(0.15, 1 - e.armor)) + 1;
            this.damageEnemy(e, exactKillDmg, 'player', false);
          }
        } finally {
          this.isDebugKill = false;
        }
        this.broadcastSnapshot();
      },
      spawnBoss: (enemyId: 'rift_behemoth' | 'overlord_leviathan' | 'void_sovereign') => {
        if (this.screen === 'playing') {
          if (this.phase === 'day') {
            this.phase = 'night';
          }
          this.enemiesTotalInWave += 1;
          this.spawnEnemyAt(enemyId, 0, -24, 1.0);
          const bossCfg = ENEMIES[enemyId];
          this.showBanner(`领主降临 · ${bossCfg.name}`, bossCfg.callsign, '#ef4444', 3.5);
          this.broadcastSnapshot();
        }
      },
      grantChronoShards: (amount: number) => {
        const gain = Math.max(0, Math.floor(amount));
        if (gain <= 0) return;
        metaStore.recordRunResult({
          score: this.runStats.score,
          wave: this.waveNumber,
          difficulty: this.difficulty,
          victory: false,
          kills: this.runStats.enemiesKilled,
          chronoEarned: gain,
        });
        this.broadcastSnapshot();
      },
      projectToScreen: (x: number, y: number, z: number) => {
        const v = new THREE.Vector3(x, y, z).project(this.camera);
        const rect = this.renderer.domElement.getBoundingClientRect();
        return {
          sx: rect.left + (v.x * 0.5 + 0.5) * rect.width,
          sy: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
          visible: v.z >= -1 && v.z <= 1,
        };
      },
      damageBeacon: (amount: number) => {
        this.damageBeaconInternal(amount, true);
        this.checkEndConditions();
        this.broadcastSnapshot();
      },
      movePlayerTo: (x: number, z: number) => {
        this.playerX = clamp(x, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
        this.playerZ = clamp(z, -ARENA_PLAYABLE_LIMIT, ARENA_PLAYABLE_LIMIT);
        this.survivorRig.group.position.set(this.playerX, 0, this.playerZ);
        this.cameraTarget.set(this.playerX, 0, this.playerZ);
        this.broadcastSnapshot();
      },
      captureRelay: (relayId: string) => {
        const target = relayId
          ? this.worldRelays.find((r) => r.config.id === relayId)
          : this.worldRelays.find((r) => !r.captured);
        if (!target) return false;
        this.completeRelayCapture(target);
        return true;
      },
      setWeaponMode: (mode: WeaponModeId) => {
        this.setWeaponMode(mode);
      },
      grantAllGear: () => {
        for (const gear of EQUIPMENT_LIST) {
          metaStore.grantEquipment(gear.id);
        }
        this.broadcastSnapshot();
      },
      setPlayerLevel: (level: number) => {
        this.level = Math.max(1, Math.floor(level));
        this.xp = 0;
        this.xpToNext = getXpForNextLevel(this.level);
        this.syncPlayerLevelAndEvolution(true);
        this.broadcastSnapshot();
      },
      triggerGearDrop: (waveNumber: number) => {
        this.rollAndGrantWaveGearDrop(waveNumber);
        this.broadcastSnapshot();
      },
      triggerVictoryTest: () => {
        this.waveNumber = Math.max(this.waveNumber, 10);
        this.runStats.wavesCleared = Math.max(this.runStats.wavesCleared, 10);
        this.triggerVictory();
      },
      chargeSuperweapon: () => {
        this.superweaponCharge = SUPERWEAPON_CONSTANTS.maxCharge;
        this.broadcastSnapshot();
      },
      spawnElite: (affix?: EliteAffixId) => {
        if (this.screen !== 'playing') return;
        if (this.phase === 'day') {
          this.phase = 'night';
        }
        const chosenAffix =
          affix ?? ELITE_AFFIX_LIST[Math.floor(Math.random() * ELITE_AFFIX_LIST.length)].id;
        this.enemiesTotalInWave += 1;
        const rx = (Math.random() - 0.5) * 6;
        const rz = -19 - Math.random() * 4;
        const elite = this.spawnEnemyAt('carapace_brute', rx, rz, 1.0, chosenAffix);
        const affixCfg = ELITE_AFFIXES[chosenAffix];
        this.vfx.spawnShockwave(new THREE.Vector3(elite.x, 0.25, elite.z), 5.0, affixCfg.accentColor, 0.55);
        this.spawnFloatingText(elite.x, 2.8, elite.z, affixCfg.label, affixCfg.accentColor, 1.25);
        this.broadcastSnapshot();
      },
      awakenVault: (vaultId?: string) => {
        if (this.screen !== 'playing') return false;
        const target = vaultId
          ? this.worldVaults.find((v) => v.config.id === vaultId && v.state === 'sealed')
          : this.worldVaults.find((v) => v.state === 'sealed');
        if (!target) return false;
        return this.awakenVaultEntity(target);
      },
      testWave10ChainKill: () => {
        // Regression test for V9.0: Wave 10 Boss + 14 chilled clustered enemies + Cryo Shatter 4pc chain-kill!
        this.waveNumber = TOTAL_CAMPAIGN_WAVES;
        this.isEndless = false;
        this.currentWaveConfig = getWaveConfig(TOTAL_CAMPAIGN_WAVES);
        this.phase = 'night';
        this.activeSpawnGroups = [];
        this.bossIntroTimer = 0;
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          if (!e.isGuardian && !e.vaultId) {
            this.entitiesRoot.remove(e.rig.group);
            disposeObject3D(e.rig.group);
            this.enemies.splice(i, 1);
          }
        }
        // Grant Cryo Shatter 4pc Evolution flag (triggering nested shatter explosions)
        this.upgradeSystem.addUpgrade('cryo_tipped_rounds');
        this.upgradeSystem.addUpgrade('cryo_vent_dash');
        this.upgradeSystem.addUpgrade('rail_piercer');
        this.upgradeSystem.addUpgrade('permafrost_emitters');

        // Spawn Wave 10 Boss + 14 tightly clustered chilled enemies around (0, -18)
        const boss = this.spawnEnemyAt('overlord_leviathan', 0, -18, 1.0);
        this.bossIntroTimer = 0;
        boss.hp = 50;
        boss.shield = 0;
        boss.chillTimer = 4.0;
        boss.freezeTimer = 2.0;

        for (let k = 0; k < 14; k++) {
          const ang = (k / 14) * Math.PI * 2;
          const rad = 1.2 + (k % 3) * 0.9;
          const m = this.spawnEnemyAt('skitterling', Math.cos(ang) * rad, -18 + Math.sin(ang) * rad, 1.0);
          m.hp = 35;
          m.shield = 0;
          m.chillTimer = 4.0;
          m.freezeTimer = 2.0;
        }

        // Kill the Boss with real (non-debug) damage so Cryo Shatter 4pc chains across all 14 enemies!
        this.isDebugKill = false;
        this.damageEnemy(boss, 200, 'player', true, undefined, '#22d3ee');
        for (const rem of this.enemies.slice()) {
          if (!rem.isGuardian && !rem.vaultId && rem.hp > 0) {
            this.damageEnemy(rem, 9999, 'player', false);
          }
        }
        this.updateWaveDirector(0.016);
        this.broadcastSnapshot();
        return {
          enemiesAfter: this.enemies.filter((e) => !e.isGuardian && !e.vaultId).length,
          screen: this.screen,
        };
      },
      triggerFeverTest: () => {
        this.comboCount = 20;
        this.comboTimer = COMBO_DURATION;
        this.feverCooldownLock = 0;
        this.igniteFeverOverdrive();
        this.broadcastSnapshot();
      },
      spawnGoldenLootTest: () => {
        if (this.screen === 'playing') {
          this.spawnGoldenLootBug({ x: this.playerX + 8, z: this.playerZ - 6 });
          this.broadcastSnapshot();
        }
      },
      triggerJackpotDraftTest: () => {
        if (this.screen === 'playing' || this.screen === 'draft') {
          this.activeDraft = null;
          this.openDraft('level_up', true);
        }
      },
      getRenderStats: () => ({
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        isSoftwareGpu: this.postFX.getIsSoftwareGpu(),
      }),
    };
  }
}
