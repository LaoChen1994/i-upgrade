// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Core Data Schema & Type Definitions (Zero Runtime Dependencies)
// ============================================================================

export type TowerId =
  | 'pulse_turret'
  | 'plasma_mortar'
  | 'cryo_pylon'
  | 'arc_tesla'
  | 'alloy_wall'
  | 'solar_collector'
  | 'railgun_spire'
  | 'drone_hub';

export type EnemyId =
  | 'skitterling'
  | 'carapace_brute'
  | 'spore_spitter'
  | 'phase_stalker'
  | 'void_carrier'
  | 'mini_drone'
  | 'rift_behemoth'
  | 'overlord_leviathan'
  | 'void_sovereign';

export type TargetPriority = 'beacon' | 'tower' | 'player' | 'nearest';

export type SpawnDirection =
  | 'north'
  | 'south'
  | 'east'
  | 'west'
  | 'northeast'
  | 'northwest'
  | 'southeast'
  | 'southwest';

export type UpgradeRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type SynergyTag = 'weapon' | 'tower' | 'economy' | 'survival';

export type SynergyId =
  | 'stormfront'
  | 'cryo_shatter'
  | 'scorched_earth'
  | 'ark_aegis';

export type DifficultyId = 'normal' | 'veteran' | 'endless_rush';

export type BiomeId =
  | 'ashen_flats'
  | 'crystal_crater'
  | 'sunken_relay'
  | 'obsidian_rift';

export type UpgradeId =
  // Weapon (8)
  | 'high_velocity_slugs'
  | 'twin_chamber'
  | 'cryo_tipped_rounds'
  | 'incendiary_cores'
  | 'arc_capacitor'
  | 'rail_piercer'
  | 'executioner_optics'
  | 'orbital_singularity'
  // Tower (8)
  | 'rapid_servos'
  | 'extended_barrels'
  | 'thermobaric_shells'
  | 'tesla_superconductor'
  | 'permafrost_emitters'
  | 'reactive_thorns'
  | 'autonomous_nanites'
  | 'prism_overdrive'
  // Economy (8)
  | 'magnetic_harvester'
  | 'scrap_reclamation'
  | 'crystal_resonance'
  | 'modular_fabrication'
  | 'solar_overcharge'
  | 'bounty_protocol'
  | 'combat_telemetry'
  | 'quantum_printer'
  // Survival (8)
  | 'kevlar_exosuit'
  | 'phase_thrusters'
  | 'kinetic_barrier'
  | 'siphon_matrix'
  | 'beacon_reinforcement'
  | 'cryo_vent_dash'
  | 'emergency_overclock'
  | 'phoenix_protocol';

export type MetaUpgradeId =
  | 'meta_hull_plating'
  | 'meta_starting_cache'
  | 'meta_carbine_tuning'
  | 'meta_tower_schematics'
  | 'meta_exo_thrusters'
  | 'meta_orbital_uplink'
  | 'meta_salvage_protocol'
  | 'meta_chrono_reroll';

// ----------------------------------------------------------------------------
// Tower Definitions
// ----------------------------------------------------------------------------

export interface TowerLevelStats {
  level: 1 | 2 | 3;
  /** Scrap required to build (Lv1) or upgrade to this level (Lv2/Lv3) */
  scrapCost: number;
  /** Crystal required to build (Lv1) or upgrade to this level (Lv2/Lv3) */
  crystalCost: number;
  maxHp: number;
  damage: number;
  /** Attacks per second (0 for passive/wall towers) */
  fireRate: number;
  /** Effective single-target DPS (informational / UI display) */
  dps: number;
  /** Attack or aura radius in meters */
  range: number;
  /** Minimum attack range (e.g. mortar deadzone), 0 if none */
  minRange?: number;
  /** Projectile speed in m/s (0 for instant beam/arc/aura) */
  projectileSpeed?: number;
  /** AoE splash radius in meters */
  splashRadius?: number;
  /** Number of chain lightning hops */
  chainCount?: number;
  /** Damage retention per chain hop (e.g. 0.85 = -15% falloff) */
  chainFalloff?: number;
  /** Slow strength (0.35 = 35% movement speed reduction) */
  slowFactor?: number;
  /** Slow duration in seconds */
  slowDuration?: number;
  /** Chance to freeze target solid (0..1) */
  freezeChance?: number;
  /** Burn DPS applied on hit */
  burnDps?: number;
  /** Burn duration in seconds */
  burnDuration?: number;
  /** Armor damage reduction (0..1) */
  armor?: number;
  /** Melee reflection damage */
  thornsDamage?: number;
  /** Flat energy shield regenerating between waves */
  shieldHp?: number;
  /** Scrap generated at end of each wave */
  waveScrapIncome?: number;
  /** Crystal generated at end of each wave */
  waveCrystalIncome?: number;
  /** Passive Scrap generated every 5s during night combat */
  combatScrapPer5s?: number;
  /** Passive Crystal generated every 5s during night combat */
  combatCrystalPer5s?: number;
  /** Attack speed aura bonus granted to nearby towers (e.g. 0.15 = +15%) */
  auraFireRateBonus?: number;
  /** HP/s nanite repair aura granted to nearby towers */
  auraRepairPerSec?: number;
  /** Grid power balance in MW (positive = generated, negative = consumed, 0 = passive) */
  powerMw: number;
  /** Number of enemies a piercing rail beam can pass through */
  pierceCount?: number;
  /** Fraction of target armor ignored (0..1) */
  armorIgnore?: number;
  /** Active autonomous drones deployed by a drone hub */
  droneCount?: number;
  /** Per-shot damage dealt by each deployed drone */
  droneDamage?: number;
  /** HP/s autonomous repair rate performed by hub drones on nearby structures */
  droneRepairPerSec?: number;
  /** Concise Chinese upgrade highlight note */
  tierNote: string;
}

export interface TowerConfig {
  id: TowerId;
  name: string;
  callsign: string;
  hotkey: '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';
  role: 'dps' | 'aoe' | 'control' | 'chain' | 'defense' | 'economy' | 'sniper' | 'drone';
  description: string;
  accentColor: string;
  secondaryColor: string;
  footprintRadius: number;
  levels: readonly [TowerLevelStats, TowerLevelStats, TowerLevelStats];
}

export type WeaponModeId = 'carbine' | 'shotgun' | 'beam';

export interface WeaponModeConfig {
  id: WeaponModeId;
  name: string;
  callsign: string;
  hotkey: string;
  description: string;
  accentColor: string;
  damageMult: number;
  fireRateMult: number;
  range: number;
  pelletCount: number;
  spreadRad: number;
  armorIgnore: number;
  miningMult: number;
  isContinuousBeam: boolean;
  knockback: number;
}

export type TowerTargetPriority = 'nearest' | 'strongest' | 'weakest' | 'air_first';

export interface WorldRelayConfig {
  id: string;
  name: string;
  callsign: string;
  biomeId: BiomeId;
  worldPos: readonly [number, number];
  captureSeconds: number;
  powerBonusMw: number;
  waveScrapBonus: number;
  waveCrystalBonus: number;
  accentColor: string;
  description: string;
  /** V7: Capturable Ancient Defense Bastion with autonomous long-range cannon */
  isDefenseBastion?: boolean;
  turretRange?: number;
  turretDamage?: number;
  turretFireRate?: number;
}

export type EliteAffixId = 'overcharged' | 'frost_carapace' | 'swift_hunter';

export interface EliteAffixConfig {
  id: EliteAffixId;
  label: string;
  accentColor: string;
  hpMult: number;
  speedMult: number;
  damageMult: number;
  armorBonus: number;
  bonusCrystal: number;
  bonusXp: number;
  bonusChrono: number;
}

// ----------------------------------------------------------------------------
// Enemy & Boss Definitions
// ----------------------------------------------------------------------------

export interface BossSpecialAttack {
  id: string;
  name: string;
  description: string;
  cooldown: number;
  windup: number;
  damage: number;
  radius: number;
  /** Optional HP ratio threshold (0..1) below which the skill unlocks */
  hpThreshold?: number;
  /** Optional summoned enemy id & count */
  summonEnemyId?: EnemyId;
  summonCount?: number;
}

export interface EnemyConfig {
  id: EnemyId;
  name: string;
  callsign: string;
  archetype: 'swarm' | 'tank' | 'ranged' | 'assassin' | 'carrier' | 'boss';
  isBoss: boolean;
  isFlying: boolean;
  maxHp: number;
  /** Damage reduction ratio (0..0.75) */
  armor: number;
  /** Movement speed in m/s */
  speed: number;
  damage: number;
  /** Multiplier applied when damaging Walls/Towers */
  structureDamageMult: number;
  /** Seconds between standard attacks */
  attackCooldown: number;
  /** Attack engagement distance in meters */
  attackRange: number;
  /** Projectile speed for ranged attackers (0 for melee) */
  projectileSpeed: number;
  /** Splash radius for ranged AoE attacks */
  splashRadius: number;
  targetPriority: TargetPriority;
  collisionRadius: number;
  visualScale: number;
  accentColor: string;
  coreColor: string;
  scrapDrop: number;
  crystalDrop: number;
  xpDrop: number;
  /** Bonus persistent Chrono Shards awarded on kill (mainly bosses) */
  chronoShardDrop: number;
  /** Optional periodic blink distance (Phase Stalker) */
  blinkDistance?: number;
  blinkCooldown?: number;
  /** Optional periodic drone summon (Void Carrier) */
  spawnEnemyId?: EnemyId;
  spawnInterval?: number;
  maxActiveSpawns?: number;
  deathSpawnCount?: number;
  /** Boss special move kit */
  specialAttacks?: readonly BossSpecialAttack[];
  loreNote: string;
}

// ----------------------------------------------------------------------------
// Wave Definitions
// ----------------------------------------------------------------------------

export interface WaveSpawnGroup {
  enemyId: EnemyId;
  count: number;
  /** Seconds after nightfall before this group begins spawning */
  delay: number;
  /** Seconds between individual enemy spawns in this group */
  interval: number;
  direction: SpawnDirection;
  /** Optional per-group elite HP/Damage multiplier */
  eliteScale?: number;
}

export interface WaveConfig {
  waveNumber: number;
  title: string;
  subtitle: string;
  /** Day/Prep phase countdown in seconds before night automatically starts */
  prepDuration: number;
  isBossWave: boolean;
  isEndless: boolean;
  directions: readonly SpawnDirection[];
  /** Global multipliers applied to all spawned enemies in this wave */
  hpMultiplier: number;
  damageMultiplier: number;
  speedMultiplier: number;
  groups: readonly WaveSpawnGroup[];
  rewardScrap: number;
  rewardCrystal: number;
  rewardChronoShards: number;
  /** Atmospheric warning banner displayed on wave start */
  alertText: string;
}

// ----------------------------------------------------------------------------
// Roguelike Upgrades & Synergies
// ----------------------------------------------------------------------------

export type UpgradeStatTarget =
  | 'player_damage'
  | 'player_fire_rate'
  | 'player_crit_chance'
  | 'player_crit_mult'
  | 'player_move_speed'
  | 'player_max_hp'
  | 'player_shield'
  | 'player_pierce'
  | 'player_multishot'
  | 'player_pickup_radius'
  | 'dash_cooldown'
  | 'orbital_damage'
  | 'orbital_cooldown'
  | 'orbital_radius'
  | 'overclock_cooldown'
  | 'overclock_power'
  | 'tower_damage'
  | 'tower_fire_rate'
  | 'tower_range'
  | 'tower_max_hp'
  | 'tower_cost_discount'
  | 'tower_splash_radius'
  | 'tower_chain_count'
  | 'tower_slow_power'
  | 'wall_thorns'
  | 'beacon_max_hp'
  | 'beacon_regen'
  | 'scrap_gain'
  | 'crystal_gain'
  | 'xp_gain'
  | 'solar_income'
  | 'chill_bonus_damage'
  | 'burn_dps'
  | 'chain_lightning_chance'
  | 'chain_lightning_damage'
  | 'lifesteal_on_kill'
  | 'armor_shred'
  | 'special_flag';

export type EffectMode = 'add' | 'multiply' | 'flat' | 'flag';

export interface UpgradeEffect {
  stat: UpgradeStatTarget;
  mode: EffectMode;
  value: number;
  /** Optional filter restricting this bonus to a single tower type */
  towerFilter?: TowerId;
  /** Optional flag key for special triggered behaviors (mode === 'flag') */
  flagId?: string;
}

export interface UpgradeConfig {
  id: UpgradeId;
  name: string;
  callsign: string;
  rarity: UpgradeRarity;
  tag: SynergyTag;
  synergySet: SynergyId;
  maxStacks: number;
  description: string;
  flavorText: string;
  accentColor: string;
  effects: readonly UpgradeEffect[];
}

export interface SynergyTier {
  requiredCount: 2 | 4;
  tierName: string;
  description: string;
  effects: readonly UpgradeEffect[];
}

export interface SynergyBonus {
  id: SynergyId;
  name: string;
  callsign: string;
  accentColor: string;
  iconGlyph: string;
  summary: string;
  tiers: readonly [SynergyTier, SynergyTier];
}

// ----------------------------------------------------------------------------
// Meta-Progression, Difficulty & Biomes
// ----------------------------------------------------------------------------

export interface MetaUpgradeConfig {
  id: MetaUpgradeId;
  name: string;
  callsign: string;
  category: 'defense' | 'offense' | 'mobility' | 'logistics';
  description: string;
  maxLevel: number;
  /** Chrono Shard cost per rank (length === maxLevel) */
  costs: readonly number[];
  /** Effect applied per rank purchased */
  effectPerLevel: readonly UpgradeEffect[];
  /** Formatted per-rank summary for Hangar UI */
  perLevelLabel: string;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  callsign: string;
  description: string;
  accentColor: string;
  enemyHpMult: number;
  enemyDamageMult: number;
  enemySpeedMult: number;
  resourceDropMult: number;
  xpMult: number;
  chronoShardMult: number;
  prepTimeOffsetSec: number;
  startingScrapBonus: number;
  startingCrystalBonus: number;
  freeStartingDraft: boolean;
}

export interface BiomeConfig {
  id: BiomeId;
  name: string;
  callsign: string;
  quadrant: 'northwest' | 'northeast' | 'southwest' | 'southeast';
  /** Angle center in degrees (0 = East, 90 = North, etc.) for procedural generation */
  sectorAngleDeg: number;
  innerRadius: number;
  outerRadius: number;
  hazardLevel: 1 | 2 | 3 | 4;
  groundColor: string;
  accentColor: string;
  fogTint: string;
  scrapNodeDensity: number;
  crystalNodeDensity: number;
  relicChance: number;
  description: string;
}

// ----------------------------------------------------------------------------
// Narrative & Field Logs
// ----------------------------------------------------------------------------

export type TransmissionTrigger =
  | 'intro'
  | 'wave_start'
  | 'wave_clear'
  | 'endless_milestone'
  | 'low_beacon_hp'
  | 'relic_discovered'
  | 'victory'
  | 'defeat';

export interface NarrativeTransmission {
  id: string;
  speaker: 'A.R.I.A.' | 'ECHO-7' | 'ORBITAL-CMD';
  speakerTitle: string;
  trigger: TransmissionTrigger;
  waveNumber?: number;
  text: string;
  durationSec: number;
  priority: 'normal' | 'urgent';
}

export interface FieldLogEntry {
  id: string;
  code: string;
  title: string;
  author: string;
  timestamp: string;
  biomeId: BiomeId;
  /** World coordinate (x, z) hint for placing the discoverable data beacon */
  worldPos: readonly [number, number];
  rewardScrap: number;
  rewardCrystal: number;
  rewardChronoShards: number;
  content: string;
}
