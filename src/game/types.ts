// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Runtime Gameplay, HUD Snapshot & Persistence Contracts
// ============================================================================

import type {
  AchievementConfig,
  AchievementId,
  BiomeId,
  DifficultyId,
  EnemyId,
  FieldLogEntry,
  GearConfig,
  GearId,
  GearSetId,
  GearSlot,
  MechId,
  MetaUpgradeId,
  MutatorId,
  NarrativeTransmission,
  SpawnDirection,
  SynergyId,
  TowerId,
  TowerTargetPriority,
  UpgradeConfig,
  UpgradeId,
  WeaponModeId,
} from '../data';
import type { WeatherState } from '../art/dysonTypes';

export type GameScreen = 'title' | 'playing' | 'paused' | 'draft' | 'victory' | 'defeat';

export type WavePhase = 'day' | 'night';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export interface AudioSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
}

export interface HighScoreEntry {
  score: number;
  wave: number;
  difficulty: DifficultyId;
  victory: boolean;
  kills: number;
  dateIso: string;
}

export interface DailyTrialRecord {
  score: number;
  wave: number;
  victory: boolean;
  mechId: MechId;
}

export interface LoadoutPreset {
  name: string;
  mechId: MechId;
  equippedGear: Partial<Record<GearSlot, GearId>>;
}

export type BountyType =
  | 'combo_20'
  | 's_grades_2'
  | 'golden_loot_1'
  | 'build_towers_8'
  | 'kill_enemies_60'
  | 'fever_2';

export interface FieldBounty {
  id: string;
  kind: BountyType;
  title: string;
  target: number;
  progress: number;
  rewardChrono: number;
}

export interface BountyCompletionToast {
  title: string;
  rewardChrono: number;
}

export interface SaveProfile {
  version: 1;
  chronoShards: number;
  totalChronoEarned: number;
  runsPlayed: number;
  victories: number;
  bestWave: number;
  winStreak: number;
  bestWinStreak: number;
  activeBounties: FieldBounty[];
  bountiesCompleted: number;
  metaLevels: Partial<Record<MetaUpgradeId, number>>;
  unlockedLogIds: string[];
  unlockedAchievementIds: AchievementId[];
  highScores: HighScoreEntry[];
  graphicsQuality: GraphicsQuality;
  audio: AudioSettings;
  tutorialDismissed: boolean;
  selectedMechId: MechId;
  ownedEquipmentIds: GearId[];
  equippedGear: Partial<Record<GearSlot, GearId>>;
  equipmentRanks: Partial<Record<GearId, number>>;
  loadoutPresets: Array<LoadoutPreset | null>;
  selectedMutators: MutatorId[];
  completedDailyDates: string[];
  dailyRecords?: Record<string, DailyTrialRecord>;
}

// ----------------------------------------------------------------------------
// Computed Player, Tower & Economy Stats (Base + Meta + Roguelike + Synergies)
// ----------------------------------------------------------------------------

export interface ComputedStats {
  // Player combat
  playerDamage: number;
  playerFireRate: number;
  playerCritChance: number;
  playerCritMult: number;
  playerMoveSpeed: number;
  playerMaxHp: number;
  playerMaxShield: number;
  playerPierce: number;
  playerMultishot: number;
  playerPickupRadius: number;
  dashCooldown: number;
  orbitalDamage: number;
  orbitalCooldown: number;
  orbitalRadius: number;
  overclockCooldown: number;
  overclockPower: number;

  // Global tower modifiers
  towerDamageMult: number;
  towerFireRateMult: number;
  towerRangeMult: number;
  towerMaxHpMult: number;
  towerCostDiscount: number; // 0..0.45
  towerSplashBonus: number; // flat meters
  towerChainBonus: number; // flat extra jumps
  towerSlowBonus: number; // additive slow ratio
  wallThornsBonus: number; // flat extra thorns

  // Per-tower overrides
  perTowerDamageMult: Partial<Record<TowerId, number>>;
  perTowerFireRateMult: Partial<Record<TowerId, number>>;
  perTowerRangeMult: Partial<Record<TowerId, number>>;

  // Beacon
  beaconMaxHp: number;
  beaconRegenPerSec: number;

  // Economy
  scrapGainMult: number;
  crystalGainMult: number;
  xpGainMult: number;
  solarIncomeMult: number;

  // Status & Elemental
  chillBonusDamage: number;
  burnDpsBonus: number;
  chainLightningChance: number;
  chainLightningDamage: number;
  lifestealOnKill: number;
  armorShred: number;

  // Special flags & meta flags
  flags: Record<string, number>;
}

export interface ActiveSynergyStatus {
  id: SynergyId;
  count: number;
  activeTier: 0 | 2 | 4;
}

export interface ActiveGearSetStatus {
  id: GearSetId;
  count: number;
  activeTier: 0 | 2 | 4;
}

export interface DraftState {
  source: 'level_up' | 'relic' | 'starting_bonus' | 'golden_loot';
  title: string;
  subtitle: string;
  choices: UpgradeConfig[];
  rerollsRemaining: number;
  isJackpot?: boolean;
  picksRemaining?: number;
  picksTotal?: number;
  pickedIndices?: number[];
  pityGuaranteed?: boolean;
}

// ----------------------------------------------------------------------------
// Live HUD Snapshot (Read-Only View for UI Layer)
// ----------------------------------------------------------------------------

export type DamageSourceKey = 'player' | 'superweapon' | TowerId;

export interface DamageContributionEntry {
  source: DamageSourceKey;
  label: string;
  color: string;
  damage: number;
  kills: number;
  pct: number;
}

export interface WaveLaneEnemySummary {
  enemyId: EnemyId;
  label: string;
  count: number;
  isBoss: boolean;
}

export interface WaveLaneIntel {
  direction: SpawnDirection;
  directionLabel: string;
  hasBoss: boolean;
  totalCount: number;
  enemies: WaveLaneEnemySummary[];
  worldX: number;
  worldZ: number;
  screenX: number; // 0..1 normalized viewport
  screenY: number; // 0..1 normalized viewport
  angleDeg: number;
  offscreen: boolean;
}

export interface PoiLocatorSnapshot {
  id: string;
  kind: 'vault' | 'relay' | 'beacon_return';
  name: string;
  directionLabel: string;
  distanceMeters: number;
  screenX: number;
  screenY: number;
  angleDeg: number;
  offscreen: boolean;
  accentColor: string;
  urgent?: boolean;
}

export interface BuildPreviewHintSnapshot {
  towerId: TowerId;
  valid: boolean;
  isPowered: boolean;
  powerLabel: string;
  synergyTags: string[];
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface TowerSynergyTag {
  kind: 'power' | 'solar' | 'brittle' | 'thermal';
  label: string;
  color: string;
}

export interface SelectedTowerSnapshot {
  uid: number;
  towerId: TowerId;
  level: 1 | 2 | 3;
  hp: number;
  maxHp: number;
  kills: number;
  totalDamage: number;
  canUpgrade: boolean;
  upgradeScrapCost: number;
  upgradeCrystalCost: number;
  repairScrapCost: number;
  sellScrapRefund: number;
  sellCrystalRefund: number;
  overclocked: boolean;
  targetPriority: TowerTargetPriority;
  powerMw: number;
  isPowered: boolean;
  synergyTags?: TowerSynergyTag[];
  synergyTriggers?: number;
  sameTypeUpgradeCount?: number;
  sameTypeUpgradeScrapCost?: number;
  sameTypeUpgradeCrystalCost?: number;
  sameTypeAffordableCount?: number;
}

export interface BossHudSnapshot {
  enemyId: EnemyId;
  name: string;
  callsign: string;
  hp: number;
  maxHp: number;
  activeSkillName: string | null;
}

export interface BossIntroSnapshot {
  enemyId: EnemyId;
  name: string;
  callsign: string;
  directionLabel: string;
  distanceMeters: number;
  tip: string;
  accentColor: string;
  progress: number; // 0..1
}

export interface FeverStateSnapshot {
  active: boolean;
  meterRatio: number;
  remainingSec: number;
  durationSec: number;
  surgeCount: number;
}

export type WaveClearGrade = 'S' | 'A' | 'B';

export interface WaveGradeBannerSnapshot {
  waveNumber: number;
  grade: WaveClearGrade;
  title: string;
  bonusScrap: number;
  bonusChrono: number;
  beaconDamageTaken: number;
  vacuumedPickups: number;
  topContributors?: DamageContributionEntry[];
}

export interface OnboardingProgressSnapshot {
  moved: boolean;
  builtTower: boolean;
  usedSkill: boolean;
  startedWave: boolean;
  completedCount: number;
  rewardGranted: boolean;
}

export interface BossLocatorSnapshot {
  name: string;
  directionLabel: string;
  distanceMeters: number;
  screenX: number; // 0..1 normalized viewport
  screenY: number; // 0..1 normalized viewport
  angleDeg: number; // arrow rotation in degrees (0 = right, 90 = down)
  offscreen: boolean;
  accentColor: string;
}

export interface GoldenLootSnapshot {
  name: string;
  hp: number;
  maxHp: number;
  remainingSec: number;
  durationSec: number;
  directionLabel: string;
  distanceMeters: number;
  screenX: number;
  screenY: number;
  angleDeg: number;
  offscreen: boolean;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind:
    | 'player'
    | 'beacon'
    | 'tower'
    | 'enemy'
    | 'boss'
    | 'golden_loot'
    | 'scrap'
    | 'crystal'
    | 'relic'
    | 'field_log'
    | 'relay'
    | 'drone';
  color?: string;
}

export interface FloatingTextEvent {
  id: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  screenX: number;
  screenY: number;
  visible: boolean;
  text: string;
  color: string;
  scale: number;
  age: number;
  duration: number;
}

export interface TopTowerRecord {
  uid: number;
  towerId: TowerId;
  level: 1 | 2 | 3;
  kills: number;
  totalDamage: number;
}

export interface TelemetrySnapshot {
  playerDps: number;
  towerDps: number;
  totalDps: number;
  topTowers: TopTowerRecord[];
  playerAttack: number;
  playerFireRate: number;
  playerCritChance: number;
  playerMoveSpeed: number;
  elitesKilled: number;
}

export interface RunStats {
  score: number;
  wavesCleared: number;
  enemiesKilled: number;
  bossesKilled: number;
  towersBuilt: number;
  scrapHarvested: number;
  crystalHarvested: number;
  relicsOpened: number;
  logsDiscovered: number;
  damageDealtPlayer: number;
  damageDealtTowers: number;
  elapsedSeconds: number;
  chronoShardsEarned: number;
  damageBySource?: Partial<Record<DamageSourceKey, { damage: number; kills: number }>>;
  synergyTriggers?: number;
  earlyLaunchCount?: number;
  vaultsOpened?: number;
  perfectWaves?: number;
  isNewBestScore?: boolean;
  isNewBestWave?: boolean;
}

export interface GameStateSnapshot {
  screen: GameScreen;
  difficulty: DifficultyId;
  phase: WavePhase;
  waveNumber: number;
  waveTitle: string;
  waveSubtitle: string;
  isBossWave: boolean;
  isEndless: boolean;
  prepTimeRemaining: number;
  prepTimeTotal: number;
  earlyLaunchScrapBonus: number;
  earlyLaunchCrystalBonus?: number;
  enemiesRemaining: number;
  enemiesTotalInWave: number;
  spawnDirections: readonly SpawnDirection[];
  currentBiome: BiomeId;
  inOutpostSafeZone: boolean;

  // Resources
  scrap: number;
  crystal: number;
  level: number;
  xp: number;
  xpToNext: number;

  // Beacon
  beaconHp: number;
  beaconMaxHp: number;
  beaconRepairCost: number;

  // Survivor
  playerHp: number;
  playerMaxHp: number;
  playerShield: number;
  playerMaxShield: number;
  dashCooldownRemaining: number;
  dashCooldownMax: number;
  orbitalCooldownRemaining: number;
  orbitalCooldownMax: number;
  orbitalAiming: boolean;
  overclockCooldownRemaining: number;
  overclockCooldownMax: number;
  autoAimEnabled: boolean;
  phoenixAvailable: boolean;
  weaponMode: WeaponModeId;
  selectedMechId: MechId;
  evolutionTier: 0 | 1 | 2 | 3;
  activeGearDropToast: GearConfig | null;
  isArmoryPreviewing: boolean;
  armoryPreviewEvoTier: 0 | 1 | 2 | 3;
  activeGearSets: ActiveGearSetStatus[];

  // Dyson Power Grid, Megastructure, Relays & Weather (V4)
  powerProducedMw: number;
  powerConsumedMw: number;
  powerEfficiency: number;
  powerOverdrive: boolean;
  arkMegastructurePct: number;
  capturedRelayIds: string[];
  capturingRelay: { id: string; name: string; progress: number } | null;
  activeDronesCount: number;
  weatherState: WeatherState;

  // V7: Orbital Superweapon, Defense Bastions & Live Telemetry
  superweaponCharge: number; // 0..100
  superweaponReady: boolean;
  superweaponActive: boolean;
  superweaponLocking?: boolean;
  superweaponLockProgress?: number; // 0..1
  capturedBastionCount: number;
  telemetry: TelemetrySnapshot;

  // V15: Tactical Wave Lanes, POI Compasses & Build Synergy Preview
  waveLaneIntel?: WaveLaneIntel[];
  poiLocators?: PoiLocatorSnapshot[];
  buildPreviewHint?: BuildPreviewHintSnapshot | null;
  /** V15.3: Directional crimson hurt arc when Echo-7 takes damage */
  hurtArc?: { angleDeg: number; intensity: number } | null;

  // V8: Tactical Mutators, Daily Protocol & Ancient Vault Challenges
  activeMutators: MutatorId[];
  isDailyTrial: boolean;
  mutatorChronoMult: number;
  openedVaultIds: string[];
  activeVaultEvent: { id: string; name: string; wardensRemaining: number } | null;
  /** V8.2: Plain-Chinese preview of enemies incoming in the current wave */
  waveEnemyPreview: string;

  // Building & Selection
  buildModeTowerId: TowerId | null;
  selectedTower: SelectedTowerSnapshot | null;
  towerCount: number;
  damagedTowerCount: number;
  repairAllTowersCost: number;

  // Combat Combo, Fever Overdrive & Wave Grade (V3 / V12.0)
  comboCount: number;
  comboTimerRatio: number;
  comboTierLabel: string | null;
  fever: FeverStateSnapshot;
  activeWaveGrade: WaveGradeBannerSnapshot | null;
  guardiansRemaining: number;

  // Roguelike
  draft: DraftState | null;
  ownedUpgrades: Array<{ id: UpgradeId; stacks: number }>;
  synergies: ActiveSynergyStatus[];

  // Boss, Golden Loot & Narrative
  activeBoss: BossHudSnapshot | null;
  bossIntro: BossIntroSnapshot | null;
  bossLocator: BossLocatorSnapshot | null;
  activeGoldenLoot: GoldenLootSnapshot | null;
  activeBountyToast: BountyCompletionToast | null;
  onboarding: OnboardingProgressSnapshot;
  activeTransmission: NarrativeTransmission | null;
  discoveredLogToast: FieldLogEntry | null;
  activeAchievementToast: AchievementConfig | null;
  bannerText: string | null;
  bannerSubtext: string | null;
  bannerAccent: string;

  // Stats, Minimap & Profile
  stats: RunStats;
  blips: MinimapBlip[];
  floatingTexts: FloatingTextEvent[];
  fps: number;
  profile: SaveProfile;
}
