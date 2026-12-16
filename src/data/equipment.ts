// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// 20 Equippable Mech Gear Pieces (4 Slots x 5 Tiers), 4 Set Bonuses,
// Star-Tier Forging (+0 -> +3) & Wave Drop Logic (V6.0)
// ============================================================================

import type { UpgradeEffect, UpgradeRarity } from './types';

export type GearSlot = 'weapon_core' | 'chassis_armor' | 'back_unit' | 'tactical_chip';

export type GearSetId =
  | 'dyson_sovereign'
  | 'void_cataclysm'
  | 'cryo_storm'
  | 'titan_bastion';

export type GearVisualStyle =
  // Weapon cores (5)
  | 'rail_twin'
  | 'magma_barrel'
  | 'cryo_conduit'
  | 'void_cannon'
  | 'solar_prism'
  // Chassis armor (5)
  | 'reactive_plates'
  | 'titan_pauldrons'
  | 'stealth_fins'
  | 'solar_gold'
  | 'dyson_plate'
  // Back units (5)
  | 'jet_wings'
  | 'funnel_bits'
  | 'missile_pod'
  | 'dyson_halo'
  | 'orbital_array'
  // Tactical chips (5)
  | 'chip_nanite'
  | 'chip_crit'
  | 'chip_storm'
  | 'chip_oracle'
  | 'chip_singularity';

export type GearId =
  // Weapon cores (5)
  | 'gear_w_twin_rail'
  | 'gear_w_cryo_conduit'
  | 'gear_w_magma_barrel'
  | 'gear_w_void_cannon'
  | 'gear_w_solar_prism'
  // Chassis armor (5)
  | 'gear_c_reactive_plates'
  | 'gear_c_stealth_fins'
  | 'gear_c_titan_pauldrons'
  | 'gear_c_solar_gold'
  | 'gear_c_dyson_plate'
  // Back units (5)
  | 'gear_b_jet_wings'
  | 'gear_b_missile_pod'
  | 'gear_b_funnel_bits'
  | 'gear_b_dyson_halo'
  | 'gear_b_orbital_array'
  // Tactical chips (5)
  | 'gear_t_nanite'
  | 'gear_t_crit'
  | 'gear_t_storm'
  | 'gear_t_oracle'
  | 'gear_t_singularity_ai';

export interface GearSetBonusTier {
  requiredCount: 2 | 4;
  summary: string;
  effects: readonly UpgradeEffect[];
}

export interface GearSetConfig {
  id: GearSetId;
  name: string;
  callsign: string;
  accentColor: string;
  tiers: readonly [GearSetBonusTier, GearSetBonusTier];
}

export interface GearConfig {
  id: GearId;
  slot: GearSlot;
  setId: GearSetId;
  name: string;
  callsign: string;
  rarity: UpgradeRarity;
  visualStyle: GearVisualStyle;
  accentColor: string;
  description: string;
  specialAbilityNote?: string;
  effects: readonly UpgradeEffect[];
  starterUnlocked?: boolean;
}

// ============================================================================
// GEAR FORGING / ENHANCEMENT (+0 -> +3 军械升星精炼)
// ============================================================================

export const MAX_GEAR_RANK = 3;
export const GEAR_FORGE_COSTS: readonly [number, number, number] = [40, 90, 160];
export const GEAR_RANK_MULTIPLIERS: readonly [number, number, number, number] = [
  1.0,
  1.2,
  1.45,
  1.75,
];

export function clampGearRank(rank: number | undefined): number {
  if (typeof rank !== 'number' || !Number.isFinite(rank)) return 0;
  return Math.max(0, Math.min(MAX_GEAR_RANK, Math.floor(rank)));
}

export function getGearRankMultiplier(rank: number | undefined): number {
  return GEAR_RANK_MULTIPLIERS[clampGearRank(rank)];
}

export function getNextGearForgeCost(currentRank: number | undefined): number | null {
  const r = clampGearRank(currentRank);
  if (r >= MAX_GEAR_RANK) return null;
  return GEAR_FORGE_COSTS[r];
}

export const GEAR_SLOT_LABELS: Record<GearSlot, string> = {
  weapon_core: '武器核心',
  chassis_armor: '机体装甲',
  back_unit: '背部组件',
  tactical_chip: '战术芯片',
};

// ============================================================================
// 4 EQUIPMENT SET RESONANCES (2件 / 4件 套装共鸣)
// ============================================================================

export const GEAR_SETS: Record<GearSetId, GearSetConfig> = {
  dyson_sovereign: {
    id: 'dyson_sovereign',
    name: '戴森星穹套',
    callsign: 'DYSON SOVEREIGN',
    accentColor: '#facc15',
    tiers: [
      {
        requiredCount: 2,
        summary: '电网发电 +25 MW，全炮塔伤害 +12%，经验获取 +12%。',
        effects: [
          { stat: 'tower_damage', mode: 'multiply', value: 0.12 },
          { stat: 'xp_gain', mode: 'multiply', value: 0.12 },
          { stat: 'special_flag', mode: 'flat', value: 25, flagId: 'set_dyson_grid_mw' },
        ],
      },
      {
        requiredCount: 4,
        summary: '星穹天降：每 12 秒自动召落轨道恒星耀斑轰炸高危敌军，全炮塔射速 +18% 且技能冷却 -12%。',
        effects: [
          { stat: 'tower_fire_rate', mode: 'multiply', value: 0.18 },
          { stat: 'orbital_cooldown', mode: 'multiply', value: -0.12 },
          { stat: 'overclock_cooldown', mode: 'multiply', value: -0.12 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'set_dyson_auto_flare' },
        ],
      },
    ],
  },

  void_cataclysm: {
    id: 'void_cataclysm',
    name: '虚空裂变套',
    callsign: 'VOID CATACLYSM',
    accentColor: '#c084fc',
    tiers: [
      {
        requiredCount: 2,
        summary: '主武器伤害 +16%、暴击率 +8%，击杀敌人触发小型虚空震荡爆裂。',
        effects: [
          { stat: 'player_damage', mode: 'multiply', value: 0.16 },
          { stat: 'player_crit_chance', mode: 'add', value: 0.08 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'set_void_death_nova' },
        ],
      },
      {
        requiredCount: 4,
        summary: '裂变坍缩：暴击伤害 +45%、护甲削弱 +18%，虚空爆裂范围与伤害翻倍。',
        effects: [
          { stat: 'player_crit_mult', mode: 'add', value: 0.45 },
          { stat: 'armor_shred', mode: 'add', value: 0.18 },
          { stat: 'special_flag', mode: 'flag', value: 2, flagId: 'set_void_death_nova' },
        ],
      },
    ],
  },

  cryo_storm: {
    id: 'cryo_storm',
    name: '寒霜雷暴套',
    callsign: 'CRYO-STORM',
    accentColor: '#22d3ee',
    tiers: [
      {
        requiredCount: 2,
        summary: '移速 +10%、对受寒敌军伤害 +22%、连锁闪电概率 +14%。',
        effects: [
          { stat: 'player_move_speed', mode: 'multiply', value: 0.1 },
          { stat: 'chill_bonus_damage', mode: 'add', value: 0.22 },
          { stat: 'chain_lightning_chance', mode: 'add', value: 0.14 },
        ],
      },
      {
        requiredCount: 4,
        summary: '超导暴雪：连锁闪电伤害 +45、电塔连锁次数 +1，冲刺同时释放极寒雷暴波。',
        effects: [
          { stat: 'chain_lightning_damage', mode: 'flat', value: 45 },
          { stat: 'tower_chain_count', mode: 'flat', value: 1 },
          { stat: 'dash_cooldown', mode: 'multiply', value: -0.15 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'set_cryo_dash_nova' },
        ],
      },
    ],
  },

  titan_bastion: {
    id: 'titan_bastion',
    name: '泰坦壁垒套',
    callsign: 'TITAN BASTION',
    accentColor: '#fb923c',
    tiers: [
      {
        requiredCount: 2,
        summary: '最大生命 +50、最大护盾 +35，夜战期间方舟信标每秒自动修复 8 点耐久。',
        effects: [
          { stat: 'player_max_hp', mode: 'flat', value: 50 },
          { stat: 'player_shield', mode: 'flat', value: 35 },
          { stat: 'special_flag', mode: 'flat', value: 8, flagId: 'set_titan_beacon_night_regen' },
        ],
      },
      {
        requiredCount: 4,
        summary: '不落要塞：全炮塔生命 +25%、护墙反伤 +24、废料收益 +18%，信标夜战自愈提升至每秒 18 点。',
        effects: [
          { stat: 'tower_max_hp', mode: 'multiply', value: 0.25 },
          { stat: 'wall_thorns', mode: 'flat', value: 24 },
          { stat: 'scrap_gain', mode: 'multiply', value: 0.18 },
          { stat: 'special_flag', mode: 'flat', value: 10, flagId: 'set_titan_beacon_night_regen' },
        ],
      },
    ],
  },
};

export const GEAR_SET_LIST: readonly GearSetConfig[] = [
  GEAR_SETS.dyson_sovereign,
  GEAR_SETS.void_cataclysm,
  GEAR_SETS.cryo_storm,
  GEAR_SETS.titan_bastion,
];

// ============================================================================
// 20 EQUIPPABLE 3D GEAR PIECES (5 PER SLOT, 5 PER SET)
// ============================================================================

export const EQUIPMENT: Record<GearId, GearConfig> = {
  // ==========================================================================
  // WEAPON CORE (5 Pieces)
  // ==========================================================================
  gear_w_twin_rail: {
    id: 'gear_w_twin_rail',
    slot: 'weapon_core',
    setId: 'titan_bastion',
    name: '双联磁轨枪管',
    callsign: 'TWIN-RAIL MK.I',
    rarity: 'common',
    visualStyle: 'rail_twin',
    accentColor: '#38bdf8',
    description: '平行双导轨电磁枪膛，稳定提升主武器伤害 +14% 与射速 +8%。',
    specialAbilityNote: '初始装配模块 · 装配后机甲主武器切换为双联青蓝导轨造型。',
    starterUnlocked: true,
    effects: [
      { stat: 'player_damage', mode: 'multiply', value: 0.14 },
      { stat: 'player_fire_rate', mode: 'multiply', value: 0.08 },
    ],
  },

  gear_w_cryo_conduit: {
    id: 'gear_w_cryo_conduit',
    slot: 'weapon_core',
    setId: 'cryo_storm',
    name: '寒霜导流枪芯',
    callsign: 'CRYO-CONDUIT',
    rarity: 'rare',
    visualStyle: 'cryo_conduit',
    accentColor: '#22d3ee',
    description: '主武器命中附带冰霜缓速，对受寒目标伤害 +24%，弹丸穿透 +1。',
    specialAbilityNote: '液氮冷光导流管：激活冰霜碎裂流派的绝佳先手武装。',
    effects: [
      { stat: 'chill_bonus_damage', mode: 'add', value: 0.24 },
      { stat: 'player_pierce', mode: 'flat', value: 1 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_chill' },
    ],
  },

  gear_w_magma_barrel: {
    id: 'gear_w_magma_barrel',
    slot: 'weapon_core',
    setId: 'void_cataclysm',
    name: '熔核裂变炮管',
    callsign: 'MAGMA-BARREL',
    rarity: 'epic',
    visualStyle: 'magma_barrel',
    accentColor: '#f97316',
    description: '主武器伤害 +26%，命中点燃目标造成每秒 28 点灼烧，护甲削弱 +15%。',
    specialAbilityNote: '过热熔岩膛管：持续融化重甲巨兽与巨型单位的复合甲壳。',
    effects: [
      { stat: 'player_damage', mode: 'multiply', value: 0.26 },
      { stat: 'burn_dps', mode: 'flat', value: 28 },
      { stat: 'armor_shred', mode: 'add', value: 0.15 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_burn' },
    ],
  },

  gear_w_void_cannon: {
    id: 'gear_w_void_cannon',
    slot: 'weapon_core',
    setId: 'void_cataclysm',
    name: '虚空奇点主炮',
    callsign: 'VOID-CANNON',
    rarity: 'legendary',
    visualStyle: 'void_cannon',
    accentColor: '#c084fc',
    description: '主武器伤害 +35%、多重射击 +1、弹丸穿透 +1、暴击伤害 +30%。',
    specialAbilityNote: '坍缩奇点炮口：每次射击撕裂空间倾泻双倍高能弹幕。',
    effects: [
      { stat: 'player_damage', mode: 'multiply', value: 0.35 },
      { stat: 'player_multishot', mode: 'flat', value: 1 },
      { stat: 'player_pierce', mode: 'flat', value: 1 },
      { stat: 'player_crit_mult', mode: 'add', value: 0.3 },
    ],
  },

  gear_w_solar_prism: {
    id: 'gear_w_solar_prism',
    slot: 'weapon_core',
    setId: 'dyson_sovereign',
    name: '棱镜恒星炮',
    callsign: 'SOLAR-PRISM',
    rarity: 'legendary',
    visualStyle: 'solar_prism',
    accentColor: '#facc15',
    description: '主武器伤害 +32%、弹丸穿透 +2、命中附带每秒 34 点恒星灼烧与 +12% 暴击率。',
    specialAbilityNote: '三棱恒星聚能炮口：金光贯穿整列虫群并引燃高热星焰。',
    effects: [
      { stat: 'player_damage', mode: 'multiply', value: 0.32 },
      { stat: 'player_pierce', mode: 'flat', value: 2 },
      { stat: 'burn_dps', mode: 'flat', value: 34 },
      { stat: 'player_crit_chance', mode: 'add', value: 0.12 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_burn' },
    ],
  },

  // ==========================================================================
  // CHASSIS ARMOR (5 Pieces)
  // ==========================================================================
  gear_c_reactive_plates: {
    id: 'gear_c_reactive_plates',
    slot: 'chassis_armor',
    setId: 'cryo_storm',
    name: '反应复合胸甲',
    callsign: 'REACTIVE-PLATE',
    rarity: 'common',
    visualStyle: 'reactive_plates',
    accentColor: '#94a3b8',
    description: '最大生命 +30、最大护盾 +20，防线合金墙反伤 +8。',
    specialAbilityNote: '轻型模块化反应块，为前期探索与近战交火提供扎实容错。',
    effects: [
      { stat: 'player_max_hp', mode: 'flat', value: 30 },
      { stat: 'player_shield', mode: 'flat', value: 20 },
      { stat: 'wall_thorns', mode: 'flat', value: 8 },
    ],
  },

  gear_c_stealth_fins: {
    id: 'gear_c_stealth_fins',
    slot: 'chassis_armor',
    setId: 'void_cataclysm',
    name: '矢量隐身翼甲',
    callsign: 'STEALTH-FINS',
    rarity: 'rare',
    visualStyle: 'stealth_fins',
    accentColor: '#2dd4bf',
    description: '移动速度 +14%、冲刺冷却 -15%、暴击率 +8%。',
    specialAbilityNote: '碳钛气动掠翼：显著缩短闪避真空期，提升风筝拉扯与切入效率。',
    effects: [
      { stat: 'player_move_speed', mode: 'multiply', value: 0.14 },
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.15 },
      { stat: 'player_crit_chance', mode: 'add', value: 0.08 },
    ],
  },

  gear_c_titan_pauldrons: {
    id: 'gear_c_titan_pauldrons',
    slot: 'chassis_armor',
    setId: 'titan_bastion',
    name: '泰坦重型肩铠',
    callsign: 'TITAN-PAULDRONS',
    rarity: 'epic',
    visualStyle: 'titan_pauldrons',
    accentColor: '#ef4444',
    description: '最大生命 +65、最大护盾 +45、全炮塔生命 +18%、护墙反伤 +18。',
    specialAbilityNote: '重装堡垒级厚肩盾，同步强化机甲与前沿防线承伤极限。',
    effects: [
      { stat: 'player_max_hp', mode: 'flat', value: 65 },
      { stat: 'player_shield', mode: 'flat', value: 45 },
      { stat: 'tower_max_hp', mode: 'multiply', value: 0.18 },
      { stat: 'wall_thorns', mode: 'flat', value: 18 },
    ],
  },

  gear_c_solar_gold: {
    id: 'gear_c_solar_gold',
    slot: 'chassis_armor',
    setId: 'dyson_sovereign',
    name: '曜金方舟圣铠',
    callsign: 'SOLAR-AEGIS',
    rarity: 'legendary',
    visualStyle: 'solar_gold',
    accentColor: '#f59e0b',
    description: '最大生命 +80、最大护盾 +60、击杀回血 +4、信标最大耐久 +200。',
    specialAbilityNote: '纯金镀层恒星级护甲：以战养战，并大幅延长方舟信标防线寿命。',
    effects: [
      { stat: 'player_max_hp', mode: 'flat', value: 80 },
      { stat: 'player_shield', mode: 'flat', value: 60 },
      { stat: 'lifesteal_on_kill', mode: 'flat', value: 4 },
      { stat: 'beacon_max_hp', mode: 'flat', value: 200 },
    ],
  },

  gear_c_dyson_plate: {
    id: 'gear_c_dyson_plate',
    slot: 'chassis_armor',
    setId: 'dyson_sovereign',
    name: '戴森星穹重甲',
    callsign: 'DYSON-PLATE',
    rarity: 'legendary',
    visualStyle: 'dyson_plate',
    accentColor: '#fde047',
    description: '最大护盾 +95、最大生命 +55、全炮塔伤害 +15%，并为前哨电网额外供能 +20 MW。',
    specialAbilityNote: '星穹白金复合装甲：胸腔内置微型聚变环，实时增容基地电网。',
    effects: [
      { stat: 'player_shield', mode: 'flat', value: 95 },
      { stat: 'player_max_hp', mode: 'flat', value: 55 },
      { stat: 'tower_damage', mode: 'multiply', value: 0.15 },
      { stat: 'special_flag', mode: 'flat', value: 20, flagId: 'gear_dyson_plate_mw' },
    ],
  },

  // ==========================================================================
  // BACK UNIT (5 Pieces)
  // ==========================================================================
  gear_b_jet_wings: {
    id: 'gear_b_jet_wings',
    slot: 'back_unit',
    setId: 'cryo_storm',
    name: '喷射推进翼组',
    callsign: 'JET-WINGS',
    rarity: 'common',
    visualStyle: 'jet_wings',
    accentColor: '#38bdf8',
    description: '移动速度 +12%、冲刺冷却 -12%、资源磁吸拾取半径 +1.5m。',
    specialAbilityNote: '初始装配模块 · 装配后背部展开发光双喷射翼并提升探索跑图效率。',
    starterUnlocked: true,
    effects: [
      { stat: 'player_move_speed', mode: 'multiply', value: 0.12 },
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.12 },
      { stat: 'player_pickup_radius', mode: 'flat', value: 1.5 },
    ],
  },

  gear_b_missile_pod: {
    id: 'gear_b_missile_pod',
    slot: 'back_unit',
    setId: 'titan_bastion',
    name: '肩载微型导弹巢',
    callsign: 'MISSILE-POD',
    rarity: 'rare',
    visualStyle: 'missile_pod',
    accentColor: '#fb923c',
    description: 'Q 技能伤害 +25%、炮塔爆炸溅射半径 +0.8m、主武器伤害 +10%。',
    specialAbilityNote: '多联装高爆发射荚，放大所有范围轰炸与迫击炮清场半径。',
    effects: [
      { stat: 'orbital_damage', mode: 'multiply', value: 0.25 },
      { stat: 'tower_splash_radius', mode: 'flat', value: 0.8 },
      { stat: 'player_damage', mode: 'multiply', value: 0.1 },
    ],
  },

  gear_b_funnel_bits: {
    id: 'gear_b_funnel_bits',
    slot: 'back_unit',
    setId: 'cryo_storm',
    name: '浮游电弧炮组',
    callsign: 'FUNNEL-BITS',
    rarity: 'epic',
    visualStyle: 'funnel_bits',
    accentColor: '#a855f7',
    description: '主武器射速 +18%、命中 22% 触发连锁闪电（32 伤）、炮塔射速 +12%。',
    specialAbilityNote: '悬浮于机甲身后的自主浮游炮，协同步频轰击并传导高压电弧。',
    effects: [
      { stat: 'player_fire_rate', mode: 'multiply', value: 0.18 },
      { stat: 'chain_lightning_chance', mode: 'add', value: 0.22 },
      { stat: 'chain_lightning_damage', mode: 'flat', value: 32 },
      { stat: 'tower_fire_rate', mode: 'multiply', value: 0.12 },
    ],
  },

  gear_b_dyson_halo: {
    id: 'gear_b_dyson_halo',
    slot: 'back_unit',
    setId: 'dyson_sovereign',
    name: '戴森光环背架',
    callsign: 'DYSON-HALO',
    rarity: 'legendary',
    visualStyle: 'dyson_halo',
    accentColor: '#facc15',
    description: 'Q/E 技能冷却 -18%、全炮塔伤害 +18%、全炮塔射程 +12%、废料与晶核收益 +15%。',
    specialAbilityNote: '微型戴森聚能光环悬浮于脑后，赋予机甲与防线源源不断的恒星级供能。',
    effects: [
      { stat: 'orbital_cooldown', mode: 'multiply', value: -0.18 },
      { stat: 'overclock_cooldown', mode: 'multiply', value: -0.18 },
      { stat: 'tower_damage', mode: 'multiply', value: 0.18 },
      { stat: 'tower_range', mode: 'multiply', value: 0.12 },
      { stat: 'scrap_gain', mode: 'multiply', value: 0.15 },
      { stat: 'crystal_gain', mode: 'multiply', value: 0.15 },
    ],
  },

  gear_b_orbital_array: {
    id: 'gear_b_orbital_array',
    slot: 'back_unit',
    setId: 'void_cataclysm',
    name: '轨道激光阵列',
    callsign: 'ORBITAL-ARRAY',
    rarity: 'legendary',
    visualStyle: 'orbital_array',
    accentColor: '#e879f9',
    description: '主武器伤害 +24%、Q 技能伤害 +30%，并周期发射自主虚空轨道激光狙杀高危目标。',
    specialAbilityNote: '双悬浮竖直激光发射柱：战斗中自动锁定精英与领主降下精准激光打击。',
    effects: [
      { stat: 'player_damage', mode: 'multiply', value: 0.24 },
      { stat: 'orbital_damage', mode: 'multiply', value: 0.3 },
      { stat: 'player_crit_chance', mode: 'add', value: 0.08 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'gear_orbital_array_laser' },
    ],
  },

  // ==========================================================================
  // TACTICAL CHIP (5 Pieces)
  // ==========================================================================
  gear_t_nanite: {
    id: 'gear_t_nanite',
    slot: 'tactical_chip',
    setId: 'titan_bastion',
    name: '纳米工兵芯片',
    callsign: 'CHIP-NANITE',
    rarity: 'common',
    visualStyle: 'chip_nanite',
    accentColor: '#34d399',
    description: '炮塔建造成本 -6%、信标每波额外修复 +4%、废料获取 +12%。',
    specialAbilityNote: '后勤纳米协议：加速前期防线成型并保障信标续航。',
    effects: [
      { stat: 'tower_cost_discount', mode: 'add', value: 0.06 },
      { stat: 'beacon_regen', mode: 'add', value: 0.04 },
      { stat: 'scrap_gain', mode: 'multiply', value: 0.12 },
    ],
  },

  gear_t_crit: {
    id: 'gear_t_crit',
    slot: 'tactical_chip',
    setId: 'void_cataclysm',
    name: '猎鹰火控芯片',
    callsign: 'CHIP-CRIT',
    rarity: 'rare',
    visualStyle: 'chip_crit',
    accentColor: '#f43f5e',
    description: '暴击率 +12%、暴击伤害 +35%、护甲削弱 +10%。',
    specialAbilityNote: '弱点锁敌算法：把每一轮点射都转化为致命斩首打击。',
    effects: [
      { stat: 'player_crit_chance', mode: 'add', value: 0.12 },
      { stat: 'player_crit_mult', mode: 'add', value: 0.35 },
      { stat: 'armor_shred', mode: 'add', value: 0.1 },
    ],
  },

  gear_t_storm: {
    id: 'gear_t_storm',
    slot: 'tactical_chip',
    setId: 'cryo_storm',
    name: '雷暴超导芯片',
    callsign: 'CHIP-STORM',
    rarity: 'epic',
    visualStyle: 'chip_storm',
    accentColor: '#818cf8',
    description: '连锁闪电概率 +25%、电弧伤害 +35、电塔连锁次数 +1、经验获取 +15%。',
    specialAbilityNote: '雷暴中继核心：加快机甲进化升级，并让整片战场化作雷电电网。',
    effects: [
      { stat: 'chain_lightning_chance', mode: 'add', value: 0.25 },
      { stat: 'chain_lightning_damage', mode: 'flat', value: 35 },
      { stat: 'tower_chain_count', mode: 'flat', value: 1 },
      { stat: 'xp_gain', mode: 'multiply', value: 0.15 },
    ],
  },

  gear_t_oracle: {
    id: 'gear_t_oracle',
    slot: 'tactical_chip',
    setId: 'titan_bastion',
    name: '先知量子终端',
    callsign: 'CHIP-ORACLE',
    rarity: 'legendary',
    visualStyle: 'chip_oracle',
    accentColor: '#38bdf8',
    description: '主武器伤害 +20%、全炮塔伤害 +18%、三选一重随次数 +1、高稀有度卡概率大幅提升。',
    specialAbilityNote: '量子预演芯片：改写局内强化抽卡命运，轻松构筑满阶羁绊神装。',
    effects: [
      { stat: 'player_damage', mode: 'multiply', value: 0.2 },
      { stat: 'tower_damage', mode: 'multiply', value: 0.18 },
      { stat: 'special_flag', mode: 'flat', value: 1, flagId: 'draft_rerolls_bonus' },
      { stat: 'special_flag', mode: 'add', value: 0.35, flagId: 'draft_luck_bonus' },
    ],
  },

  gear_t_singularity_ai: {
    id: 'gear_t_singularity_ai',
    slot: 'tactical_chip',
    setId: 'dyson_sovereign',
    name: '奇点战术中枢',
    callsign: 'CHIP-SINGULARITY',
    rarity: 'legendary',
    visualStyle: 'chip_singularity',
    accentColor: '#38bdf8',
    description: 'Q 技能伤害 +24%、Q/E 冷却 -15%、经验获取 +22%、全炮塔射速 +14%。',
    specialAbilityNote: '悬浮于头盔侧翼的星穹量子魔方：全面加速机甲进化与终极技能循环。',
    effects: [
      { stat: 'orbital_damage', mode: 'multiply', value: 0.24 },
      { stat: 'orbital_cooldown', mode: 'multiply', value: -0.15 },
      { stat: 'overclock_cooldown', mode: 'multiply', value: -0.15 },
      { stat: 'xp_gain', mode: 'multiply', value: 0.22 },
      { stat: 'tower_fire_rate', mode: 'multiply', value: 0.14 },
    ],
  },
};

export const EQUIPMENT_LIST: readonly GearConfig[] = [
  // Weapon cores (5)
  EQUIPMENT.gear_w_twin_rail,
  EQUIPMENT.gear_w_cryo_conduit,
  EQUIPMENT.gear_w_magma_barrel,
  EQUIPMENT.gear_w_void_cannon,
  EQUIPMENT.gear_w_solar_prism,
  // Chassis armor (5)
  EQUIPMENT.gear_c_reactive_plates,
  EQUIPMENT.gear_c_stealth_fins,
  EQUIPMENT.gear_c_titan_pauldrons,
  EQUIPMENT.gear_c_solar_gold,
  EQUIPMENT.gear_c_dyson_plate,
  // Back units (5)
  EQUIPMENT.gear_b_jet_wings,
  EQUIPMENT.gear_b_missile_pod,
  EQUIPMENT.gear_b_funnel_bits,
  EQUIPMENT.gear_b_dyson_halo,
  EQUIPMENT.gear_b_orbital_array,
  // Tactical chips (5)
  EQUIPMENT.gear_t_nanite,
  EQUIPMENT.gear_t_crit,
  EQUIPMENT.gear_t_storm,
  EQUIPMENT.gear_t_oracle,
  EQUIPMENT.gear_t_singularity_ai,
];

export const STARTER_GEAR_IDS: readonly GearId[] = EQUIPMENT_LIST.filter(
  (gear) => gear.starterUnlocked
).map((gear) => gear.id);

const RARITY_ORDER: readonly UpgradeRarity[] = ['common', 'rare', 'epic', 'legendary'];

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function pickWeightedFromUnowned(
  unowned: readonly GearConfig[],
  weights: Readonly<Record<UpgradeRarity, number>>
): GearConfig {
  const buckets: Record<UpgradeRarity, GearConfig[]> = {
    common: [],
    rare: [],
    epic: [],
    legendary: [],
  };

  for (const gear of unowned) {
    buckets[gear.rarity].push(gear);
  }

  let totalWeight = 0;
  for (const rarity of RARITY_ORDER) {
    if (buckets[rarity].length > 0 && weights[rarity] > 0) {
      totalWeight += weights[rarity];
    }
  }

  if (totalWeight > 0) {
    let roll = Math.random() * totalWeight;
    for (const rarity of RARITY_ORDER) {
      if (buckets[rarity].length === 0 || weights[rarity] <= 0) continue;
      roll -= weights[rarity];
      if (roll <= 0) {
        return pickRandom(buckets[rarity]);
      }
    }
  }

  return pickRandom(unowned);
}

/**
 * Rolls an unowned equipment drop scaled to wave progression:
 * - Wave 1–4 (e.g. Wave 2/4): prioritizes Common & Rare
 * - Wave 5 Boss (and Wave 6): prioritizes Rare / Epic / Legendary
 * - Wave 7–9 (e.g. Wave 7/9): strongly prioritizes Epic (with Rare/Legendary fallback)
 * - Wave 10 Boss (& Endless every 5th wave): guaranteed Legendary if any unowned!
 * Returns null once all 20 gear pieces have been collected.
 */
export function rollWaveGearDrop(
  waveNumber: number,
  ownedIds: readonly string[]
): GearConfig | null {
  const ownedSet = new Set(ownedIds);
  const unowned = EQUIPMENT_LIST.filter((gear) => !ownedSet.has(gear.id));
  if (unowned.length === 0) return null;

  // Wave 10 Overlord Boss & Endless Boss milestones (15, 20...): guaranteed Legendary if available
  if (waveNumber >= 10 && waveNumber % 5 === 0) {
    const unownedLegendaries = unowned.filter((gear) => gear.rarity === 'legendary');
    if (unownedLegendaries.length > 0) {
      return pickRandom(unownedLegendaries);
    }
    return pickWeightedFromUnowned(unowned, {
      common: 5,
      rare: 15,
      epic: 80,
      legendary: 0,
    });
  }

  // Endless non-boss waves (11+)
  if (waveNumber > 10) {
    return pickWeightedFromUnowned(unowned, {
      common: 0,
      rare: 15,
      epic: 45,
      legendary: 40,
    });
  }

  // Waves 7–9: prioritize Epic
  if (waveNumber >= 7) {
    const unownedEpics = unowned.filter((gear) => gear.rarity === 'epic');
    if (unownedEpics.length > 0 && Math.random() < 0.75) {
      return pickRandom(unownedEpics);
    }
    return pickWeightedFromUnowned(unowned, {
      common: 0,
      rare: 15,
      epic: 60,
      legendary: 25,
    });
  }

  // Wave 5 Mini-Boss (and Wave 6): Rare -> Epic -> Legendary
  if (waveNumber >= 5) {
    return pickWeightedFromUnowned(unowned, {
      common: 0,
      rare: 35,
      epic: 45,
      legendary: 20,
    });
  }

  // Waves 1–4 (e.g. Wave 2 / Wave 4): Common & Rare
  return pickWeightedFromUnowned(unowned, {
    common: 55,
    rare: 45,
    epic: 0,
    legendary: 0,
  });
}
