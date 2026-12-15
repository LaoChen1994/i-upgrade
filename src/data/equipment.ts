// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// 16 Equippable Mech Gear Pieces (4 Slots x 4 Rarity Tiers) & Wave Drop Logic
// ============================================================================

import type { UpgradeEffect, UpgradeRarity } from './types';

export type GearSlot = 'weapon_core' | 'chassis_armor' | 'back_unit' | 'tactical_chip';

export type GearVisualStyle =
  // Weapon cores
  | 'rail_twin'
  | 'magma_barrel'
  | 'cryo_conduit'
  | 'void_cannon'
  // Chassis armor
  | 'reactive_plates'
  | 'titan_pauldrons'
  | 'stealth_fins'
  | 'solar_gold'
  // Back units
  | 'jet_wings'
  | 'funnel_bits'
  | 'missile_pod'
  | 'dyson_halo'
  // Tactical chips
  | 'chip_nanite'
  | 'chip_crit'
  | 'chip_storm'
  | 'chip_oracle';

export type GearId =
  // Weapon cores (4)
  | 'gear_w_twin_rail'
  | 'gear_w_cryo_conduit'
  | 'gear_w_magma_barrel'
  | 'gear_w_void_cannon'
  // Chassis armor (4)
  | 'gear_c_reactive_plates'
  | 'gear_c_stealth_fins'
  | 'gear_c_titan_pauldrons'
  | 'gear_c_solar_gold'
  // Back units (4)
  | 'gear_b_jet_wings'
  | 'gear_b_missile_pod'
  | 'gear_b_funnel_bits'
  | 'gear_b_dyson_halo'
  // Tactical chips (4)
  | 'gear_t_nanite'
  | 'gear_t_crit'
  | 'gear_t_storm'
  | 'gear_t_oracle';

export interface GearConfig {
  id: GearId;
  slot: GearSlot;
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

export const GEAR_SLOT_LABELS: Record<GearSlot, string> = {
  weapon_core: '武器核心',
  chassis_armor: '机体装甲',
  back_unit: '背部组件',
  tactical_chip: '战术芯片',
};

export const EQUIPMENT: Record<GearId, GearConfig> = {
  // ==========================================================================
  // WEAPON CORE (4 Pieces)
  // ==========================================================================
  gear_w_twin_rail: {
    id: 'gear_w_twin_rail',
    slot: 'weapon_core',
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

  // ==========================================================================
  // CHASSIS ARMOR (4 Pieces)
  // ==========================================================================
  gear_c_reactive_plates: {
    id: 'gear_c_reactive_plates',
    slot: 'chassis_armor',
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

  // ==========================================================================
  // BACK UNIT (4 Pieces)
  // ==========================================================================
  gear_b_jet_wings: {
    id: 'gear_b_jet_wings',
    slot: 'back_unit',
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

  // ==========================================================================
  // TACTICAL CHIP (4 Pieces)
  // ==========================================================================
  gear_t_nanite: {
    id: 'gear_t_nanite',
    slot: 'tactical_chip',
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
};

export const EQUIPMENT_LIST: readonly GearConfig[] = [
  // Weapon cores
  EQUIPMENT.gear_w_twin_rail,
  EQUIPMENT.gear_w_cryo_conduit,
  EQUIPMENT.gear_w_magma_barrel,
  EQUIPMENT.gear_w_void_cannon,
  // Chassis armor
  EQUIPMENT.gear_c_reactive_plates,
  EQUIPMENT.gear_c_stealth_fins,
  EQUIPMENT.gear_c_titan_pauldrons,
  EQUIPMENT.gear_c_solar_gold,
  // Back units
  EQUIPMENT.gear_b_jet_wings,
  EQUIPMENT.gear_b_missile_pod,
  EQUIPMENT.gear_b_funnel_bits,
  EQUIPMENT.gear_b_dyson_halo,
  // Tactical chips
  EQUIPMENT.gear_t_nanite,
  EQUIPMENT.gear_t_crit,
  EQUIPMENT.gear_t_storm,
  EQUIPMENT.gear_t_oracle,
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
 * Returns null once all 16 gear pieces have been collected.
 */
export function rollWaveGearDrop(
  waveNumber: number,
  ownedIds: readonly string[]
): GearConfig | null {
  const ownedSet = new Set(ownedIds);
  const unowned = EQUIPMENT_LIST.filter((gear) => !ownedSet.has(gear.id));
  if (unowned.length === 0) return null;

  // Wave 10 Overlord Boss (and Endless Boss milestones): guaranteed Legendary if available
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
      epic: 50,
      legendary: 35,
    });
  }

  // Waves 7–9: prioritize Epic
  if (waveNumber >= 7) {
    const unownedEpics = unowned.filter((gear) => gear.rarity === 'epic');
    if (unownedEpics.length > 0 && Math.random() < 0.8) {
      return pickRandom(unownedEpics);
    }
    return pickWeightedFromUnowned(unowned, {
      common: 0,
      rare: 15,
      epic: 65,
      legendary: 20,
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
