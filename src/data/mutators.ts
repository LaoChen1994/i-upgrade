// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// V8.0: Tactical Mutators (星穹契约), Daily Seeded Protocol & Ancient Vaults
// ============================================================================

import type { BiomeId } from './types';

export type MutatorId =
  | 'mut_swarm_surge'
  | 'mut_iron_shell'
  | 'mut_elite_protocol'
  | 'mut_blitz_night'
  | 'mut_glass_cannon'
  | 'mut_dyson_overload';

export interface MutatorConfig {
  id: MutatorId;
  name: string;
  callsign: string;
  accentColor: string;
  chronoBonusPct: number; // e.g. 25 -> +25% Chrono Shards & Score
  riskDesc: string;
  perkDesc: string;
}

export interface DailyTrialConfig {
  dateKey: string; // YYYY-MM-DD
  title: string;
  subtitle: string;
  mutators: readonly [MutatorId, MutatorId];
  bonusChronoShards: number;
}

export interface WorldVaultConfig {
  id: string;
  name: string;
  callsign: string;
  biomeId: BiomeId;
  worldPos: readonly [number, number];
  activationSeconds: number;
  accentColor: string;
  rewardScrap: number;
  rewardCrystal: number;
  rewardChrono: number;
  description: string;
}

export const TACTICAL_MUTATORS: Record<MutatorId, MutatorConfig> = {
  mut_swarm_surge: {
    id: 'mut_swarm_surge',
    name: '虫潮倍增',
    callsign: 'SWARM SURGE',
    accentColor: '#4ade80',
    chronoBonusPct: 25,
    riskDesc: '每波异星敌军数量 +30%',
    perkDesc: '敌军废料掉落收益 +15%，时空碎片 +25%',
  },
  mut_iron_shell: {
    id: 'mut_iron_shell',
    name: '黑曜硬化',
    callsign: 'IRON SHELL',
    accentColor: '#94a3b8',
    chronoBonusPct: 25,
    riskDesc: '全敌军生命 +20%、护甲 +12%',
    perkDesc: '晶核掉落收益 +18%，时空碎片 +25%',
  },
  mut_elite_protocol: {
    id: 'mut_elite_protocol',
    name: '精英狂潮',
    callsign: 'ELITE PROTOCOL',
    accentColor: '#e879f9',
    chronoBonusPct: 30,
    riskDesc: '第 1 波起即生成精英变异体，且精英刷新率翻倍（30%）',
    perkDesc: '海量精英晶核与时空碎片掉落，结算时空碎片 +30%',
  },
  mut_blitz_night: {
    id: 'mut_blitz_night',
    name: '极夜急袭',
    callsign: 'BLITZ NIGHT',
    accentColor: '#f97316',
    chronoBonusPct: 20,
    riskDesc: '白昼整备时间 -30%，敌军移速 +12%',
    perkDesc: '提前迎战奖励 +35%，结算时空碎片 +20%',
  },
  mut_glass_cannon: {
    id: 'mut_glass_cannon',
    name: '过载玻璃炮',
    callsign: 'GLASS CANNON',
    accentColor: '#ef4444',
    chronoBonusPct: 35,
    riskDesc: '机甲与方舟信标最大生命 -25%',
    perkDesc: '机甲与全防线炮塔伤害 +45%，结算时空碎片 +35%',
  },
  mut_dyson_overload: {
    id: 'mut_dyson_overload',
    name: '戴森极核',
    callsign: 'DYSON OVERLOAD',
    accentColor: '#facc15',
    chronoBonusPct: 20,
    riskDesc: '敌军攻击伤害 +35%',
    perkDesc: '天基超武充能 +40% 且永久 +30 MW 电网，时空碎片 +20%',
  },
};

export const MUTATOR_LIST: readonly MutatorConfig[] = [
  TACTICAL_MUTATORS.mut_swarm_surge,
  TACTICAL_MUTATORS.mut_iron_shell,
  TACTICAL_MUTATORS.mut_elite_protocol,
  TACTICAL_MUTATORS.mut_blitz_night,
  TACTICAL_MUTATORS.mut_glass_cannon,
  TACTICAL_MUTATORS.mut_dyson_overload,
];

export function computeMutatorChronoMult(activeIds: readonly MutatorId[]): number {
  let bonus = 0;
  const seen = new Set<MutatorId>();
  for (const id of activeIds) {
    if (seen.has(id)) continue;
    const cfg = TACTICAL_MUTATORS[id];
    if (cfg) {
      seen.add(id);
      bonus += cfg.chronoBonusPct;
    }
  }
  return Number((1 + bonus / 100).toFixed(2));
}

const DAILY_TITLES = [
  '焦土极核协议',
  '星蚀突围演习',
  '黑曜孤城守望',
  '戴森超频死战',
  '虚空猎杀时刻',
  '黎明终焉试炼',
] as const;

export function getDailyTrialConfig(now = new Date()): DailyTrialConfig {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const dateKey = `${yyyy}-${mm}-${dd}`;

  // Simple deterministic hash on YYYY-MM-DD
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h = hash >>> 0;
  const idxA = h % MUTATOR_LIST.length;
  let idxB = (Math.floor(h / 7) + 1) % MUTATOR_LIST.length;
  if (idxB === idxA) idxB = (idxA + 2) % MUTATOR_LIST.length;

  const title = DAILY_TITLES[h % DAILY_TITLES.length];
  return {
    dateKey,
    title,
    subtitle: `DAILY SEED // ${dateKey}`,
    mutators: [MUTATOR_LIST[idxA].id, MUTATOR_LIST[idxB].id],
    bonusChronoShards: 120,
  };
}

// ============================================================================
// 2 ANCIENT WASTELAND STAR-VAULT MONOLITHS (秘境挑战密室)
// Verified >= 12m clear from all FIELD_LOGS, WORLD_RELAYS & major landmarks
// ============================================================================

export const WORLD_VAULTS: readonly WorldVaultConfig[] = [
  {
    id: 'vault_crystal',
    name: '晶穹星核密室',
    callsign: 'VAULT-ALPHA',
    biomeId: 'crystal_crater',
    // Clear of relay_crystal [44,-46] (27m), log_crystal_01 [42,-36] (21.6m), log_crystal_02 [64,-58] (34m)
    worldPos: [60, -24],
    activationSeconds: 2.5,
    accentColor: '#c084fc',
    rewardScrap: 180,
    rewardCrystal: 65,
    rewardChrono: 55,
    description: '唤醒沉睡于晶簇陨坑的星核密室：击溃 2 名精英秘境守卫即可开启密室，必得免费遗物三选一与装备空投！',
  },
  {
    id: 'vault_sunken',
    name: '沉没军械密室',
    callsign: 'VAULT-OMEGA',
    biomeId: 'sunken_relay',
    // Clear of relay_sunken [-54,44] (33m), log_relay_01 [-40,42] (24.4m), log_relay_02 [-66,56] (40.4m)
    worldPos: [-26, 62],
    activationSeconds: 2.5,
    accentColor: '#facc15',
    rewardScrap: 200,
    rewardCrystal: 60,
    rewardChrono: 60,
    description: '解锁沉没中继站深处的军械密室：剿灭守卫精英后斩获海量战备补给、遗物强化与随机实体装备！',
  },
];
