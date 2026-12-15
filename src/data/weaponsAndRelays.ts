// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Industrial Power Grid Constants, Multi-Mode Weapons & Capturable World Relays
// Coordinate Convention: Three.js Y-Up (+X = East, -X = West, -Z = North, +Z = South)
// ============================================================================

import type { WeaponModeConfig, WeaponModeId, WorldRelayConfig } from './types';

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
    name: '脉冲卡宾',
    callsign: 'MK-IV PULSE',
    hotkey: 'Z',
    description: '高射速均衡脉冲步枪，射程远、弹道精准，适合全距离持续压制与点杀远程虫群。',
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
    name: '散射霰弹',
    callsign: 'BREACHER-6',
    hotkey: 'C',
    description: '近距6弹丸扇形爆裂散射，附带强力击退冲击，瞬间撕裂近身虫潮与相位猎杀者。',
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
    name: '采掘激光',
    callsign: 'HELIO-CUTTER',
    hotkey: 'V',
    description: '持续聚焦工业切割光束，对废土矿脉具备2.4倍极速采集效率，并融穿65%重甲防御。',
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
    name: '晶簇聚能中继塔',
    callsign: 'RELAY-CRYSTAL',
    biomeId: 'crystal_crater',
    // Nearest FIELD_LOG: log_crystal_01 [42, -36] -> 10.20m; log_crystal_02 [64, -58] -> 23.32m
    worldPos: [44, -46],
    captureSeconds: 5.0,
    powerBonusMw: 30,
    waveScrapBonus: 20,
    waveCrystalBonus: 12,
    accentColor: '#22d3ee',
    description: '占领晶簇陨坑的战前地热晶能中继站，永久并网 +30 MW 电力并每波额外回传废料与高纯以太晶核。',
  },
  {
    id: 'relay_sunken',
    name: '沉没轨道补给中继',
    callsign: 'RELAY-SUNKEN',
    biomeId: 'sunken_relay',
    // Adjusted from [-46, 44] (6.32m to log_relay_01) to [-54, 44] -> 14.14m to log_relay_01 [-40, 42], 16.97m to log_relay_02 [-66, 56]
    worldPos: [-54, 44],
    captureSeconds: 5.5,
    powerBonusMw: 35,
    waveScrapBonus: 45,
    waveCrystalBonus: 6,
    accentColor: '#38bdf8',
    description: '重启沉没中继站的地下聚变阵列，永久并网 +35 MW 电力并每波向曙光前哨空投大量废金属与晶核补给。',
  },
];
