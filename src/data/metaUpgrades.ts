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
    name: '方舟复合装甲',
    callsign: 'ARK PLATING',
    category: 'defense',
    description: '永久强化曙光前哨方舟信标的基底合金外壳，提升开局最大耐久。',
    maxLevel: 5,
    costs: [30, 55, 90, 140, 210],
    perLevelLabel: '信标最大耐久 +100 / 级',
    effectPerLevel: [{ stat: 'beacon_max_hp', mode: 'flat', value: 100 }],
  },

  meta_starting_cache: {
    id: 'meta_starting_cache',
    name: '轨道空降补给舱',
    callsign: 'DROP POD CACHE',
    category: 'logistics',
    description: '每次出击时从轨道投送额外战略物资，开局更快成型防线。',
    maxLevel: 4,
    costs: [35, 65, 110, 175],
    perLevelLabel: '初始废料 +30、晶核 +5 / 级',
    effectPerLevel: [
      { stat: 'special_flag', mode: 'flat', value: 30, flagId: 'starting_scrap_bonus' },
      { stat: 'special_flag', mode: 'flat', value: 5, flagId: 'starting_crystal_bonus' },
    ],
  },

  meta_carbine_tuning: {
    id: 'meta_carbine_tuning',
    name: 'MK-IV 脉冲枪膛校准',
    callsign: 'CARBINE TUNING',
    category: 'offense',
    description: '精密打磨脉冲卡宾枪电磁导轨，永久提升回声七号主武器基础伤害。',
    maxLevel: 5,
    costs: [40, 75, 120, 180, 260],
    perLevelLabel: '主角武器伤害 +8% / 级',
    effectPerLevel: [{ stat: 'player_damage', mode: 'multiply', value: 0.08 }],
  },

  meta_tower_schematics: {
    id: 'meta_tower_schematics',
    name: '军工蓝图深度优化',
    callsign: 'DEFENSE SCHEMATICS',
    category: 'defense',
    description: '重写全系列防御塔火控固件，永久提升所有防御塔伤害与有效射程。',
    maxLevel: 5,
    costs: [45, 85, 135, 200, 290],
    perLevelLabel: '全防御塔伤害 +7%、射程 +4% / 级',
    effectPerLevel: [
      { stat: 'tower_damage', mode: 'multiply', value: 0.07 },
      { stat: 'tower_range', mode: 'multiply', value: 0.04 },
    ],
  },

  meta_exo_thrusters: {
    id: 'meta_exo_thrusters',
    name: '外骨骼推进器调校',
    callsign: 'EXO-THRUSTERS',
    category: 'mobility',
    description: '提升废土探索与夜战走位机动性，大幅缩短相位冲刺间隔。',
    maxLevel: 4,
    costs: [30, 60, 100, 155],
    perLevelLabel: '移动速度 +6%、冲刺冷却 -8% / 级',
    effectPerLevel: [
      { stat: 'player_move_speed', mode: 'multiply', value: 0.06 },
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.08 },
    ],
  },

  meta_orbital_uplink: {
    id: 'meta_orbital_uplink',
    name: '近地卫星重连协议',
    callsign: 'ORBITAL UPLINK',
    category: 'offense',
    description: '稳定轨道火控卫星链路，缩短 Q/E 战术技能冷却并增强轨道炮威力。',
    maxLevel: 4,
    costs: [50, 95, 155, 235],
    perLevelLabel: '轨道伤害 +12%，Q/E 冷却 -8% / 级',
    effectPerLevel: [
      { stat: 'orbital_damage', mode: 'multiply', value: 0.12 },
      { stat: 'orbital_cooldown', mode: 'multiply', value: -0.08 },
      { stat: 'overclock_cooldown', mode: 'multiply', value: -0.08 },
    ],
  },

  meta_salvage_protocol: {
    id: 'meta_salvage_protocol',
    name: '纳米废土回收协议',
    callsign: 'NANITE SALVAGE',
    category: 'logistics',
    description: '优化废料与以太晶核提纯算法，并扩大外骨骼自动磁吸拾取半径。',
    maxLevel: 4,
    costs: [40, 80, 130, 200],
    perLevelLabel: '资源获取 +8%、拾取半径 +1.2米 / 级',
    effectPerLevel: [
      { stat: 'scrap_gain', mode: 'multiply', value: 0.08 },
      { stat: 'crystal_gain', mode: 'multiply', value: 0.08 },
      { stat: 'player_pickup_radius', mode: 'flat', value: 1.2 },
    ],
  },

  meta_chrono_reroll: {
    id: 'meta_chrono_reroll',
    name: '量子战术推演核心',
    callsign: 'QUANTUM REROLL',
    category: 'logistics',
    description: '赋予每次三选一强化额外免费刷新次数，并提升精良/史诗/传说卡出现概率。',
    maxLevel: 3,
    costs: [60, 130, 240],
    perLevelLabel: '每级 +1 刷新次数、高稀有度概率 +10%',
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
    name: '标准协议',
    callsign: 'STANDARD',
    description: '均衡的废土探索与塔防节奏，推荐首次部署的指挥官体验完整10波战役。',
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
    name: '绝境老兵',
    callsign: 'VETERAN',
    description: '异星虫群更坚韧凶猛且白昼整备缩短5秒。高风险高回报，时空碎片收益 +40%。',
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
    name: '余烬狂潮',
    callsign: 'ASHEN OVERDRIVE',
    description: '极速爽快模式：开局额外获赠补给与1次免费三选一强化，资源与经验激增，战斗更紧凑！',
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
    description: '遍布旧时代高架桥残骸与焦黑战车的广袤平原，废金属储量极为丰富，危险度较低。',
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
    description: '虚空陨石撞击形成的发光晶脉凹地，蕴含大量高纯以太晶核，偶见游荡孢子巡逻群。',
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
    description: '半掩于尘沙的战前轨道通讯阵列遗址，埋藏着失落的外勤日志、蓝图箱与紧急补给舱。',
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
    description: '直接连通虚空蜂巢的赤红地壳裂缝，产出最稀有的高能晶簇与时空碎片，也是领主降临之地。',
  },
};

export const BIOME_LIST: readonly BiomeConfig[] = [
  BIOMES.ashen_flats,
  BIOMES.crystal_crater,
  BIOMES.sunken_relay,
  BIOMES.obsidian_rift,
];
