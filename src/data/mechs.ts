// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Playable Mech Roster & 4-Tier Visual / Skill Evolution Definitions
// ============================================================================

import type { UpgradeEffect } from './types';

export type MechId = 'echo7' | 'titan_x' | 'valkyrie_9' | 'solaris_0';

export interface MechEvolutionStage {
  tier: 0 | 1 | 2 | 3;
  minLevel: number;
  title: string;
  visualNote: string;
  skillEvolutionNote: string;
  bonusEffects: readonly UpgradeEffect[];
}

export interface MechConfig {
  id: MechId;
  name: string;
  callsign: string;
  roleTag: string;
  description: string;
  accentColor: string;
  secondaryColor: string;
  qSkillName: string;
  qSkillDesc: string;
  eSkillName: string;
  eSkillDesc: string;
  passiveName: string;
  passiveDesc: string;
  baseStatsEffects: readonly UpgradeEffect[];
  evolutions: readonly [
    MechEvolutionStage,
    MechEvolutionStage,
    MechEvolutionStage,
    MechEvolutionStage,
  ];
}

export function getEvolutionTierForLevel(level: number): 0 | 1 | 2 | 3 {
  if (level >= 10) return 3;
  if (level >= 7) return 2;
  if (level >= 4) return 1;
  return 0;
}

export const MECHS: Record<MechId, MechConfig> = {
  echo7: {
    id: 'echo7',
    name: '回声七号 · 工程先锋',
    callsign: 'ECHO-7',
    roleTag: 'VANGUARD',
    description:
      '方舟计划原初战术工兵机甲，兼顾防线构筑效率、全地形机动与轨道火力协调，适应任何废土战局。',
    accentColor: '#22d3ee',
    secondaryColor: '#f59e0b',
    qSkillName: '天基轨道打击',
    qSkillDesc:
      '呼叫近地轨道离子炮轰击目标区域并点燃焦土。Lv.4 进化：附带 3 发次级集群落雷；Lv.7 进化：落地残留灼热等离子奇点。',
    eSkillName: '脉冲超频',
    eSkillDesc:
      '释放工程超频脉冲，修复周围炮塔与信标并大幅提升炮塔射速。Lv.4 进化：超频范围扩大并瞬充自身护盾。',
    passiveName: '方舟工兵协议',
    passiveDesc: '所有炮塔建造成本 -6%，全局炮塔射程 +5%，拾取磁吸半径 +1m，火力与机动均衡。',
    baseStatsEffects: [
      { stat: 'tower_cost_discount', mode: 'add', value: 0.06 },
      { stat: 'tower_range', mode: 'multiply', value: 0.05 },
      { stat: 'player_pickup_radius', mode: 'flat', value: 1.0 },
    ],
    evolutions: [
      {
        tier: 0,
        minLevel: 1,
        title: '原型工兵甲 · MK-I',
        visualNote: '标准方舟蓝琥珀涂装，配备单联工程背包与轻量肩甲。',
        skillEvolutionNote: '初始构型：标准天基轨道打击与脉冲超频协议。',
        bonusEffects: [],
      },
      {
        tier: 1,
        minLevel: 4,
        title: '精锐工程型 · MK-II',
        visualNote: '展开青金双联稳定翼与强化护肩，核心流光升级。',
        skillEvolutionNote: 'Q 附带 3 发次级集群落雷；E 范围扩大并瞬充自身护盾。',
        bonusEffects: [
          { stat: 'player_damage', mode: 'multiply', value: 0.1 },
          { stat: 'tower_fire_rate', mode: 'multiply', value: 0.08 },
          { stat: 'orbital_radius', mode: 'flat', value: 1.2 },
          { stat: 'overclock_power', mode: 'add', value: 0.2 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'echo7_q_cluster' },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'echo7_e_shield_burst' },
        ],
      },
      {
        tier: 2,
        minLevel: 7,
        title: '方舟统御者 · MK-III',
        visualNote: '背部升起悬浮轨道定位环与双轨脉冲肩炮，全机泛起青焰电弧。',
        skillEvolutionNote: 'Q 轰炸残留灼热等离子奇点，持续灼烧并牵引周围异虫。',
        bonusEffects: [
          { stat: 'player_damage', mode: 'multiply', value: 0.12 },
          { stat: 'orbital_damage', mode: 'multiply', value: 0.25 },
          { stat: 'tower_damage', mode: 'multiply', value: 0.1 },
          { stat: 'player_shield', mode: 'flat', value: 25 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'echo7_q_singularity' },
        ],
      },
      {
        tier: 3,
        minLevel: 10,
        title: '曙光终焉体 · APEX',
        visualNote: '展开苍穹等离子光翼与微型戴森能量环，机体进入终极过载形态。',
        skillEvolutionNote: '巅峰共鸣：主武器穿透 +1，Q/E 冷却 -15%，全防线火力与耐久同步跃升。',
        bonusEffects: [
          { stat: 'player_damage', mode: 'multiply', value: 0.18 },
          { stat: 'player_pierce', mode: 'flat', value: 1 },
          { stat: 'orbital_cooldown', mode: 'multiply', value: -0.15 },
          { stat: 'overclock_cooldown', mode: 'multiply', value: -0.15 },
          { stat: 'tower_damage', mode: 'multiply', value: 0.12 },
          { stat: 'player_max_hp', mode: 'flat', value: 35 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'echo7_apex_overdrive' },
        ],
      },
    ],
  },

  titan_x: {
    id: 'titan_x',
    name: '泰坦十号 · 重装堡垒',
    callsign: 'TITAN-X',
    roleTag: 'JUGGERNAUT',
    description:
      '为前线硬抗巨兽潮而锻造的重型攻城壁垒机甲，牺牲部分机动换取骇人护甲、震荡控场与近卫护盾。',
    accentColor: '#ef4444',
    secondaryColor: '#f97316',
    qSkillName: '震地磁暴重锤',
    qSkillDesc:
      '跃起并以磁暴重锤砸击周身地面，爆发巨额环形震荡并眩晕敌军 1.8 秒。Lv.4 进化：双重熔岩余震波；Lv.7 进化：命中回复护盾并施加破甲。',
    eSkillName: '铁壁能量穹顶',
    eSkillDesc:
      '展开持续 5 秒的炽红保护穹顶，赋予巨额护盾回复并加固修复周围防御塔。Lv.4 进化：激活高压反伤力场电击近身敌军。',
    passiveName: '攻城反应装甲',
    passiveDesc: '最大生命 +50、最大护盾 +35、主武器伤害 +12%，重型负重使移速 -8%。',
    baseStatsEffects: [
      { stat: 'player_max_hp', mode: 'flat', value: 50 },
      { stat: 'player_shield', mode: 'flat', value: 35 },
      { stat: 'player_move_speed', mode: 'multiply', value: -0.08 },
      { stat: 'player_damage', mode: 'multiply', value: 0.12 },
    ],
    evolutions: [
      {
        tier: 0,
        minLevel: 1,
        title: '重装步战型 · MK-I',
        visualNote: '绯红橙焰厚重复合胸甲，搭载双臂液压防盾。',
        skillEvolutionNote: '初始构型：标准震地磁暴重锤与铁壁能量穹顶。',
        bonusEffects: [],
      },
      {
        tier: 1,
        minLevel: 4,
        title: '熔岩攻城型 · MK-II',
        visualNote: '肩部铆接重型熔岩撞角护盾，背部弹出热能散热鳍。',
        skillEvolutionNote: 'Q 释放双重熔岩余震波；E 穹顶附加高压反伤力场电击近身敌军。',
        bonusEffects: [
          { stat: 'player_max_hp', mode: 'flat', value: 35 },
          { stat: 'player_shield', mode: 'flat', value: 25 },
          { stat: 'orbital_damage', mode: 'multiply', value: 0.2 },
          { stat: 'wall_thorns', mode: 'flat', value: 15 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'titan_q_aftershock' },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'titan_e_thorns_field' },
        ],
      },
      {
        tier: 2,
        minLevel: 7,
        title: '赤曜毁灭者 · MK-III',
        visualNote: '背部升起双联热核熔炉，护甲缝隙喷涌炽烈熔金能量流。',
        skillEvolutionNote: 'Q 每次命中敌军立刻回复护盾并大幅击碎目标护甲。',
        bonusEffects: [
          { stat: 'player_damage', mode: 'multiply', value: 0.15 },
          { stat: 'armor_shred', mode: 'add', value: 0.18 },
          { stat: 'player_max_hp', mode: 'flat', value: 45 },
          { stat: 'tower_max_hp', mode: 'multiply', value: 0.15 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'titan_q_siphon_shred' },
        ],
      },
      {
        tier: 3,
        minLevel: 10,
        title: '不朽泰坦 · APEX',
        visualNote: '全身覆以炽金熔核圣铠，双悬浮盾环绕体旋转，如移动要塞降临。',
        skillEvolutionNote: '巅峰共鸣：Q/E 冷却 -18%，灼烧与重装火力拉满，化作不可撼动的战线核心。',
        bonusEffects: [
          { stat: 'player_max_hp', mode: 'flat', value: 60 },
          { stat: 'player_shield', mode: 'flat', value: 50 },
          { stat: 'player_damage', mode: 'multiply', value: 0.18 },
          { stat: 'orbital_cooldown', mode: 'multiply', value: -0.18 },
          { stat: 'overclock_cooldown', mode: 'multiply', value: -0.18 },
          { stat: 'burn_dps', mode: 'flat', value: 25 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'titan_apex_fortress' },
        ],
      },
    ],
  },

  valkyrie_9: {
    id: 'valkyrie_9',
    name: '女武神九号 · 幽灵猎手',
    callsign: 'VALKYRIE-9',
    roleTag: 'PHANTOM',
    description:
      '高速翼装刺杀机甲，拥有极致闪避节奏、高额暴击倾泻与追踪光子刃齐射，擅长穿梭敌群斩首高危目标。',
    accentColor: '#a855f7',
    secondaryColor: '#22d3ee',
    qSkillName: '光子刃风暴',
    qSkillDesc:
      '向最近威胁齐射 10 枚紫青追踪光子矛，高效清剿精英与空军。Lv.4 进化：齐射升至 16 枚并附带穿透；Lv.7 进化：暴击触发连锁电弧。',
    eSkillName: '量子超频幻影',
    eSkillDesc:
      '进入 6 秒量子超速状态：射速 +55%、移速 +30% 并立刻重置冲刺冷却。Lv.4 进化：冲刺在原地留下高爆量子幻影。',
    passiveName: '相位猎杀协议',
    passiveDesc: '移动速度 +22%、冲刺冷却 -28%、暴击率 +14%，轻量机身使最大生命 -15。',
    baseStatsEffects: [
      { stat: 'player_move_speed', mode: 'multiply', value: 0.22 },
      { stat: 'dash_cooldown', mode: 'multiply', value: -0.28 },
      { stat: 'player_crit_chance', mode: 'add', value: 0.14 },
      { stat: 'player_max_hp', mode: 'flat', value: -15 },
    ],
    evolutions: [
      {
        tier: 0,
        minLevel: 1,
        title: '侦察幽灵型 · MK-I',
        visualNote: '修长紫青流线型机身，装配折叠式矢量掠翼。',
        skillEvolutionNote: '初始构型：10 枚追踪光子矛齐射与量子超频加速。',
        bonusEffects: [],
      },
      {
        tier: 1,
        minLevel: 4,
        title: '折翼猎手 · MK-II',
        visualNote: '展开双侧紫晶光子刃翼，推进尾焰切换为高能青紫脉冲。',
        skillEvolutionNote: 'Q 齐射升至 16 枚并附带穿透；E 期间每次冲刺留下高爆量子幻影。',
        bonusEffects: [
          { stat: 'player_fire_rate', mode: 'multiply', value: 0.12 },
          { stat: 'player_crit_chance', mode: 'add', value: 0.06 },
          { stat: 'player_move_speed', mode: 'multiply', value: 0.08 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'valkyrie_q_barrage16' },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'valkyrie_e_decoy_blast' },
        ],
      },
      {
        tier: 2,
        minLevel: 7,
        title: '虚空影舞者 · MK-III',
        visualNote: '六枚悬浮光子浮游翼环绕机体，高速机动时拖曳霓虹相位残影。',
        skillEvolutionNote: 'Q 光子矛与主武器暴击均可触发高压连锁电弧弹射敌群。',
        bonusEffects: [
          { stat: 'player_crit_mult', mode: 'add', value: 0.35 },
          { stat: 'chain_lightning_chance', mode: 'add', value: 0.2 },
          { stat: 'chain_lightning_damage', mode: 'flat', value: 30 },
          { stat: 'dash_cooldown', mode: 'multiply', value: -0.15 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'valkyrie_q_crit_arc' },
        ],
      },
      {
        tier: 3,
        minLevel: 10,
        title: '星穹炽天使 · APEX',
        visualNote: '绽放六翼紫青能量羽翼与相位光环，化作撕裂暗夜的量子死神。',
        skillEvolutionNote: '巅峰共鸣：主武器多重射击 +1，射速与暴击伤害激增，技能冷却全面缩减。',
        bonusEffects: [
          { stat: 'player_multishot', mode: 'flat', value: 1 },
          { stat: 'player_fire_rate', mode: 'multiply', value: 0.18 },
          { stat: 'player_crit_mult', mode: 'add', value: 0.4 },
          { stat: 'orbital_cooldown', mode: 'multiply', value: -0.15 },
          { stat: 'overclock_cooldown', mode: 'multiply', value: -0.15 },
          { stat: 'player_shield', mode: 'flat', value: 30 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'valkyrie_apex_seraph' },
        ],
      },
    ],
  },

  solaris_0: {
    id: 'solaris_0',
    name: '曜阳零号 · 星穹指挥官',
    callsign: 'SOLARIS-0',
    roleTag: 'ARCHITECT',
    description:
      '搭载戴森恒星聚能核心的零号轨道指挥机甲，兼具全局电网增容、轨道光矛贯穿清场与聚变塔防超载强化。',
    accentColor: '#facc15',
    secondaryColor: '#38bdf8',
    qSkillName: '星穹轨道光矛',
    qSkillDesc:
      '召唤一道贯通战场的炽金轨道恒星光矛，穿透并引燃沿途全部敌军。Lv.4 进化：升级为三棱恒星交叉光矛，横扫三向敌群。',
    eSkillName: '戴森聚变矩阵',
    eSkillDesc:
      '在原地展开 10 秒金色 3D 星穹谐振塔：额外提供 +40 MW 电网供能、周边炮塔射速 +35% 并周期脉冲灼烧敌军。Lv.7 进化：额外降下轨道耀斑新星。',
    passiveName: '戴森星穹协议',
    passiveDesc: '永久为前哨电网 +20 MW 发电功率，全炮塔射程 +12%，经验获取 +12%，护盾 +25。',
    baseStatsEffects: [
      { stat: 'tower_range', mode: 'multiply', value: 0.12 },
      { stat: 'xp_gain', mode: 'multiply', value: 0.12 },
      { stat: 'player_shield', mode: 'flat', value: 25 },
      { stat: 'special_flag', mode: 'flat', value: 20, flagId: 'solaris_grid_mw_bonus' },
    ],
    evolutions: [
      {
        tier: 0,
        minLevel: 1,
        title: '恒星指挥型 · MK-I',
        visualNote: '珍珠白与拉丝曜金涂装，肩后悬浮双联恒星聚光镜翼。',
        skillEvolutionNote: '初始构型：星穹轨道光矛与戴森聚变谐振塔。',
        bonusEffects: [],
      },
      {
        tier: 1,
        minLevel: 4,
        title: '三棱曜阳型 · MK-II',
        visualNote: '肩甲展开双金星穹棱镜徽章，光矛核心能量显著增幅。',
        skillEvolutionNote: 'Q 进化为「三棱恒星交叉光矛」，三道金蓝光束交叉切割战场。',
        bonusEffects: [
          { stat: 'player_damage', mode: 'multiply', value: 0.12 },
          { stat: 'orbital_damage', mode: 'multiply', value: 0.22 },
          { stat: 'tower_damage', mode: 'multiply', value: 0.1 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'solaris_q_tri_prism' },
        ],
      },
      {
        tier: 2,
        minLevel: 7,
        title: '星穹统御型 · MK-III',
        visualNote: '背后绽放璀璨金蓝聚变光翼，持续向周边炮塔传导星穹能流。',
        skillEvolutionNote: 'E 聚变矩阵部署与脉冲期间额外降下 2 道轨道耀斑新星轰击高危目标。',
        bonusEffects: [
          { stat: 'tower_fire_rate', mode: 'multiply', value: 0.14 },
          { stat: 'player_shield', mode: 'flat', value: 35 },
          { stat: 'burn_dps', mode: 'flat', value: 24 },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'solaris_e_solar_nova' },
        ],
      },
      {
        tier: 3,
        minLevel: 10,
        title: '戴森主宰体 · APEX',
        visualNote: '四枚悬浮恒星金棱碎片环绕周身，足下绽放戴森神圣星轨光环。',
        skillEvolutionNote: '巅峰共鸣：全炮塔伤害 +18%、Q/E 冷却 -18%、电网额外 +25 MW，成为活体恒星要塞。',
        bonusEffects: [
          { stat: 'player_damage', mode: 'multiply', value: 0.18 },
          { stat: 'tower_damage', mode: 'multiply', value: 0.18 },
          { stat: 'orbital_cooldown', mode: 'multiply', value: -0.18 },
          { stat: 'overclock_cooldown', mode: 'multiply', value: -0.18 },
          { stat: 'player_pierce', mode: 'flat', value: 1 },
          { stat: 'special_flag', mode: 'flat', value: 25, flagId: 'solaris_grid_mw_bonus' },
          { stat: 'special_flag', mode: 'flag', value: 1, flagId: 'solaris_apex_sovereign' },
        ],
      },
    ],
  },
};

export const MECH_LIST: readonly MechConfig[] = [
  MECHS.echo7,
  MECHS.titan_x,
  MECHS.valkyrie_9,
  MECHS.solaris_0,
];
