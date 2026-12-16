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
    name: '回声七号 · 全能工兵',
    callsign: 'ECHO-7',
    roleTag: 'VANGUARD',
    description: '全能均衡，新手首选：造塔便宜 6%，吸资源更远。',
    accentColor: '#22d3ee',
    secondaryColor: '#f59e0b',
    qSkillName: '天降轰炸',
    qSkillDesc: '叫天上轰炸一片并留火坑（4级多砸 3 发小雷，7级留吸怪灼烧黑洞）。',
    eSkillName: '全塔超频维修',
    eSkillDesc: '瞬间修周围炮塔和基地，全塔射速暴涨（4级范围更大还给自己回盾）。',
    passiveName: '工兵省钱天赋',
    passiveDesc: '造塔便宜 6%，全炮塔射程 +5%，吸资源范围 +1m。',
    baseStatsEffects: [
      { stat: 'tower_cost_discount', mode: 'add', value: 0.06 },
      { stat: 'tower_range', mode: 'multiply', value: 0.05 },
      { stat: 'player_pickup_radius', mode: 'flat', value: 1.0 },
    ],
    evolutions: [
      {
        tier: 0,
        minLevel: 1,
        title: '基础形态 · MK-I',
        visualNote: '蓝金标准涂装，配轻型单背包和护肩。',
        skillEvolutionNote: '基础技能：天降轰炸 + 维修加速周围炮塔。',
        bonusEffects: [],
      },
      {
        tier: 1,
        minLevel: 4,
        title: '进阶工兵 · MK-II',
        visualNote: '展开青金双翼，护肩变宽发光。',
        skillEvolutionNote: 'Q 多砸 3 发小雷；E 范围变大并给自己回盾；主武器 +10% 伤害、炮塔 +8% 射速。',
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
        title: '重炮统领 · MK-III',
        visualNote: '背后浮起悬浮定位环和双肩炮，浑身冒青电。',
        skillEvolutionNote: 'Q 落地留吸怪黑洞持续烧怪；主武器 +12%、Q 伤害 +25%、炮塔 +10%、护盾 +25。',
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
        title: '终极曙光 · APEX',
        visualNote: '展开大号等离子光翼和能量环，满级气场拉满。',
        skillEvolutionNote: '子弹多穿 1 个怪，Q/E 冷却 -15%，主武器 +18%、炮塔 +12%、血量 +35。',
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
    name: '泰坦十号 · 重装坦克',
    callsign: 'TITAN-X',
    roleTag: 'JUGGERNAUT',
    description: '最肉重装坦克：血厚盾厚伤害高，移速略慢。',
    accentColor: '#ef4444',
    secondaryColor: '#f97316',
    qSkillName: '震地大锤',
    qSkillDesc: '砸地大范围震晕敌人 1.8 秒（4级连续砸两次，7级砸中回盾+破甲）。',
    eSkillName: '护盾大罩子',
    eSkillDesc: '脚下撑起 5 秒大护盾罩子，狂回盾+修周围炮塔（4级电伤近身怪）。',
    passiveName: '重装铁皮',
    passiveDesc: '血量 +50，护盾 +35，主武器伤害 +12%，移速 -8%。',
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
        title: '重装基础 · MK-I',
        visualNote: '红橙厚甲配双臂盾牌，一看就抗揍。',
        skillEvolutionNote: '基础技能：砸地震晕敌人 + 5 秒回盾修塔罩子。',
        bonusEffects: [],
      },
      {
        tier: 1,
        minLevel: 4,
        title: '熔岩重甲 · MK-II',
        visualNote: '肩上加装熔岩大盾，背后弹出散热翼。',
        skillEvolutionNote: 'Q 连续砸两次；E 罩子电击近身怪；血 +35、盾 +25、Q 伤 +20%、墙反伤 +15。',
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
        title: '破甲毁灭 · MK-III',
        visualNote: '背后升起双熔炉，甲缝里冒出滚烫金光。',
        skillEvolutionNote: 'Q 砸中怪立刻回盾并破甲；主武器 +15%、破甲 +18%、血 +45、塔血 +15%。',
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
        title: '不朽堡垒 · APEX',
        visualNote: '换上纯金熔核重铠，两面悬浮大盾绕身旋转。',
        skillEvolutionNote: 'Q/E 冷却 -18%，血 +60、盾 +50、主武器 +18%，自带每秒 25 灼烧。',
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
    name: '女武神九号 · 极速刺客',
    callsign: 'VALKYRIE-9',
    roleTag: 'PHANTOM',
    description: '极速暴击刺客：跑超快、冲刺冷却短、暴击高，但血少一点。',
    accentColor: '#a855f7',
    secondaryColor: '#22d3ee',
    qSkillName: '追踪飞刀雨',
    qSkillDesc: '自动发射 10 把追踪飞刀打精英和飞怪（4级变 16 把还能穿怪，7级暴击带闪电）。',
    eSkillName: '极速狂飙',
    eSkillDesc: '6 秒超级加速（射速 +55%、移速 +30%）并立刻重置冲刺（4级冲刺留炸弹残影）。',
    passiveName: '极速猎手',
    passiveDesc: '移速 +22%，冲刺冷却 -28%，暴击 +14%，血量上限 -15。',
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
        title: '幽灵侦察 · MK-I',
        visualNote: '紫青修长机身，背后带折叠飞翼。',
        skillEvolutionNote: '基础技能：10 把追踪飞刀 + 6 秒超级加速。',
        bonusEffects: [],
      },
      {
        tier: 1,
        minLevel: 4,
        title: '双刃猎手 · MK-II',
        visualNote: '展开紫色光刃双翼，喷射尾焰更猛。',
        skillEvolutionNote: 'Q 变 16 把穿透飞刀；E 期间冲刺留炸弹残影；射速 +12%、暴击 +6%、移速 +8%。',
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
        title: '雷影刺客 · MK-III',
        visualNote: '六枚浮游光翼绕身飞，跑起来带霓虹残影。',
        skillEvolutionNote: '飞刀和子弹暴击带 30 伤连锁闪电；爆伤 +35%、闪电率 +20%、冲刺冷却 -15%。',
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
        title: '六翼死神 · APEX',
        visualNote: '张开六只紫青大光翼和光环，全速切怪。',
        skillEvolutionNote: '主武器一次多射 1 发，射速 +18%、爆伤 +40%、Q/E 冷却 -15%、盾 +30。',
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
    name: '曜阳零号 · 电网指挥官',
    callsign: 'SOLARIS-0',
    roleTag: 'ARCHITECT',
    description: '全图电网指挥官：自带 +20 电力、全塔射程 +12%、升级更快。',
    accentColor: '#facc15',
    secondaryColor: '#38bdf8',
    qSkillName: '穿透大激光',
    qSkillDesc: '射出一道超长金色穿透大激光并点燃怪（4级变三道交叉激光）。',
    eSkillName: '金色增幅塔',
    eSkillDesc: '原地插 10 秒金色增幅塔：加 +40 电力、附近炮塔猛加速（+35%）还自动烧怪（7级天降双火球）。',
    passiveName: '自带发电站',
    passiveDesc: '基地永久 +20 电力，全炮塔射程 +12%，经验 +12%，护盾 +25。',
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
        title: '白金指挥 · MK-I',
        visualNote: '白金涂装，肩后悬浮一对聚光翼。',
        skillEvolutionNote: '基础技能：金色穿透大激光 + 10 秒增幅发电塔。',
        bonusEffects: [],
      },
      {
        tier: 1,
        minLevel: 4,
        title: '三束激光 · MK-II',
        visualNote: '肩甲展开金色棱镜，光束亮度翻倍。',
        skillEvolutionNote: 'Q 升级成三道交叉大激光横扫一片；主武器 +12%、Q 伤 +22%、塔伤 +10%。',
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
        title: '耀斑主炮 · MK-III',
        visualNote: '背后绽放金蓝光翼，不断给旁边炮塔输电。',
        skillEvolutionNote: 'E 增幅塔额外天降 2 发火球轰大怪；塔射速 +14%、护盾 +35、灼烧 +24/秒。',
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
        title: '戴森主宰 · APEX',
        visualNote: '四块金棱绕身旋转，脚下出现金色星轨大光环。',
        skillEvolutionNote: '基地再加 +25 电力，子弹穿 +1，人塔伤害各 +18%，Q/E 冷却 -18%。',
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
