// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Industrial Power Grid Constants, Multi-Mode Weapons & Capturable World Relays
// Coordinate Convention: Three.js Y-Up (+X = East, -X = West, -Z = North, +Z = South)
// ============================================================================

import type {
  EliteAffixConfig,
  EliteAffixId,
  WeaponModeConfig,
  WeaponModeId,
  WorldRelayConfig,
} from './types';

// ----------------------------------------------------------------------------
// Industrial Power Grid Tuning Constants
// ----------------------------------------------------------------------------

export const POWER_CONSTANTS = {
  /** Base MW supplied by the Ark Beacon reactor before Solar Collectors or Relays */
  beaconBasePowerMw: 45,
  /** Maximum conduit link distance (m) between power nodes & towers */
  powerLinkRange: 18,
  /** Supply/Demand ratio threshold (>= 120%) that triggers Grid Overdrive */
  surplusOverdriveRatio: 1.2,
  /** Bonus attack speed (+15%) granted to all powered towers during Grid Overdrive */
  surplusFireRateBonus: 0.15,
  /** Minimum operating efficiency floor (55%) during severe grid brownout */
  lowPowerMinEfficiency: 0.55,
} as const;

// ----------------------------------------------------------------------------
// ECHO-7 Multi-Mode Exosuit Weapon Configurations
// ----------------------------------------------------------------------------

export const WEAPON_MODES: Record<WeaponModeId, WeaponModeConfig> = {
  carbine: {
    id: 'carbine',
    name: '脉冲步枪',
    callsign: 'MK-IV PULSE',
    hotkey: 'Z',
    description: '射得远又准的全能步枪，平时清怪、点杀远程怪都顺手。',
    accentColor: '#38bdf8',
    damageMult: 1.0,
    fireRateMult: 1.0,
    range: 24,
    pelletCount: 1,
    spreadRad: 0.03,
    armorIgnore: 0.15,
    miningMult: 1.0,
    isContinuousBeam: false,
    knockback: 0.8,
  },

  shotgun: {
    id: 'shotgun',
    name: '爆裂霰弹',
    callsign: 'BREACHER-6',
    hotkey: 'C',
    description: '近身一枪喷 6 发子弹还带强力击退，贴脸清怪保命神器。',
    accentColor: '#fb923c',
    damageMult: 0.44,
    fireRateMult: 0.48,
    range: 14.5,
    pelletCount: 6,
    spreadRad: 0.34,
    armorIgnore: 0.1,
    miningMult: 1.15,
    isContinuousBeam: false,
    knockback: 3.6,
  },

  beam: {
    id: 'beam',
    name: '采矿激光',
    callsign: 'HELIO-CUTTER',
    hotkey: 'V',
    description: '持续激光束：挖矿速度快 2.4 倍，打怪还能无视 65% 护甲。',
    accentColor: '#22d3ee',
    damageMult: 0.34,
    fireRateMult: 3.2,
    range: 20,
    pelletCount: 1,
    spreadRad: 0,
    armorIgnore: 0.65,
    miningMult: 2.4,
    isContinuousBeam: true,
    knockback: 0,
  },
};

export const WEAPON_MODE_LIST: readonly WeaponModeConfig[] = [
  WEAPON_MODES.carbine,
  WEAPON_MODES.shotgun,
  WEAPON_MODES.beam,
];

// ----------------------------------------------------------------------------
// Capturable Ancient Wasteland Relays (Verified >= 10m from all FIELD_LOGS)
// ----------------------------------------------------------------------------

export const WORLD_RELAYS: readonly WorldRelayConfig[] = [
  {
    id: 'relay_crystal',
    name: '晶核发电站',
    callsign: 'RELAY-CRYSTAL',
    biomeId: 'crystal_crater',
    // Nearest FIELD_LOG: log_crystal_01 [42, -36] -> 10.20m; log_crystal_02 [64, -58] -> 23.32m
    worldPos: [44, -46],
    captureSeconds: 5.0,
    powerBonusMw: 30,
    waveScrapBonus: 20,
    waveCrystalBonus: 12,
    accentColor: '#22d3ee',
    description: '占下来永久多 +30 电力，每波白送 20 废料和 12 晶核。',
  },
  {
    id: 'relay_sunken',
    name: '沉没补给站',
    callsign: 'RELAY-SUNKEN',
    biomeId: 'sunken_relay',
    // Adjusted from [-46, 44] (6.32m to log_relay_01) to [-54, 44] -> 14.14m to log_relay_01 [-40, 42], 16.97m to log_relay_02 [-66, 56]
    worldPos: [-54, 44],
    captureSeconds: 5.5,
    powerBonusMw: 35,
    waveScrapBonus: 45,
    waveCrystalBonus: 6,
    accentColor: '#38bdf8',
    description: '占下来永久多 +35 电力，每波白送 45 废料和 6 晶核。',
  },
  {
    id: 'relay_ashen_bastion',
    name: '西北重炮堡',
    callsign: 'BASTION-ASHEN',
    biomeId: 'ashen_flats',
    // Wide-open clearing: >=12.2m from all overpasses, >=12.6m from FIELD_LOGS [-38,-34] & [-62,-52]
    worldPos: [-34, -46],
    captureSeconds: 4.0,
    powerBonusMw: 15,
    waveScrapBonus: 18,
    waveCrystalBonus: 4,
    accentColor: '#fb923c',
    description: '占下来永久多 +15 电力且每波送资源，还会自动用 36m 重炮帮你轰西北怪。',
    isDefenseBastion: true,
    turretRange: 36,
    turretDamage: 88,
    turretFireRate: 1.15,
  },
  {
    id: 'relay_obsidian_bastion',
    name: '东南狙击堡',
    callsign: 'BASTION-OBSIDIAN',
    biomeId: 'obsidian_rift',
    // Nearest FIELD_LOG: [46, 44] -> 16.12m; [68, 62] -> 30.26m
    worldPos: [38, 58],
    captureSeconds: 4.5,
    powerBonusMw: 20,
    waveScrapBonus: 15,
    waveCrystalBonus: 10,
    accentColor: '#c084fc',
    description: '占下来永久多 +20 电力且每波送资源，还会自动用 40m 轨道炮点杀东南大怪。',
    isDefenseBastion: true,
    turretRange: 40,
    turretDamage: 145,
    turretFireRate: 0.72,
  },
];

// ----------------------------------------------------------------------------
// V7: Orbital Ark Superweapon (天基恒星裂解炮) & Elite Affixes (精英变异体)
// ----------------------------------------------------------------------------

export const SUPERWEAPON_CONSTANTS = {
  maxCharge: 100,
  passiveChargePerSec: 0.9,
  overdriveBonusChargePerSec: 0.75,
  killCharge: 2.2,
  eliteKillCharge: 7.0,
  bossKillCharge: 35.0,
  baseDamage: 1450,
  beamRadius: 11.5,
  durationSec: 2.6,
} as const;

export const ELITE_AFFIXES: Record<EliteAffixId, EliteAffixConfig> = {
  overcharged: {
    id: 'overcharged',
    label: '精英·狂暴',
    accentColor: '#f59e0b',
    hpMult: 1.65,
    speedMult: 1.12,
    damageMult: 1.35,
    armorBonus: 0.08,
    bonusCrystal: 6,
    bonusXp: 42,
    bonusChrono: 6,
  },
  frost_carapace: {
    id: 'frost_carapace',
    label: '精英·厚甲',
    accentColor: '#38bdf8',
    hpMult: 1.95,
    speedMult: 0.98,
    damageMult: 1.18,
    armorBonus: 0.16,
    bonusCrystal: 7,
    bonusXp: 45,
    bonusChrono: 7,
  },
  swift_hunter: {
    id: 'swift_hunter',
    label: '精英·疾风',
    accentColor: '#e879f9',
    hpMult: 1.5,
    speedMult: 1.28,
    damageMult: 1.25,
    armorBonus: 0.05,
    bonusCrystal: 6,
    bonusXp: 40,
    bonusChrono: 6,
  },
};

export const ELITE_AFFIX_LIST: readonly EliteAffixConfig[] = [
  ELITE_AFFIXES.overcharged,
  ELITE_AFFIXES.frost_carapace,
  ELITE_AFFIXES.swift_hunter,
];
