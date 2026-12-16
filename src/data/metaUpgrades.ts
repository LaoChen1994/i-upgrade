// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Permanent Meta-Progression Hangar, Difficulty Presets & 4 Wasteland Biomes
// ============================================================================

import type {
  BiomeConfig,
  BiomeId,
  DifficultyConfig,
  DifficultyId,
  MetaUpgradeConfig,
  MetaUpgradeId,
} from './types';

// ----------------------------------------------------------------------------
// Core Baseline Gameplay Constants (Authoritative Tuning Reference)
// ----------------------------------------------------------------------------

export const GAME_CONSTANTS = {
  arenaHalfSize: 90, // 180m × 180m playable wasteland
  beaconPlateauRadius: 22,
  buildGridBounds: 28, // [-28, 28] buildable grid around Beacon
  buildTileSize: 2,
  startingScrap: 160,
  startingCrystal: 25,
  beaconBaseMaxHp: 1000,
  beaconWaveClearRegenRatio: 0.08,
  beaconManualRepairScrapCost: 20,
  beaconManualRepairHp: 120,
  player: {
    baseMaxHp: 120,
    baseShield: 40,
    shieldRegenPerSec: 8,
    shieldRegenDelaySec: 4.0,
    baseMoveSpeed: 9.0,
    dashSpeed: 22.0,
    dashDurationSec: 0.22,
    dashInvulnSec: 0.25,
    dashBaseCooldownSec: 3.2,
    weaponDamage: 22,
    weaponFireRate: 4.5,
    weaponRange: 24,
    weaponProjectileSpeed: 42,
    weaponCritChance: 0.1,
    weaponCritMult: 1.75,
    basePickupRadius: 5.5,
    orbitalBaseDamage: 260,
    orbitalBaseRadius: 7.5,
    orbitalWindupSec: 0.9,
    orbitalBurnDps: 25,
    orbitalBurnDurationSec: 3.0,
    orbitalBaseCooldownSec: 28.0,
    overclockRadius: 12.0,
    overclockHealRatio: 0.15,
    overclockBeaconHealCap: 120,
    overclockFireRateBonus: 0.35,
    overclockDurationSec: 6.0,
    overclockBaseCooldownSec: 22.0,
  },
} as const;

/** XP required to advance from currentLevel to currentLevel + 1 */
export function getXpForNextLevel(currentLevel: number): number {
  const lv = Math.max(1, Math.floor(currentLevel));
  return Math.round(100 * Math.pow(1.38, lv - 1));
}

// ----------------------------------------------------------------------------
// 8 Permanent Meta-Progression Hangar Upgrades (Chrono Shards)
// ----------------------------------------------------------------------------

export const META_UPGRADES: Record<MetaUpgradeId, MetaUpgradeConfig> = {
  meta_hull_plating: {
    id: 'meta_hull_plating',
    name: '基地加血',
    callsign: 'ARK PLATING',
    category: 'defense',
    description: '永久增加基地核心血量，守家更稳。',
    maxLevel: 5,
    costs: [30, 55, 90, 140, 210],
    perLevelLabel: '基地血量 +100 / 级',
    effectPerLevel: [{ stat: 'beacon_max_hp', mode: 'flat', value: 100 }],
  },

  meta_starting_cache: {
    id: 'meta_starting_cache',
    name: '开局多给钱',
    callsign: 'DROP POD CACHE',
    category: 'logistics',
    description: '每局开局自带更多废料和晶核，起步建塔更快。',
    maxLevel: 4,
    costs: [35, 65, 110, 175],
    perLevelLabel: '开局废料 +30 · 晶核 +5 / 级',
    effectPerLevel: [
      { stat: 'special_flag', mode: 'flat', value: 30, flagId: 'starting_scrap_bonus' },
      { stat: 'special_flag', mode: 'flat', value: 5, flagId: 'starting_crystal_bonus' },
    ],
  },

  meta_carbine_tuning: {
    id: 'meta_carbine_tuning',
    name: '主角加攻',
    callsign: 'CARBINE TUNING',
    category: 'offense',
    description: '永久提高主角主武器的基础伤害。',
    maxLevel: 5,
    costs: [40, 75, 120, 180, 260],
    perLevelLabel: '主角武器伤害 +8% / 级',
    effectPerLevel: [{ stat: 'player_damage', mode: 'multiply', value: 0.08 }],
  },

  meta_tower_schematics: {
    id: 'meta_tower_schematics',
    name: '炮塔加攻',
    callsign: 'DEFENSE SCHEMATICS',
    category: 'defense',
    description: '永久提高全部炮塔的伤害与射程。',
    maxLevel: 5,
    costs: [45, 85, 135, 200, 290],
    perLevelLabel: '全炮塔伤害 +7% · 射程 +4% / 级',
    effectPerLevel: [
      { stat: 'tower_damage', mode: 'multiply', value: 0.07 },
      { stat: 'tower_range', mode: 'multiply', value: 0.04 },
    ],
  },

  meta_exo_thrusters: {
    id: 'meta_exo_thrusters',
    name: '跑得更快',
    callsign: 'EXO-THRUSTERS',
    category: 'mobility',
    description: '永久提高跑图移速，并缩短冲刺冷却。',
    maxLevel: 4,
    costs: [30, 60, 100, 155],
    perLevelLabel: '移速 +6% · 冲刺冷却 -8% / 级',
    effectPerLevel: [
      { stat: 'player_move_speed', mode: 'multiply', value: 0.06 },
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.08 },
    ],
  },

  meta_orbital_uplink: {
    id: 'meta_orbital_uplink',
    name: '大招减冷却',
    callsign: 'ORBITAL UPLINK',
    category: 'offense',
    description: '永久提高轨道炮伤害，缩短 Q/E 技能冷却。',
    maxLevel: 4,
    costs: [50, 95, 155, 235],
    perLevelLabel: '轨道炮伤害 +12% · Q/E 冷却 -8% / 级',
    effectPerLevel: [
      { stat: 'orbital_damage', mode: 'multiply', value: 0.12 },
      { stat: 'orbital_cooldown', mode: 'multiply', value: -0.08 },
      { stat: 'overclock_cooldown', mode: 'multiply', value: -0.08 },
    ],
  },

  meta_salvage_protocol: {
    id: 'meta_salvage_protocol',
    name: '多捡资源',
    callsign: 'NANITE SALVAGE',
    category: 'logistics',
    description: '永久提高废料与晶核收益，扩大吸资源范围。',
    maxLevel: 4,
    costs: [40, 80, 130, 200],
    perLevelLabel: '废料/晶核 +8% · 吸资源范围 +1.2米 / 级',
    effectPerLevel: [
      { stat: 'scrap_gain', mode: 'multiply', value: 0.08 },
      { stat: 'crystal_gain', mode: 'multiply', value: 0.08 },
      { stat: 'player_pickup_radius', mode: 'flat', value: 1.2 },
    ],
  },

  meta_chrono_reroll: {
    id: 'meta_chrono_reroll',
    name: '免费刷新卡',
    callsign: 'QUANTUM REROLL',
    category: 'logistics',
    description: '升级三选一多送免费刷新，更容易刷出紫卡和金卡。',
    maxLevel: 3,
    costs: [60, 130, 240],
    perLevelLabel: '每级 +1 免费刷新 · 稀有卡概率 +10%',
    effectPerLevel: [
      { stat: 'special_flag', mode: 'flat', value: 1, flagId: 'draft_rerolls_bonus' },
      { stat: 'special_flag', mode: 'add', value: 0.1, flagId: 'draft_luck_bonus' },
    ],
  },
};

export const META_UPGRADE_LIST: readonly MetaUpgradeConfig[] = Object.values(META_UPGRADES);

// ----------------------------------------------------------------------------
// 3 Difficulty Presets
// ----------------------------------------------------------------------------

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  normal: {
    id: 'normal',
    name: '标准模式',
    callsign: 'STANDARD',
    description: '难度适中、节奏均衡，推荐新手先打通 10 波战役。',
    accentColor: '#38bdf8',
    enemyHpMult: 1.0,
    enemyDamageMult: 1.0,
    enemySpeedMult: 1.0,
    resourceDropMult: 1.0,
    xpMult: 1.0,
    chronoShardMult: 1.0,
    prepTimeOffsetSec: 0,
    startingScrapBonus: 0,
    startingCrystalBonus: 0,
    freeStartingDraft: false,
  },

  veteran: {
    id: 'veteran',
    name: '困难老兵',
    callsign: 'VETERAN',
    description: '怪更肉更痛、准备时间少 5 秒，结算时空碎片 +40%。',
    accentColor: '#f97316',
    enemyHpMult: 1.35,
    enemyDamageMult: 1.25,
    enemySpeedMult: 1.08,
    resourceDropMult: 1.1,
    xpMult: 1.15,
    chronoShardMult: 1.4,
    prepTimeOffsetSec: -5,
    startingScrapBonus: 0,
    startingCrystalBonus: 0,
    freeStartingDraft: false,
  },

  endless_rush: {
    id: 'endless_rush',
    name: '极速爽刷',
    callsign: 'ASHEN OVERDRIVE',
    description: '开局多送钱 + 免费抽 1 张强化卡，资源经验狂涨，碎片 +60%！',
    accentColor: '#c084fc',
    enemyHpMult: 1.2,
    enemyDamageMult: 1.15,
    enemySpeedMult: 1.12,
    resourceDropMult: 1.35,
    xpMult: 1.5,
    chronoShardMult: 1.6,
    prepTimeOffsetSec: -12,
    startingScrapBonus: 80,
    startingCrystalBonus: 15,
    freeStartingDraft: true,
  },
};

export const DIFFICULTY_LIST: readonly DifficultyConfig[] = [
  DIFFICULTIES.normal,
  DIFFICULTIES.veteran,
  DIFFICULTIES.endless_rush,
];

// ----------------------------------------------------------------------------
// 4 Wasteland Exploration Biomes (Surrounding Outpost Dawn)
// ----------------------------------------------------------------------------

export const BIOMES: Record<BiomeId, BiomeConfig> = {
  ashen_flats: {
    id: 'ashen_flats',
    name: '灰烬平原',
    callsign: 'ASHEN FLATS',
    quadrant: 'northwest',
    sectorAngleDeg: 135,
    innerRadius: 24,
    outerRadius: 82,
    hazardLevel: 1,
    groundColor: '#3b332d',
    accentColor: '#fb923c',
    fogTint: '#2a211c',
    scrapNodeDensity: 1.4,
    crystalNodeDensity: 0.5,
    relicChance: 0.25,
    description: '废料最多、怪最弱，前期采矿发育首选。',
  },

  crystal_crater: {
    id: 'crystal_crater',
    name: '晶簇陨坑',
    callsign: 'CRYSTAL CRATER',
    quadrant: 'northeast',
    sectorAngleDeg: 45,
    innerRadius: 26,
    outerRadius: 84,
    hazardLevel: 2,
    groundColor: '#1f2b38',
    accentColor: '#22d3ee',
    fogTint: '#13202e',
    scrapNodeDensity: 0.75,
    crystalNodeDensity: 1.6,
    relicChance: 0.35,
    description: '晶核最密集，有少量远程怪在附近巡逻。',
  },

  sunken_relay: {
    id: 'sunken_relay',
    name: '沉没中继站',
    callsign: 'SUNKEN RELAY',
    quadrant: 'southwest',
    sectorAngleDeg: 225,
    innerRadius: 28,
    outerRadius: 85,
    hazardLevel: 3,
    groundColor: '#272c35',
    accentColor: '#38bdf8',
    fogTint: '#181e27',
    scrapNodeDensity: 1.0,
    crystalNodeDensity: 1.0,
    relicChance: 0.65,
    description: '废料和晶核均衡，常刷补给舱和宝箱。',
  },

  obsidian_rift: {
    id: 'obsidian_rift',
    name: '黑曜裂隙',
    callsign: 'OBSIDIAN RIFT',
    quadrant: 'southeast',
    sectorAngleDeg: 315,
    innerRadius: 30,
    outerRadius: 88,
    hazardLevel: 4,
    groundColor: '#241822',
    accentColor: '#ef4444',
    fogTint: '#230e19',
    scrapNodeDensity: 0.9,
    crystalNodeDensity: 1.75,
    relicChance: 0.8,
    description: '最危险！高产晶核与碎片，Boss 也从这里刷出。',
  },
};

export const BIOME_LIST: readonly BiomeConfig[] = [
  BIOMES.ashen_flats,
  BIOMES.crystal_crater,
  BIOMES.sunken_relay,
  BIOMES.obsidian_rift,
];
