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
  common: '常规',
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
    name: '钨芯穿甲弹',
    callsign: 'HV-SLUGS',
    rarity: 'common',
    tag: 'weapon',
    synergySet: 'ark_aegis',
    maxStacks: 4,
    description: '主武器伤害 +18%，暴击率 +5%。',
    flavorText: '旧时代轨道空降兵的制式弹药，能轻松凿穿外星甲壳。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'player_damage', mode: 'multiply', value: 0.18 },
      { stat: 'player_crit_chance', mode: 'add', value: 0.05 },
    ],
  },

  cryo_tipped_rounds: {
    id: 'cryo_tipped_rounds',
    name: '液氮凝霜弹芯',
    callsign: 'CRYO-ROUNDS',
    rarity: 'common',
    tag: 'weapon',
    synergySet: 'cryo_shatter',
    maxStacks: 3,
    description: '主武器命中附带20%冰缓（2秒），对受寒敌人伤害额外 +18%。',
    flavorText: '每次扣动扳机，都在废土热风中撕开一道霜痕。',
    accentColor: '#22d3ee',
    effects: [
      { stat: 'chill_bonus_damage', mode: 'add', value: 0.18 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_chill' },
    ],
  },

  incendiary_cores: {
    id: 'incendiary_cores',
    name: '铝热焚烧弹头',
    callsign: 'THERMITE-CORE',
    rarity: 'common',
    tag: 'weapon',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '主武器点燃目标造成每秒 20 点灼烧伤害（持续3秒），全局灼烧伤害 +20。',
    flavorText: '余烬不灭，异星血肉亦将化作焦炭。',
    accentColor: '#fb923c',
    effects: [
      { stat: 'burn_dps', mode: 'flat', value: 20 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_burn' },
    ],
  },

  arc_capacitor: {
    id: 'arc_capacitor',
    name: '微型电弧电容',
    callsign: 'ARC-CAP',
    rarity: 'rare',
    tag: 'weapon',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '主武器命中时有 20% 概率触发连锁闪电，造成 25 点弹射电击伤害。',
    flavorText: '从坠毁无人机残骸中拆下的高压蓄能模块。',
    accentColor: '#a855f7',
    effects: [
      { stat: 'chain_lightning_chance', mode: 'add', value: 0.2 },
      { stat: 'chain_lightning_damage', mode: 'flat', value: 25 },
    ],
  },

  rail_piercer: {
    id: 'rail_piercer',
    name: '磁轨贯通枪管',
    callsign: 'RAIL-PIERCER',
    rarity: 'rare',
    tag: 'weapon',
    synergySet: 'cryo_shatter',
    maxStacks: 2,
    description: '主武器弹丸穿透数量 +2，主武器基础伤害 +12%。',
    flavorText: '一发入魂，顺便解决它身后的整个虫群纵队。',
    accentColor: '#38bdf8',
    effects: [
      { stat: 'player_pierce', mode: 'flat', value: 2 },
      { stat: 'player_damage', mode: 'multiply', value: 0.12 },
    ],
  },

  executioner_optics: {
    id: 'executioner_optics',
    name: '处决者火控镜',
    callsign: 'EXEC-OPTICS',
    rarity: 'rare',
    tag: 'weapon',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '暴击率 +12%，暴击伤害倍率 +45%。',
    flavorText: 'A.R.I.A. 实时标注异星神经节，枪枪直击要害。',
    accentColor: '#f97316',
    effects: [
      { stat: 'player_crit_chance', mode: 'add', value: 0.12 },
      { stat: 'player_crit_mult', mode: 'add', value: 0.45 },
    ],
  },

  twin_chamber: {
    id: 'twin_chamber',
    name: '双联并联弹膛',
    callsign: 'TWIN-CHAMBER',
    rarity: 'epic',
    tag: 'weapon',
    synergySet: 'stormfront',
    maxStacks: 2,
    description: '每次射击额外发射 +1 发扇形脉冲弹（射速小幅 -8%）。',
    flavorText: '火力不足恐惧症的终极解药。',
    accentColor: '#c084fc',
    effects: [
      { stat: 'player_multishot', mode: 'flat', value: 1 },
      { stat: 'player_fire_rate', mode: 'multiply', value: -0.08 },
    ],
  },

  orbital_singularity: {
    id: 'orbital_singularity',
    name: '轨道奇点裂变',
    callsign: 'ORBITAL-NOVA',
    rarity: 'legendary',
    tag: 'weapon',
    synergySet: 'scorched_earth',
    maxStacks: 1,
    description: '「轨道打击(Q)」伤害 +55%、爆炸半径 +2.5米、冷却时间 -20%，并向中心牵引敌人。',
    flavorText: '近地轨道上残存的最后一门重型质子炮，此刻听候调遣。',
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
    name: '高速伺服马达',
    callsign: 'RAPID-SERVOS',
    rarity: 'common',
    tag: 'tower',
    synergySet: 'stormfront',
    maxStacks: 4,
    description: '所有防御炮塔射击速度 +16%。',
    flavorText: '润滑剂见底？用以太冷凝液替代，转得更快。',
    accentColor: '#94a3b8',
    effects: [{ stat: 'tower_fire_rate', mode: 'multiply', value: 0.16 }],
  },

  extended_barrels: {
    id: 'extended_barrels',
    name: '精密延展炮管',
    callsign: 'LONG-BARREL',
    rarity: 'common',
    tag: 'tower',
    synergySet: 'ark_aegis',
    maxStacks: 3,
    description: '所有防御塔射程 +18%，防御塔基础伤害 +10%。',
    flavorText: '在它们嗅到信标热量之前，先让它们尝尝弹雨。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'tower_range', mode: 'multiply', value: 0.18 },
      { stat: 'tower_damage', mode: 'multiply', value: 0.1 },
    ],
  },

  reactive_thorns: {
    id: 'reactive_thorns',
    name: '高压反伤电网',
    callsign: 'THORN-GRID',
    rarity: 'common',
    tag: 'tower',
    synergySet: 'ark_aegis',
    maxStacks: 3,
    description: '钛合金壁垒反伤 +35 点，全部建筑最大耐久 +20%。',
    flavorText: '每一下撞击都会让掘进兽付出等价的血肉代价。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'wall_thorns', mode: 'flat', value: 35, towerFilter: 'alloy_wall' },
      { stat: 'tower_max_hp', mode: 'multiply', value: 0.2 },
    ],
  },

  thermobaric_shells: {
    id: 'thermobaric_shells',
    name: '温压爆裂装药',
    callsign: 'THERMOBARIC',
    rarity: 'rare',
    tag: 'tower',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '等离子迫击炮溅射半径 +1.4米，全部炮塔伤害 +14%。',
    flavorText: '抽干冲击波内的最后一丝氧气，让整片虫群瞬间汽化。',
    accentColor: '#fb923c',
    effects: [
      { stat: 'tower_splash_radius', mode: 'flat', value: 1.4, towerFilter: 'plasma_mortar' },
      { stat: 'tower_damage', mode: 'multiply', value: 0.14 },
    ],
  },

  tesla_superconductor: {
    id: 'tesla_superconductor',
    name: '超导线圈矩阵',
    callsign: 'SUPER-COIL',
    rarity: 'rare',
    tag: 'tower',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '电弧特斯拉塔连锁弹射次数 +2，全部炮塔射速 +10%。',
    flavorText: '零电阻回环，令电弧如活物般在敌阵中疯狂蔓延。',
    accentColor: '#a855f7',
    effects: [
      { stat: 'tower_chain_count', mode: 'flat', value: 2, towerFilter: 'arc_tesla' },
      { stat: 'tower_fire_rate', mode: 'multiply', value: 0.1 },
    ],
  },

  permafrost_emitters: {
    id: 'permafrost_emitters',
    name: '永冻辐射阵列',
    callsign: 'PERMAFROST',
    rarity: 'rare',
    tag: 'tower',
    synergySet: 'cryo_shatter',
    maxStacks: 3,
    description: '极寒滞缓塔减速强度 +15%，全局对受寒敌人伤害 +18%。',
    flavorText: '把盛夏废土瞬间拉回冰河世纪。',
    accentColor: '#22d3ee',
    effects: [
      { stat: 'tower_slow_power', mode: 'add', value: 0.15, towerFilter: 'cryo_pylon' },
      { stat: 'chill_bonus_damage', mode: 'add', value: 0.18 },
    ],
  },

  autonomous_nanites: {
    id: 'autonomous_nanites',
    name: '自主纳米维修群',
    callsign: 'AUTO-NANITES',
    rarity: 'epic',
    tag: 'tower',
    synergySet: 'ark_aegis',
    maxStacks: 2,
    description: '全部建筑最大耐久 +25%，超频脉冲(E)治疗与射速加成 +25%，建筑脱战自动慢速自愈。',
    flavorText: '数百万微型机械虫在钢铁表面爬行，连夜焊合每一道撕裂伤。',
    accentColor: '#c084fc',
    effects: [
      { stat: 'tower_max_hp', mode: 'multiply', value: 0.25 },
      { stat: 'overclock_power', mode: 'multiply', value: 0.25 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'towers_passive_regen' },
    ],
  },

  prism_overdrive: {
    id: 'prism_overdrive',
    name: '棱镜超载矩阵',
    callsign: 'PRISM-MATRIX',
    rarity: 'legendary',
    tag: 'tower',
    synergySet: 'stormfront',
    maxStacks: 1,
    description: '全部防御塔伤害 +30%、射速 +22%，且所有炮塔攻击均有 15% 概率迸发连锁电弧。',
    flavorText: '将方舟信标的冗余能量直接并入火控网，整座前哨瞬间化身雷光炼狱。',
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
    name: '广域磁力吸盘',
    callsign: 'MAG-HARVEST',
    rarity: 'common',
    tag: 'economy',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '资源与经验拾取半径 +4.5米，移动速度 +6%。',
    flavorText: '战场上的每一颗螺丝，都可能是下一座哨戒炮的基石。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'player_pickup_radius', mode: 'flat', value: 4.5 },
      { stat: 'player_move_speed', mode: 'multiply', value: 0.06 },
    ],
  },

  scrap_reclamation: {
    id: 'scrap_reclamation',
    name: '熔炉废料回收',
    callsign: 'SCRAP-SMELT',
    rarity: 'common',
    tag: 'economy',
    synergySet: 'scorched_earth',
    maxStacks: 4,
    description: '所有途径获取的废金属 +22%。',
    flavorText: '高温气化异星外骨骼中的杂质，只留下纯粹的军用合金。',
    accentColor: '#94a3b8',
    effects: [{ stat: 'scrap_gain', mode: 'multiply', value: 0.22 }],
  },

  crystal_resonance: {
    id: 'crystal_resonance',
    name: '晶核谐振开采',
    callsign: 'CRYSTAL-SYNC',
    rarity: 'common',
    tag: 'economy',
    synergySet: 'cryo_shatter',
    maxStacks: 3,
    description: '所有途径获取的以太晶核 +25%。',
    flavorText: '以特定频率轻敲陨坑晶簇，让整块高纯晶体完好剥落。',
    accentColor: '#94a3b8',
    effects: [{ stat: 'crystal_gain', mode: 'multiply', value: 0.25 }],
  },

  combat_telemetry: {
    id: 'combat_telemetry',
    name: '实战遥测芯片',
    callsign: 'TELEMETRY',
    rarity: 'common',
    tag: 'economy',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '经验值获取效率 +28%，主武器射速 +8%。',
    flavorText: '每一场夜战的数据都在让 A.R.I.A. 的蓝图推演更进一步。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'xp_gain', mode: 'multiply', value: 0.28 },
      { stat: 'player_fire_rate', mode: 'multiply', value: 0.08 },
    ],
  },

  modular_fabrication: {
    id: 'modular_fabrication',
    name: '模块化军工铸造',
    callsign: 'MOD-FAB',
    rarity: 'rare',
    tag: 'economy',
    synergySet: 'ark_aegis',
    maxStacks: 2,
    description: '建造与升级防御塔消耗的废金属和晶核降低 15%。',
    flavorText: '标准化卡槽让前哨能在三十秒内拔地而起。',
    accentColor: '#38bdf8',
    effects: [{ stat: 'tower_cost_discount', mode: 'add', value: 0.15 }],
  },

  solar_overcharge: {
    id: 'solar_overcharge',
    name: '赫利俄斯过载阵列',
    callsign: 'SOLAR-AMP',
    rarity: 'rare',
    tag: 'economy',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '聚能阵列塔资源产量 +35%，其射速增幅光环额外 +8%。',
    flavorText: '即便天空布满灰烬，聚能镜仍能榨干云层后的最后一缕微光。',
    accentColor: '#facc15',
    effects: [
      { stat: 'solar_income', mode: 'multiply', value: 0.35 },
      { stat: 'tower_fire_rate', mode: 'multiply', value: 0.08 },
    ],
  },

  bounty_protocol: {
    id: 'bounty_protocol',
    name: '精英赏金解码器',
    callsign: 'BOUNTY-CHIP',
    rarity: 'epic',
    tag: 'economy',
    synergySet: 'cryo_shatter',
    maxStacks: 2,
    description: '废金属获取 +18%，以太晶核获取 +18%，主武器暴击率 +8%。',
    flavorText: '击杀高阶虚空体时自动截取其生物晶核，战利品成倍溢满。',
    accentColor: '#c084fc',
    effects: [
      { stat: 'scrap_gain', mode: 'multiply', value: 0.18 },
      { stat: 'crystal_gain', mode: 'multiply', value: 0.18 },
      { stat: 'player_crit_chance', mode: 'add', value: 0.08 },
    ],
  },

  quantum_printer: {
    id: 'quantum_printer',
    name: '量子无损打印机',
    callsign: 'QUANTUM-FAB',
    rarity: 'legendary',
    tag: 'economy',
    synergySet: 'ark_aegis',
    maxStacks: 1,
    description: '建塔/升级成本 -20%，废金属与晶核获取各 +25%，立即空投 120废料 + 25晶核。',
    flavorText: '战前仅存三台的原子级物质重组仪——现在它属于曙光前哨。',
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
    name: '碳纤复合外骨骼',
    callsign: 'EXO-PLATE',
    rarity: 'common',
    tag: 'survival',
    synergySet: 'ark_aegis',
    maxStacks: 4,
    description: '回声七号最大生命值 +35，能量护盾上限 +25。',
    flavorText: '多撑三秒，就足够你把弹匣倾泻在利维坦的眼瞳上。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'player_max_hp', mode: 'flat', value: 35 },
      { stat: 'player_shield', mode: 'flat', value: 25 },
    ],
  },

  phase_thrusters: {
    id: 'phase_thrusters',
    name: '矢量喷射推进器',
    callsign: 'PHASE-JETS',
    rarity: 'common',
    tag: 'survival',
    synergySet: 'stormfront',
    maxStacks: 3,
    description: '移动速度 +14%，冲刺(Space)冷却时间 -20%。',
    flavorText: '在废土里跑得比相位猎杀者快，你就是猎人。',
    accentColor: '#94a3b8',
    effects: [
      { stat: 'player_move_speed', mode: 'multiply', value: 0.14 },
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.2 },
    ],
  },

  kinetic_barrier: {
    id: 'kinetic_barrier',
    name: '动能偏折护盾',
    callsign: 'KINETIC-SHIELD',
    rarity: 'rare',
    tag: 'survival',
    synergySet: 'cryo_shatter',
    maxStacks: 3,
    description: '能量护盾上限 +50，所有攻击无视目标 10% 护甲。',
    flavorText: '将外来冲击转化为反震波，把扑面而来的爪牙震得粉碎。',
    accentColor: '#38bdf8',
    effects: [
      { stat: 'player_shield', mode: 'flat', value: 50 },
      { stat: 'armor_shred', mode: 'add', value: 0.1 },
    ],
  },

  siphon_matrix: {
    id: 'siphon_matrix',
    name: '热能虹吸矩阵',
    callsign: 'SIPHON-CORE',
    rarity: 'rare',
    tag: 'survival',
    synergySet: 'scorched_earth',
    maxStacks: 3,
    description: '每击杀一名敌人恢复 4 点生命值，全局灼烧伤害 +12。',
    flavorText: '从异星生物的崩解余温中汲取生物电，维持外骨骼生机。',
    accentColor: '#fb923c',
    effects: [
      { stat: 'lifesteal_on_kill', mode: 'flat', value: 4 },
      { stat: 'burn_dps', mode: 'flat', value: 12 },
    ],
  },

  beacon_reinforcement: {
    id: 'beacon_reinforcement',
    name: '方舟穹顶护盾',
    callsign: 'ARK-DOME',
    rarity: 'epic',
    tag: 'survival',
    synergySet: 'ark_aegis',
    maxStacks: 2,
    description: '方舟信标最大耐久 +250，每波结束额外自动修复 6% 信标耐久。',
    flavorText: '只要信标尚存一丝光亮，地球就还没有沦陷。',
    accentColor: '#c084fc',
    effects: [
      { stat: 'beacon_max_hp', mode: 'flat', value: 250 },
      { stat: 'beacon_regen', mode: 'add', value: 0.06 },
    ],
  },

  cryo_vent_dash: {
    id: 'cryo_vent_dash',
    name: '极寒泄压冲刺',
    callsign: 'FROST-VENT',
    rarity: 'epic',
    tag: 'survival',
    synergySet: 'cryo_shatter',
    maxStacks: 2,
    description: '冲刺冷却 -22%，冲刺起点引爆4.5米寒霜新星冻结追兵，对受寒目标伤害 +15%。',
    flavorText: '让相位猎杀者一头撞进你留下的液氮残影里。',
    accentColor: '#22d3ee',
    effects: [
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.22 },
      { stat: 'chill_bonus_damage', mode: 'add', value: 0.15 },
      { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'dash_frost_nova' },
    ],
  },

  emergency_overclock: {
    id: 'emergency_overclock',
    name: '紧急脉冲超频',
    callsign: 'OVERCLOCK-EX',
    rarity: 'epic',
    tag: 'survival',
    synergySet: 'scorched_earth',
    maxStacks: 2,
    description: '「脉冲超频(E)」冷却 -25%、治疗与射速加成 +30%，「轨道打击(Q)」冷却 -15%。',
    flavorText: '解除散热安全阀——在黎明到来前，所有系统全功率燃烧。',
    accentColor: '#f97316',
    effects: [
      { stat: 'overclock_cooldown', mode: 'multiply', value: -0.25 },
      { stat: 'overclock_power', mode: 'multiply', value: 0.3 },
      { stat: 'orbital_cooldown', mode: 'multiply', value: -0.15 },
    ],
  },

  phoenix_protocol: {
    id: 'phoenix_protocol',
    name: '涅槃协议·零度重生',
    callsign: 'PHOENIX-ZERO',
    rarity: 'legendary',
    tag: 'survival',
    synergySet: 'cryo_shatter',
    maxStacks: 1,
    description: '回声七号最大生命 +60、信标耐久 +200；本局首次受到致命伤时触发零度复苏，满血重生并冻结14米内所有敌人3秒！',
    flavorText: '“生命体征归零——覆写中。回声七号，你还没有获准倒下。”',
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
    name: '雷暴矩阵',
    callsign: 'STORMFRONT',
    accentColor: '#a855f7',
    iconGlyph: '⚡',
    summary: '高频射速与连锁闪电构筑，瞬杀海量虫群与高速猎杀者。',
    tiers: [
      {
        requiredCount: 2,
        tierName: '电离过载 (2/4)',
        description: '主角与全部炮塔射速 +12%，攻击额外获得 15% 概率触发 35 伤害连锁电弧。',
        effects: [
          { stat: 'player_fire_rate', mode: 'multiply', value: 0.12 },
          { stat: 'tower_fire_rate', mode: 'multiply', value: 0.12 },
          { stat: 'chain_lightning_chance', mode: 'add', value: 0.15 },
          { stat: 'chain_lightning_damage', mode: 'flat', value: 35 },
        ],
      },
      {
        requiredCount: 4,
        tierName: '传说进化 · 苍穹雷狱 (4/4)',
        description: '连锁闪电额外弹射 +3 次且伤害 +40%；主角每第5发子弹召唤天雷轰击造成120点范围伤害。',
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
    name: '极寒碎裂',
    callsign: 'CRYO SHATTER',
    accentColor: '#22d3ee',
    iconGlyph: '❄',
    summary: '强力控场与受寒易伤构筑，引爆连环冰爆清场。',
    tiers: [
      {
        requiredCount: 2,
        tierName: '低温脆化 (2/4)',
        description: '所有受寒/减速敌人承受伤害 +22%，主角子弹自动附带20%冰缓。',
        effects: [
          { stat: 'chill_bonus_damage', mode: 'add', value: 0.22 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'player_bullets_chill' },
        ],
      },
      {
        requiredCount: 4,
        tierName: '传说进化 · 绝对零度 (4/4)',
        description: '击杀受寒或冻结的敌人时触发「碎冰新星」：对4.5米内造成95点伤害并冻结1.2秒！',
        effects: [
          { stat: 'chill_bonus_damage', mode: 'add', value: 0.2 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'synergy_cryo_shatter_evo' },
        ],
      },
    ],
  },

  scorched_earth: {
    id: 'scorched_earth',
    name: '焦土焚尽',
    callsign: 'SCORCHED EARTH',
    accentColor: '#fb923c',
    iconGlyph: '🔥',
    summary: '持续灼烧、破甲重炮与高频轨道打击，融化重甲与领主。',
    tiers: [
      {
        requiredCount: 2,
        tierName: '凝固汽油弹幕 (2/4)',
        description: '灼烧伤害 +28/秒，灼烧目标护甲降低 15%，爆破攻击残留烈焰焦土。',
        effects: [
          { stat: 'burn_dps', mode: 'flat', value: 28 },
          { stat: 'armor_shred', mode: 'add', value: 0.15 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'explosions_leave_napalm' },
        ],
      },
      {
        requiredCount: 4,
        tierName: '传说进化 · 轨道焚天 (4/4)',
        description: '灼烧可叠加3层且目标死亡时向周围扩散；轨道打击(Q)冷却 -30% 并追加2枚集束副弹！',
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
    name: '方舟神盾',
    callsign: 'ARK AEGIS',
    accentColor: '#facc15',
    iconGlyph: '🛡',
    summary: '高韧性堡垒、建筑护盾与滚雪球经济，构筑不可逾越的钢铁防线。',
    tiers: [
      {
        requiredCount: 2,
        tierName: '钢铁壁垒 (2/4)',
        description: '全部建筑与方舟信标最大耐久 +20%，每波结束回复12%耐久，拾取废料恢复主角4点生命。',
        effects: [
          { stat: 'tower_max_hp', mode: 'multiply', value: 0.2 },
          { stat: 'beacon_regen', mode: 'add', value: 0.12 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'scrap_heals_player' },
        ],
      },
      {
        requiredCount: 4,
        tierName: '传说进化 · 不灭堡垒 (4/4)',
        description: '方舟信标每10秒释放神盾脉冲，为附近炮塔与主角赋予120点超载护盾，持盾期间伤害 +25%！',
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
