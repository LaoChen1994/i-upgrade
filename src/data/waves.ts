// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Hand-Crafted Waves 1–10 + Deterministic Endless Wave Generator (Wave 11+)
// ============================================================================

import type { SpawnDirection, WaveConfig, WaveSpawnGroup } from './types';

export const TOTAL_CAMPAIGN_WAVES = 10;

export const CAMPAIGN_WAVES: readonly WaveConfig[] = [
  // Wave 1: Welcoming introduction — easily clearable with 2 starter Pulse Turrets + Echo-7
  {
    waveNumber: 1,
    title: '初火试炼',
    subtitle: 'FIRST CONTACT',
    prepDuration: 35,
    isBossWave: false,
    isEndless: false,
    directions: ['north'],
    hpMultiplier: 1.0,
    damageMultiplier: 1.0,
    speedMultiplier: 1.0,
    groups: [
      { enemyId: 'skitterling', count: 8, delay: 1.0, interval: 1.4, direction: 'north' },
      { enemyId: 'skitterling', count: 6, delay: 14.0, interval: 1.1, direction: 'north' },
    ],
    rewardScrap: 55,
    rewardCrystal: 8,
    rewardChronoShards: 10,
    alertText: '北侧灰烬平原侦测到低阶虚空爬虫集群！建立首道哨戒防线。',
  },

  // Wave 2: Dual angle + introduces ranged Spore Spitters
  {
    waveNumber: 2,
    title: '酸雨先遣',
    subtitle: 'CORROSIVE PROBE',
    prepDuration: 35,
    isBossWave: false,
    isEndless: false,
    directions: ['north', 'east'],
    hpMultiplier: 1.04,
    damageMultiplier: 1.0,
    speedMultiplier: 1.0,
    groups: [
      { enemyId: 'skitterling', count: 10, delay: 1.0, interval: 1.15, direction: 'north' },
      { enemyId: 'skitterling', count: 8, delay: 7.0, interval: 1.1, direction: 'east' },
      { enemyId: 'spore_spitter', count: 3, delay: 12.0, interval: 2.5, direction: 'east' },
    ],
    rewardScrap: 65,
    rewardCrystal: 12,
    rewardChronoShards: 15,
    alertText: '东侧晶簇陨坑出现蚀酸喷射虫——注意保护前沿炮塔！',
  },

  // Wave 3: Introduces Armored Carapace Brutes pushing from West/East
  {
    waveNumber: 3,
    title: '铁壳突进',
    subtitle: 'ARMORED VANGUARD',
    prepDuration: 40,
    isBossWave: false,
    isEndless: false,
    directions: ['west', 'east'],
    hpMultiplier: 1.08,
    damageMultiplier: 1.04,
    speedMultiplier: 1.02,
    groups: [
      { enemyId: 'carapace_brute', count: 2, delay: 1.5, interval: 4.5, direction: 'west' },
      { enemyId: 'skitterling', count: 10, delay: 3.0, interval: 0.95, direction: 'west' },
      { enemyId: 'spore_spitter', count: 4, delay: 9.0, interval: 2.2, direction: 'east' },
      { enemyId: 'carapace_brute', count: 2, delay: 14.0, interval: 4.0, direction: 'east' },
      { enemyId: 'skitterling', count: 8, delay: 16.0, interval: 0.9, direction: 'east' },
    ],
    rewardScrap: 80,
    rewardCrystal: 16,
    rewardChronoShards: 20,
    alertText: '重甲掘进兽逼近东西双翼！部署迫击炮或极寒塔瓦解其重甲。',
  },

  // Wave 4: Introduces Phase Stalkers hunting Echo-7 + 3-way pressure
  {
    waveNumber: 4,
    title: '相位猎影',
    subtitle: 'PHASE AMBUSH',
    prepDuration: 40,
    isBossWave: false,
    isEndless: false,
    directions: ['north', 'south', 'east'],
    hpMultiplier: 1.12,
    damageMultiplier: 1.08,
    speedMultiplier: 1.03,
    groups: [
      { enemyId: 'skitterling', count: 12, delay: 1.0, interval: 0.85, direction: 'north' },
      { enemyId: 'phase_stalker', count: 3, delay: 5.0, interval: 2.8, direction: 'south' },
      { enemyId: 'carapace_brute', count: 3, delay: 9.0, interval: 3.8, direction: 'east' },
      { enemyId: 'spore_spitter', count: 4, delay: 13.0, interval: 2.0, direction: 'north' },
      { enemyId: 'phase_stalker', count: 3, delay: 18.0, interval: 2.5, direction: 'east' },
      { enemyId: 'skitterling', count: 10, delay: 20.0, interval: 0.75, direction: 'south' },
    ],
    rewardScrap: 95,
    rewardCrystal: 22,
    rewardChronoShards: 25,
    alertText: '警告：相位猎杀者已锁定你的生命特征！善用冲刺与电弧塔反制。',
  },

  // Wave 5: Mini-Boss — RIFT BEHEMOTH!
  {
    waveNumber: 5,
    title: '裂隙震怒',
    subtitle: 'MINI-BOSS: RIFT BEHEMOTH',
    prepDuration: 45,
    isBossWave: true,
    isEndless: false,
    directions: ['southeast', 'north'],
    hpMultiplier: 1.12,
    damageMultiplier: 1.1,
    speedMultiplier: 1.04,
    groups: [
      { enemyId: 'skitterling', count: 10, delay: 1.0, interval: 0.9, direction: 'southeast' },
      { enemyId: 'rift_behemoth', count: 1, delay: 4.5, interval: 1.0, direction: 'southeast' },
      { enemyId: 'spore_spitter', count: 4, delay: 10.0, interval: 2.3, direction: 'north' },
      { enemyId: 'carapace_brute', count: 2, delay: 15.0, interval: 4.0, direction: 'north' },
      { enemyId: 'skitterling', count: 8, delay: 22.0, interval: 0.85, direction: 'southeast' },
    ],
    rewardScrap: 150,
    rewardCrystal: 35,
    rewardChronoShards: 45,
    alertText: '高能地壳断裂！泰坦级「裂隙巨兽」自东南黑曜裂隙现身！',
  },

  // Wave 6: Introduces Void Carriers & flying Swarm Drones
  {
    waveNumber: 6,
    title: '母巢阴云',
    subtitle: 'HIVE SKIES',
    prepDuration: 40,
    isBossWave: false,
    isEndless: false,
    directions: ['northeast', 'southwest'],
    hpMultiplier: 1.18,
    damageMultiplier: 1.12,
    speedMultiplier: 1.05,
    groups: [
      { enemyId: 'void_carrier', count: 2, delay: 2.0, interval: 6.0, direction: 'northeast' },
      { enemyId: 'skitterling', count: 14, delay: 3.0, interval: 0.75, direction: 'southwest' },
      { enemyId: 'phase_stalker', count: 4, delay: 10.0, interval: 2.2, direction: 'northeast' },
      { enemyId: 'spore_spitter', count: 5, delay: 13.0, interval: 1.9, direction: 'southwest' },
      { enemyId: 'void_carrier', count: 2, delay: 19.0, interval: 5.5, direction: 'southwest' },
      { enemyId: 'phase_stalker', count: 3, delay: 23.0, interval: 2.0, direction: 'northeast' },
    ],
    rewardScrap: 115,
    rewardCrystal: 28,
    rewardChronoShards: 35,
    alertText: '低空出现虚空母巢体！优先集火击毁以阻止蜂群幼体无限增殖。',
  },

  // Wave 7: Full 4-cardinal siege testing base geometry & synergies
  {
    waveNumber: 7,
    title: '四面合围',
    subtitle: 'TOTAL ENCIRCLEMENT',
    prepDuration: 40,
    isBossWave: false,
    isEndless: false,
    directions: ['north', 'south', 'east', 'west'],
    hpMultiplier: 1.24,
    damageMultiplier: 1.16,
    speedMultiplier: 1.06,
    groups: [
      { enemyId: 'carapace_brute', count: 3, delay: 1.0, interval: 3.2, direction: 'north' },
      { enemyId: 'skitterling', count: 14, delay: 2.0, interval: 0.65, direction: 'south' },
      { enemyId: 'spore_spitter', count: 5, delay: 6.0, interval: 1.8, direction: 'west' },
      { enemyId: 'void_carrier', count: 2, delay: 9.0, interval: 5.0, direction: 'east' },
      { enemyId: 'phase_stalker', count: 5, delay: 14.0, interval: 1.9, direction: 'north' },
      { enemyId: 'carapace_brute', count: 3, delay: 17.0, interval: 3.0, direction: 'west' },
      { enemyId: 'skitterling', count: 14, delay: 20.0, interval: 0.6, direction: 'east' },
      { enemyId: 'void_carrier', count: 2, delay: 24.0, interval: 4.5, direction: 'south' },
    ],
    rewardScrap: 130,
    rewardCrystal: 34,
    rewardChronoShards: 40,
    alertText: '四象限雷达全面告警！全向合围展开，激活羁绊火力守住方舟！',
  },

  // Wave 8: High-tempo Crimson Tide
  {
    waveNumber: 8,
    title: '赤潮奔涌',
    subtitle: 'CRIMSON TIDE',
    prepDuration: 45,
    isBossWave: false,
    isEndless: false,
    directions: ['southeast', 'northwest', 'northeast'],
    hpMultiplier: 1.3,
    damageMultiplier: 1.2,
    speedMultiplier: 1.08,
    groups: [
      { enemyId: 'skitterling', count: 18, delay: 1.0, interval: 0.55, direction: 'southeast' },
      { enemyId: 'phase_stalker', count: 5, delay: 4.0, interval: 1.8, direction: 'northwest' },
      { enemyId: 'carapace_brute', count: 4, delay: 7.0, interval: 2.8, direction: 'northeast' },
      { enemyId: 'void_carrier', count: 3, delay: 11.0, interval: 4.2, direction: 'southeast' },
      { enemyId: 'spore_spitter', count: 6, delay: 14.0, interval: 1.5, direction: 'northwest' },
      { enemyId: 'carapace_brute', count: 4, delay: 19.0, interval: 2.6, direction: 'southeast' },
      { enemyId: 'phase_stalker', count: 4, delay: 23.0, interval: 1.7, direction: 'northeast' },
      { enemyId: 'skitterling', count: 16, delay: 26.0, interval: 0.5, direction: 'northwest' },
    ],
    rewardScrap: 150,
    rewardCrystal: 40,
    rewardChronoShards: 50,
    alertText: '信标充能已达80%！蜂巢主力倾巢而出，绝不能让核心失守！',
  },

  // Wave 9: Pre-climax gauntlet with returning Rift Behemoth
  {
    waveNumber: 9,
    title: '黑曜序曲',
    subtitle: 'OBSIDIAN PRELUDE',
    prepDuration: 45,
    isBossWave: false,
    isEndless: false,
    directions: ['north', 'south', 'east', 'west'],
    hpMultiplier: 1.35,
    damageMultiplier: 1.24,
    speedMultiplier: 1.1,
    groups: [
      { enemyId: 'carapace_brute', count: 4, delay: 1.0, interval: 2.6, direction: 'east' },
      { enemyId: 'skitterling', count: 16, delay: 2.0, interval: 0.55, direction: 'west' },
      { enemyId: 'rift_behemoth', count: 1, delay: 6.0, interval: 1.0, direction: 'south', eliteScale: 1.08 },
      { enemyId: 'void_carrier', count: 3, delay: 10.0, interval: 4.0, direction: 'north' },
      { enemyId: 'phase_stalker', count: 6, delay: 14.0, interval: 1.6, direction: 'east' },
      { enemyId: 'spore_spitter', count: 6, delay: 18.0, interval: 1.4, direction: 'west' },
      { enemyId: 'carapace_brute', count: 3, delay: 22.0, interval: 2.5, direction: 'north' },
      { enemyId: 'void_carrier', count: 2, delay: 26.0, interval: 4.0, direction: 'south' },
    ],
    rewardScrap: 180,
    rewardCrystal: 50,
    rewardChronoShards: 60,
    alertText: '裂隙巨兽再度突袭！这是主宰降临前的最后试炼，整固全部三级防线！',
  },

  // Wave 10: Epic Final Boss — OVERLORD LEVIATHAN
  {
    waveNumber: 10,
    title: '终焉信标',
    subtitle: 'FINAL BOSS: OVERLORD LEVIATHAN',
    prepDuration: 55,
    isBossWave: true,
    isEndless: false,
    directions: ['southeast', 'northeast', 'southwest', 'northwest'],
    hpMultiplier: 1.38,
    damageMultiplier: 1.26,
    speedMultiplier: 1.1,
    groups: [
      { enemyId: 'skitterling', count: 16, delay: 1.0, interval: 0.6, direction: 'southeast' },
      { enemyId: 'overlord_leviathan', count: 1, delay: 5.0, interval: 1.0, direction: 'southeast' },
      { enemyId: 'carapace_brute', count: 4, delay: 10.0, interval: 3.0, direction: 'northeast' },
      { enemyId: 'spore_spitter', count: 6, delay: 14.0, interval: 1.6, direction: 'southwest' },
      { enemyId: 'void_carrier', count: 3, delay: 19.0, interval: 4.5, direction: 'northwest' },
      { enemyId: 'phase_stalker', count: 6, delay: 25.0, interval: 1.8, direction: 'northeast' },
      { enemyId: 'skitterling', count: 16, delay: 30.0, interval: 0.55, direction: 'southwest' },
      { enemyId: 'carapace_brute', count: 3, delay: 36.0, interval: 3.0, direction: 'northwest' },
    ],
    rewardScrap: 250,
    rewardCrystal: 75,
    rewardChronoShards: 120,
    alertText: '最高级警报！「虚空主宰·利维坦」正在撕裂天穹——死守方舟，点燃地球最后的火种！',
  },
];

const ALL_DIRECTIONS: readonly SpawnDirection[] = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
];

/**
 * Deterministic Endless Wave Generator for Wave 11+.
 * Uses pure integer arithmetic on waveNumber so runs are reproducible and balanced.
 */
export function generateEndlessWave(waveNumber: number): WaveConfig {
  const n = Math.max(11, Math.floor(waveNumber));
  const endlessTier = n - 10; // 1 for Wave 11, 2 for Wave 12, etc.

  const isSovereignWave = n >= 15 && n % 10 === 5;
  const isOverlordWave = !isSovereignWave && n % 5 === 0;
  const isBehemothWave = !isSovereignWave && !isOverlordWave && n % 3 === 0;
  const isBossWave = isSovereignWave || isOverlordWave || isBehemothWave;

  // Deterministic 4-direction rotation
  const baseDirIdx = (endlessTier * 3) % ALL_DIRECTIONS.length;
  const dirCount = endlessTier >= 4 ? 4 : 3;
  const directions: SpawnDirection[] = [];
  for (let i = 0; i < dirCount; i++) {
    directions.push(ALL_DIRECTIONS[(baseDirIdx + i * 2) % ALL_DIRECTIONS.length]);
  }

  const pickDir = (slot: number): SpawnDirection =>
    directions[slot % directions.length];

  // Smooth quadratic-damped HP scaling; capped speed so kiting remains responsive
  const hpMultiplier = Number(
    (1.42 + endlessTier * 0.16 + endlessTier * endlessTier * 0.015).toFixed(2)
  );
  const damageMultiplier = Number((1.28 + endlessTier * 0.1).toFixed(2));
  const speedMultiplier = Number(Math.min(1.38, 1.12 + endlessTier * 0.018).toFixed(2));

  const skitterCount = Math.min(48, 18 + endlessTier * 3);
  const bruteCount = Math.min(18, 4 + Math.floor(endlessTier * 1.1));
  const spitterCount = Math.min(18, 5 + Math.floor(endlessTier * 1.0));
  const stalkerCount = Math.min(16, 4 + Math.floor(endlessTier * 0.9));
  const carrierCount = Math.min(10, 2 + Math.floor(endlessTier * 0.6));

  const groups: WaveSpawnGroup[] = [
    {
      enemyId: 'skitterling',
      count: Math.ceil(skitterCount * 0.55),
      delay: 1.0,
      interval: Math.max(0.32, 0.55 - endlessTier * 0.015),
      direction: pickDir(0),
    },
    {
      enemyId: 'carapace_brute',
      count: Math.ceil(bruteCount * 0.5),
      delay: 4.0,
      interval: Math.max(1.4, 2.5 - endlessTier * 0.06),
      direction: pickDir(1),
    },
    {
      enemyId: 'spore_spitter',
      count: spitterCount,
      delay: 7.5,
      interval: Math.max(0.9, 1.5 - endlessTier * 0.04),
      direction: pickDir(2),
    },
    {
      enemyId: 'phase_stalker',
      count: stalkerCount,
      delay: 11.0,
      interval: Math.max(1.0, 1.7 - endlessTier * 0.04),
      direction: pickDir(3),
    },
    {
      enemyId: 'void_carrier',
      count: carrierCount,
      delay: 14.5,
      interval: Math.max(2.4, 4.0 - endlessTier * 0.1),
      direction: pickDir(0),
    },
    {
      enemyId: 'skitterling',
      count: Math.floor(skitterCount * 0.45),
      delay: 19.0,
      interval: Math.max(0.3, 0.5 - endlessTier * 0.015),
      direction: pickDir(2),
    },
    {
      enemyId: 'carapace_brute',
      count: Math.floor(bruteCount * 0.5),
      delay: 23.0,
      interval: Math.max(1.3, 2.4 - endlessTier * 0.06),
      direction: pickDir(3),
    },
  ];

  if (isBehemothWave) {
    const bossCount = endlessTier >= 9 ? 2 : 1;
    groups.push({
      enemyId: 'rift_behemoth',
      count: bossCount,
      delay: 5.5,
      interval: 8.0,
      direction: pickDir(1),
      eliteScale: Number((1 + endlessTier * 0.05).toFixed(2)),
    });
  }

  if (isSovereignWave) {
    groups.push({
      enemyId: 'void_sovereign',
      count: 1,
      delay: 6.0,
      interval: 1.0,
      direction: pickDir(0),
      eliteScale: Number((1 + endlessTier * 0.05).toFixed(2)),
    });
  }

  if (isOverlordWave) {
    groups.push({
      enemyId: 'overlord_leviathan',
      count: 1,
      delay: 6.0,
      interval: 1.0,
      direction: pickDir(0),
      eliteScale: Number((1 + endlessTier * 0.06).toFixed(2)),
    });
  }

  const title = isSovereignWave
    ? `无尽余烬 · 星蚀君主 #${endlessTier}`
    : isOverlordWave
      ? `无尽余烬 · 主宰降临 #${endlessTier}`
      : isBehemothWave
        ? `无尽余烬 · 泰坦狂潮 #${endlessTier}`
        : `无尽余烬 · 裂隙潮汐 #${endlessTier}`;

  const alertText = isSovereignWave
    ? `无尽第 ${n} 波：远古终极领主「虚空君主·星蚀级」降临曙光前哨！击溃它必获传说/神装空投！`
    : isOverlordWave
      ? `无尽第 ${n} 波：虚空主宰再度重构降临，所有防御单元进入极限过载！`
      : isBehemothWave
        ? `无尽第 ${n} 波：裂隙巨兽率领强化虫群突袭，切勿松懈防线！`
        : `无尽第 ${n} 波：高能异星潮汐涌来，敌军强度倍率 ×${hpMultiplier}！`;

  return {
    waveNumber: n,
    title,
    subtitle: `ENDLESS WAVE ${n}`,
    prepDuration: 38,
    isBossWave,
    isEndless: true,
    directions,
    hpMultiplier,
    damageMultiplier,
    speedMultiplier,
    groups,
    rewardScrap: 170 + endlessTier * 22,
    rewardCrystal: 42 + endlessTier * 8,
    rewardChronoShards: isSovereignWave ? 150 : isOverlordWave ? 80 : isBehemothWave ? 45 : 25,
    alertText,
  };
}

export function getWaveConfig(waveNumber: number): WaveConfig {
  if (waveNumber >= 1 && waveNumber <= CAMPAIGN_WAVES.length) {
    return CAMPAIGN_WAVES[waveNumber - 1];
  }
  return generateEndlessWave(waveNumber);
}
