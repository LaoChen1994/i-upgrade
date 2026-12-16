// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// 32 Roguelike Upgrade Cards + 4 Elemental/Tactical Synergy Evolutions
// ============================================================================

import type {
  SynergyBonus,
  SynergyId,
  UpgradeConfig,
  UpgradeId,
  UpgradeRarity,
} from './types';

export const RARITY_WEIGHTS: Record<UpgradeRarity, number> = {
  common: 52,
  rare: 30,
  epic: 13,
  legendary: 5,
};

export const RARITY_COLORS: Record<UpgradeRarity, string> = {
  common: '#94a3b8',
  rare: '#38bdf8',
  epic: '#c084fc',
  legendary: '#f59e0b',
};

export const RARITY_LABELS: Record<UpgradeRarity, string> = {
  common: '普通',
  rare: '精良',
  epic: '史诗',
  legendary: '传说',
};

export const UPGRADES: Record<UpgradeId, UpgradeConfig> = {
  // ==========================================================================
  // WEAPON TRACK (8 Cards)
  // ==========================================================================
  high_velocity_slugs: {
    id: 'high_velocity_slugs',
    name: '穿甲重弹',
    callsign: 'HV-SLUGS',
    rarity: 'common',
    tag: 'weapon',
    synergySet: 'ark_aegis',
    maxStacks: 4,
    description: '主武器伤害 +18% · 暴击率 +5%',
    flavorText: '最实在的加伤卡，枪枪更痛。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'player_damage', mode: 'multiply', value: 0.18 },
      { stat: 'player_crit_chance', mode: 'add', value: 0.05 },
    ],
  },

  cryo_tipped_rounds: {
    id: 'cryo_tipped_rounds',
    name: '冰冻子弹',
    callsign: 'CRYO-ROUNDS',
    rarity: 'common',
    tag: 'weapon',
    synergySet: 'cryo_shatter',
    maxStacks: 3,
    description: '子弹减速敌人 20%（2秒）· 打减速怪伤害 +18%',
    flavorText: '边打边减速，风筝怪轻松很多。',
    accentColor: '#22d3ee',
    effects: [
      { stat: 'chill_bonus_damage', mode: 'add', value: 0.18 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_chill' },
    ],
  },

  incendiary_cores: {
    id: 'incendiary_cores',
    name: '燃烧子弹',
    callsign: 'THERMITE-CORE',
    rarity: 'common',
    tag: 'weapon',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '子弹点燃敌人（3秒）· 全局灼烧伤害 +20/秒',
    flavorText: '命中就着火，打肉怪持续掉血。',
    accentColor: '#fb923c',
    effects: [
      { stat: 'burn_dps', mode: 'flat', value: 20 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_burn' },
    ],
  },

  arc_capacitor: {
    id: 'arc_capacitor',
    name: '弹跳闪电弹',
    callsign: 'ARC-CAP',
    rarity: 'rare',
    tag: 'weapon',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '主武器 20% 概率触发闪电链 · 闪电伤害 +25',
    flavorText: '打一只电一片，清小怪很爽。',
    accentColor: '#a855f7',
    effects: [
      { stat: 'chain_lightning_chance', mode: 'add', value: 0.2 },
      { stat: 'chain_lightning_damage', mode: 'flat', value: 25 },
    ],
  },

  rail_piercer: {
    id: 'rail_piercer',
    name: '穿透枪管',
    callsign: 'RAIL-PIERCER',
    rarity: 'rare',
    tag: 'weapon',
    synergySet: 'cryo_shatter',
    maxStacks: 2,
    description: '子弹多穿透 2 个怪 · 主武器伤害 +12%',
    flavorText: '一枪串糖葫芦，专克成排怪群。',
    accentColor: '#38bdf8',
    effects: [
      { stat: 'player_pierce', mode: 'flat', value: 2 },
      { stat: 'player_damage', mode: 'multiply', value: 0.12 },
    ],
  },

  executioner_optics: {
    id: 'executioner_optics',
    name: '暴击瞄准镜',
    callsign: 'EXEC-OPTICS',
    rarity: 'rare',
    tag: 'weapon',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '暴击率 +12% · 暴击伤害 +45%',
    flavorText: '黄字暴击疯狂跳，秒精英和 Boss 神器。',
    accentColor: '#f97316',
    effects: [
      { stat: 'player_crit_chance', mode: 'add', value: 0.12 },
      { stat: 'player_crit_mult', mode: 'add', value: 0.45 },
    ],
  },

  twin_chamber: {
    id: 'twin_chamber',
    name: '多重射击',
    callsign: 'TWIN-CHAMBER',
    rarity: 'epic',
    tag: 'weapon',
    synergySet: 'stormfront',
    maxStacks: 2,
    description: '每次多射 1 发子弹（射速 -8%）',
    flavorText: '弹幕直接翻倍，贴脸输出拉满。',
    accentColor: '#c084fc',
    effects: [
      { stat: 'player_multishot', mode: 'flat', value: 1 },
      { stat: 'player_fire_rate', mode: 'multiply', value: -0.08 },
    ],
  },

  orbital_singularity: {
    id: 'orbital_singularity',
    name: '黑洞轨道炮',
    callsign: 'ORBITAL-NOVA',
    rarity: 'legendary',
    tag: 'weapon',
    synergySet: 'scorched_earth',
    maxStacks: 1,
    description: '轨道打击(Q)伤害 +55% · 范围 +2.5米 · 冷却 -20% · 聚怪',
    flavorText: '先把怪吸到中间再一发全炸飞。',
    accentColor: '#f59e0b',
    effects: [
      { stat: 'orbital_damage', mode: 'multiply', value: 0.55 },
      { stat: 'orbital_radius', mode: 'flat', value: 2.5 },
      { stat: 'orbital_cooldown', mode: 'multiply', value: -0.2 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'orbital_vortex_pull' },
    ],
  },

  // ==========================================================================
  // TOWER TRACK (8 Cards)
  // ==========================================================================
  rapid_servos: {
    id: 'rapid_servos',
    name: '炮塔加速',
    callsign: 'RAPID-SERVOS',
    rarity: 'common',
    tag: 'tower',
    synergySet: 'stormfront',
    maxStacks: 4,
    description: '所有炮塔射速 +16%',
    flavorText: '简单粗暴，全图炮塔开火更快。',
    accentColor: '#94a3b8',
    effects: [{ stat: 'tower_fire_rate', mode: 'multiply', value: 0.16 }],
  },

  extended_barrels: {
    id: 'extended_barrels',
    name: '加长炮管',
    callsign: 'LONG-BARREL',
    rarity: 'common',
    tag: 'tower',
    synergySet: 'ark_aegis',
    maxStacks: 3,
    description: '所有炮塔射程 +18% · 炮塔伤害 +10%',
    flavorText: '打得更远更痛，怪还没靠近就先挨打。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'tower_range', mode: 'multiply', value: 0.18 },
      { stat: 'tower_damage', mode: 'multiply', value: 0.1 },
    ],
  },

  reactive_thorns: {
    id: 'reactive_thorns',
    name: '带刺反伤墙',
    callsign: 'THORN-GRID',
    rarity: 'common',
    tag: 'tower',
    synergySet: 'ark_aegis',
    maxStacks: 3,
    description: '城墙反伤 +35 · 所有建筑血量 +20%',
    flavorText: '怪撞城墙自己先掉血，前排更耐扛。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'wall_thorns', mode: 'flat', value: 35, towerFilter: 'alloy_wall' },
      { stat: 'tower_max_hp', mode: 'multiply', value: 0.2 },
    ],
  },

  thermobaric_shells: {
    id: 'thermobaric_shells',
    name: '大范围炮弹',
    callsign: 'THERMOBARIC',
    rarity: 'rare',
    tag: 'tower',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '迫击炮爆炸范围 +1.4米 · 所有炮塔伤害 +14%',
    flavorText: '一炮轰倒一大片，群攻清场利器。',
    accentColor: '#fb923c',
    effects: [
      { stat: 'tower_splash_radius', mode: 'flat', value: 1.4, towerFilter: 'plasma_mortar' },
      { stat: 'tower_damage', mode: 'multiply', value: 0.14 },
    ],
  },

  tesla_superconductor: {
    id: 'tesla_superconductor',
    name: '多跳电塔',
    callsign: 'SUPER-COIL',
    rarity: 'rare',
    tag: 'tower',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '电弧塔多弹射 2 个怪 · 所有炮塔射速 +10%',
    flavorText: '电塔一下串电更多怪，清群怪超快。',
    accentColor: '#a855f7',
    effects: [
      { stat: 'tower_chain_count', mode: 'flat', value: 2, towerFilter: 'arc_tesla' },
      { stat: 'tower_fire_rate', mode: 'multiply', value: 0.1 },
    ],
  },

  permafrost_emitters: {
    id: 'permafrost_emitters',
    name: '强力冰塔',
    callsign: 'PERMAFROST',
    rarity: 'rare',
    tag: 'tower',
    synergySet: 'cryo_shatter',
    maxStacks: 3,
    description: '冰冻塔减速 +15% · 全队打减速怪伤害 +18%',
    flavorText: '让怪慢成龟速，方便炮塔集火点杀。',
    accentColor: '#22d3ee',
    effects: [
      { stat: 'tower_slow_power', mode: 'add', value: 0.15, towerFilter: 'cryo_pylon' },
      { stat: 'chill_bonus_damage', mode: 'add', value: 0.18 },
    ],
  },

  autonomous_nanites: {
    id: 'autonomous_nanites',
    name: '建筑自动回血',
    callsign: 'AUTO-NANITES',
    rarity: 'epic',
    tag: 'tower',
    synergySet: 'ark_aegis',
    maxStacks: 2,
    description: '建筑血量 +25% · 超频(E)效果 +25% · 建筑脱战自动修血',
    flavorText: '省下大量修塔废料，防线越打越稳。',
    accentColor: '#c084fc',
    effects: [
      { stat: 'tower_max_hp', mode: 'multiply', value: 0.25 },
      { stat: 'overclock_power', mode: 'multiply', value: 0.25 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'towers_passive_regen' },
    ],
  },

  prism_overdrive: {
    id: 'prism_overdrive',
    name: '全塔雷电超载',
    callsign: 'PRISM-MATRIX',
    rarity: 'legendary',
    tag: 'tower',
    synergySet: 'stormfront',
    maxStacks: 1,
    description: '所有炮塔伤害 +30% · 射速 +22% · 攻击 15% 带闪电链',
    flavorText: '所有炮塔一起放电，瞬间把怪电成渣。',
    accentColor: '#f59e0b',
    effects: [
      { stat: 'tower_damage', mode: 'multiply', value: 0.3 },
      { stat: 'tower_fire_rate', mode: 'multiply', value: 0.22 },
      { stat: 'chain_lightning_chance', mode: 'add', value: 0.15 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'towers_trigger_arc' },
    ],
  },

  // ==========================================================================
  // ECONOMY TRACK (8 Cards)
  // ==========================================================================
  magnetic_harvester: {
    id: 'magnetic_harvester',
    name: '大范围吸铁石',
    callsign: 'MAG-HARVEST',
    rarity: 'common',
    tag: 'economy',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '吸资源范围 +4.5米 · 移速 +6%',
    flavorText: '路过就能吸光满地废料、晶核和经验。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'player_pickup_radius', mode: 'flat', value: 4.5 },
      { stat: 'player_move_speed', mode: 'multiply', value: 0.06 },
    ],
  },

  scrap_reclamation: {
    id: 'scrap_reclamation',
    name: '废料暴涨',
    callsign: 'SCRAP-SMELT',
    rarity: 'common',
    tag: 'economy',
    synergySet: 'scorched_earth',
    maxStacks: 4,
    description: '所有途径废料(造塔钱) +22%',
    flavorText: '钱来得更快，早早铺满一圈炮塔。',
    accentColor: '#94a3b8',
    effects: [{ stat: 'scrap_gain', mode: 'multiply', value: 0.22 }],
  },

  crystal_resonance: {
    id: 'crystal_resonance',
    name: '晶核暴涨',
    callsign: 'CRYSTAL-SYNC',
    rarity: 'common',
    tag: 'economy',
    synergySet: 'cryo_shatter',
    maxStacks: 3,
    description: '所有途径晶核 +25%',
    flavorText: '高级塔和升级不再缺晶核。',
    accentColor: '#94a3b8',
    effects: [{ stat: 'crystal_gain', mode: 'multiply', value: 0.25 }],
  },

  combat_telemetry: {
    id: 'combat_telemetry',
    name: '快速升级',
    callsign: 'TELEMETRY',
    rarity: 'common',
    tag: 'economy',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '经验获取 +28% · 主武器射速 +8%',
    flavorText: '升级更快，多拿几张强力强化卡。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'xp_gain', mode: 'multiply', value: 0.28 },
      { stat: 'player_fire_rate', mode: 'multiply', value: 0.08 },
    ],
  },

  modular_fabrication: {
    id: 'modular_fabrication',
    name: '造塔打折',
    callsign: 'MOD-FAB',
    rarity: 'rare',
    tag: 'economy',
    synergySet: 'ark_aegis',
    maxStacks: 2,
    description: '造塔与升级花费 -15%',
    flavorText: '废料和晶核全都省，塔海流最爱。',
    accentColor: '#38bdf8',
    effects: [{ stat: 'tower_cost_discount', mode: 'add', value: 0.15 }],
  },

  solar_overcharge: {
    id: 'solar_overcharge',
    name: '发电塔加产',
    callsign: 'SOLAR-AMP',
    rarity: 'rare',
    tag: 'economy',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '太阳能塔产钱 +35% · 炮塔射速 +8%',
    flavorText: '种田流必选，一边赚钱一边加攻速。',
    accentColor: '#facc15',
    effects: [
      { stat: 'solar_income', mode: 'multiply', value: 0.35 },
      { stat: 'tower_fire_rate', mode: 'multiply', value: 0.08 },
    ],
  },

  bounty_protocol: {
    id: 'bounty_protocol',
    name: '战利品暴击',
    callsign: 'BOUNTY-CHIP',
    rarity: 'epic',
    tag: 'economy',
    synergySet: 'cryo_shatter',
    maxStacks: 2,
    description: '废料 +18% · 晶核 +18% · 主武器暴击率 +8%',
    flavorText: '打怪又赚钱又加暴击，越打越富。',
    accentColor: '#c084fc',
    effects: [
      { stat: 'scrap_gain', mode: 'multiply', value: 0.18 },
      { stat: 'crystal_gain', mode: 'multiply', value: 0.18 },
      { stat: 'player_crit_chance', mode: 'add', value: 0.08 },
    ],
  },

  quantum_printer: {
    id: 'quantum_printer',
    name: '印钞打印机',
    callsign: 'QUANTUM-FAB',
    rarity: 'legendary',
    tag: 'economy',
    synergySet: 'ark_aegis',
    maxStacks: 1,
    description: '造塔便宜 20% · 废料/晶核 +25% · 立刻送 120 废料 + 25 晶核',
    flavorText: '拿了直接财务自由，当场起一堆高级塔。',
    accentColor: '#f59e0b',
    effects: [
      { stat: 'tower_cost_discount', mode: 'add', value: 0.2 },
      { stat: 'scrap_gain', mode: 'multiply', value: 0.25 },
      { stat: 'crystal_gain', mode: 'multiply', value: 0.25 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'grant_instant_supply_drop' },
    ],
  },

  // ==========================================================================
  // SURVIVAL TRACK (8 Cards)
  // ==========================================================================
  kevlar_exosuit: {
    id: 'kevlar_exosuit',
    name: '加厚护甲',
    callsign: 'EXO-PLATE',
    rarity: 'common',
    tag: 'survival',
    synergySet: 'ark_aegis',
    maxStacks: 4,
    description: '主角血量 +35 · 护盾上限 +25',
    flavorText: '身板更硬，冲出去捡资源不怕暴毙。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'player_max_hp', mode: 'flat', value: 35 },
      { stat: 'player_shield', mode: 'flat', value: 25 },
    ],
  },

  phase_thrusters: {
    id: 'phase_thrusters',
    name: '加速推进器',
    callsign: 'PHASE-JETS',
    rarity: 'common',
    tag: 'survival',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '移速 +14% · 冲刺(Space)冷却 -20%',
    flavorText: '跑图捡矿、躲 Boss 大招都丝滑得多。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'player_move_speed', mode: 'multiply', value: 0.14 },
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.2 },
    ],
  },

  kinetic_barrier: {
    id: 'kinetic_barrier',
    name: '破甲护盾',
    callsign: 'KINETIC-SHIELD',
    rarity: 'rare',
    tag: 'survival',
    synergySet: 'cryo_shatter',
    maxStacks: 3,
    description: '护盾上限 +50 · 所有攻击无视 10% 护甲',
    flavorText: '自己更肉的同时，打重甲怪也更痛。',
    accentColor: '#38bdf8',
    effects: [
      { stat: 'player_shield', mode: 'flat', value: 50 },
      { stat: 'armor_shred', mode: 'add', value: 0.1 },
    ],
  },

  siphon_matrix: {
    id: 'siphon_matrix',
    name: '击杀回血',
    callsign: 'SIPHON-CORE',
    rarity: 'rare',
    tag: 'survival',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '每杀 1 个怪回 4 血 · 全局灼烧伤害 +12/秒',
    flavorText: '只要一直在清怪，血条就掉不下去。',
    accentColor: '#fb923c',
    effects: [
      { stat: 'lifesteal_on_kill', mode: 'flat', value: 4 },
      { stat: 'burn_dps', mode: 'flat', value: 12 },
    ],
  },

  beacon_reinforcement: {
    id: 'beacon_reinforcement',
    name: '基地加固',
    callsign: 'ARK-DOME',
    rarity: 'epic',
    tag: 'survival',
    synergySet: 'ark_aegis',
    maxStacks: 2,
    description: '基地核心血量 +250 · 每波结束额外回 6% 血',
    flavorText: '基地更耐打，还能每波自动回血。',
    accentColor: '#c084fc',
    effects: [
      { stat: 'beacon_max_hp', mode: 'flat', value: 250 },
      { stat: 'beacon_regen', mode: 'add', value: 0.06 },
    ],
  },

  cryo_vent_dash: {
    id: 'cryo_vent_dash',
    name: '冰爆冲刺',
    callsign: 'FROST-VENT',
    rarity: 'epic',
    tag: 'survival',
    synergySet: 'cryo_shatter',
    maxStacks: 2,
    description: '冲刺冷却 -22% · 起跳冻住4.5米内敌人 · 打减速怪伤害 +15%',
    flavorText: '被围攻时按空格一溜，顺手冻住全圈追兵。',
    accentColor: '#22d3ee',
    effects: [
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.22 },
      { stat: 'chill_bonus_damage', mode: 'add', value: 0.15 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'dash_frost_nova' },
    ],
  },

  emergency_overclock: {
    id: 'emergency_overclock',
    name: '技能减冷却',
    callsign: 'OVERCLOCK-EX',
    rarity: 'epic',
    tag: 'survival',
    synergySet: 'scorched_earth',
    maxStacks: 2,
    description: '超频(E)冷却 -25% 且效果 +30% · 轨道打击(Q)冷却 -15%',
    flavorText: '回血加速和大招都放得更勤快。',
    accentColor: '#f97316',
    effects: [
      { stat: 'overclock_cooldown', mode: 'multiply', value: -0.25 },
      { stat: 'overclock_power', mode: 'multiply', value: 0.3 },
      { stat: 'orbital_cooldown', mode: 'multiply', value: -0.15 },
    ],
  },

  phoenix_protocol: {
    id: 'phoenix_protocol',
    name: '不死复活甲',
    callsign: 'PHOENIX-ZERO',
    rarity: 'legendary',
    tag: 'survival',
    synergySet: 'cryo_shatter',
    maxStacks: 1,
    description: '主角血量 +60 · 基地血量 +200 · 首次阵亡满血复活并冻结14米内敌人3秒',
    flavorText: '多一条命兜底，残血翻盘就靠它。',
    accentColor: '#f59e0b',
    effects: [
      { stat: 'player_max_hp', mode: 'flat', value: 60 },
      { stat: 'beacon_max_hp', mode: 'flat', value: 200 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'phoenix_revive_charge' },
    ],
  },
};

export const UPGRADE_LIST: readonly UpgradeConfig[] = Object.values(UPGRADES);

// ============================================================================
// 4 SYNERGY TRACKS & LEGENDARY EVOLUTIONS (2-Piece & 4-Piece Thresholds)
// ============================================================================

export const SYNERGY_BONUSES: Record<SynergyId, SynergyBonus> = {
  stormfront: {
    id: 'stormfront',
    name: '雷电连锁',
    callsign: 'STORMFRONT',
    accentColor: '#a855f7',
    iconGlyph: '⚡',
    summary: '高射速 + 弹跳闪电，专清大片小怪和快跑怪。',
    tiers: [
      {
        requiredCount: 2,
        tierName: '2件 · 闪电加速',
        description: '主角和炮塔射速 +12% · 攻击 15% 带 35 伤害闪电链',
        effects: [
          { stat: 'player_fire_rate', mode: 'multiply', value: 0.12 },
          { stat: 'tower_fire_rate', mode: 'multiply', value: 0.12 },
          { stat: 'chain_lightning_chance', mode: 'add', value: 0.15 },
          { stat: 'chain_lightning_damage', mode: 'flat', value: 35 },
        ],
      },
      {
        requiredCount: 4,
        tierName: '4件觉醒 · 满屏落雷',
        description: '闪电多跳 3 次且伤害 +40% · 每开 5 枪劈一道 120 伤范围天雷',
        effects: [
          { stat: 'tower_chain_count', mode: 'flat', value: 3 },
          { stat: 'chain_lightning_damage', mode: 'multiply', value: 0.4 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'synergy_stormfront_evo' },
        ],
      },
    ],
  },

  cryo_shatter: {
    id: 'cryo_shatter',
    name: '冰冻暴击',
    callsign: 'CRYO SHATTER',
    accentColor: '#22d3ee',
    iconGlyph: '❄',
    summary: '减速控场 + 冰冻增伤，打死怪还会连环冰爆。',
    tiers: [
      {
        requiredCount: 2,
        tierName: '2件 · 冰霜易伤',
        description: '打减速怪伤害 +22% · 主角子弹自带 20% 减速',
        effects: [
          { stat: 'chill_bonus_damage', mode: 'add', value: 0.22 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_chill' },
        ],
      },
      {
        requiredCount: 4,
        tierName: '4件觉醒 · 连环冰爆',
        description: '打减速怪再 +20% 伤 · 杀减速/冰冻怪引爆 4.5米 冰爆（95伤 + 冻1.2秒）',
        effects: [
          { stat: 'chill_bonus_damage', mode: 'add', value: 0.2 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'synergy_cryo_shatter_evo' },
        ],
      },
    ],
  },

  scorched_earth: {
    id: 'scorched_earth',
    name: '烈焰轰炸',
    callsign: 'SCORCHED EARTH',
    accentColor: '#fb923c',
    iconGlyph: '🔥',
    summary: '持续火烧 + 破甲 + 猛砸轨道炮，专融肉怪和 Boss。',
    tiers: [
      {
        requiredCount: 2,
        tierName: '2件 · 烈焰破甲',
        description: '灼烧 +28/秒 · 无视 15% 护甲 · 爆炸留火海持续烧怪',
        effects: [
          { stat: 'burn_dps', mode: 'flat', value: 28 },
          { stat: 'armor_shred', mode: 'add', value: 0.15 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'explosions_leave_napalm' },
        ],
      },
      {
        requiredCount: 4,
        tierName: '4件觉醒 · 火海连炸',
        description: '火烧可叠 3 层并传染 · 轨道打击(Q)冷却 -30%、伤害 +25% 且多炸 2 颗子母弹',
        effects: [
          { stat: 'orbital_cooldown', mode: 'multiply', value: -0.3 },
          { stat: 'orbital_damage', mode: 'multiply', value: 0.25 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'synergy_scorched_earth_evo' },
        ],
      },
    ],
  },

  ark_aegis: {
    id: 'ark_aegis',
    name: '钢铁防线',
    callsign: 'ARK AEGIS',
    accentColor: '#facc15',
    iconGlyph: '🛡',
    summary: '超硬堡垒 + 护盾增伤 + 捡钱回血，稳扎稳打推平怪潮。',
    tiers: [
      {
        requiredCount: 2,
        tierName: '2件 · 铜墙铁壁',
        description: '建筑血量 +20% · 基地每波多回 12% 血 · 捡废料主角回 4 血',
        effects: [
          { stat: 'tower_max_hp', mode: 'multiply', value: 0.2 },
          { stat: 'beacon_regen', mode: 'add', value: 0.12 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'scrap_heals_player' },
        ],
      },
      {
        requiredCount: 4,
        tierName: '4件觉醒 · 不灭神盾',
        description: '基地每 10 秒给附近炮塔和主角套 120 护盾 · 全队伤害 +25%',
        effects: [
          { stat: 'tower_damage', mode: 'multiply', value: 0.25 },
          { stat: 'player_damage', mode: 'multiply', value: 0.25 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'synergy_ark_aegis_evo' },
        ],
      },
    ],
  },
};

export const SYNERGY_LIST: readonly SynergyBonus[] = [
  SYNERGY_BONUSES.stormfront,
  SYNERGY_BONUSES.cryo_shatter,
  SYNERGY_BONUSES.scorched_earth,
  SYNERGY_BONUSES.ark_aegis,
];
