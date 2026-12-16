// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Crisp Tactical SVG Icons & UI Formatting Helpers
// ============================================================================

import type {
  BiomeId,
  DifficultyId,
  GearSetId,
  GearSlot,
  MechId,
  SpawnDirection,
  SynergyTag,
  TowerConfig,
  TowerId,
  TowerTargetPriority,
  WeaponModeId,
} from '../data';

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatNum(n: number): string {
  const rounded = Math.round(n);
  if (Math.abs(rounded) >= 1_000_000) {
    return `${(rounded / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(rounded) >= 100_000) {
    return `${(rounded / 1_000).toFixed(1)}K`;
  }
  return rounded.toLocaleString('en-US');
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TOWER_ROLE_LABELS: Record<TowerConfig['role'], string> = {
  dps: '动能连射',
  aoe: '范围爆破',
  control: '寒霜控场',
  chain: '连锁雷击',
  defense: '重装壁垒',
  economy: '后勤增幅',
  sniper: '超远穿甲',
  drone: '无人机群',
};

export const TOWER_PRIORITY_LABELS: Record<TowerTargetPriority, string> = {
  nearest: '最近',
  strongest: '强敌',
  weakest: '残血',
  air_first: '防空',
};

export const WEAPON_SHORT_LABELS: Record<WeaponModeId, string> = {
  carbine: '卡宾',
  shotgun: '散弹',
  beam: '光束',
};

export const TAG_LABELS: Record<SynergyTag, string> = {
  weapon: '武器模组',
  tower: '炮塔协议',
  economy: '后勤经济',
  survival: '生存装甲',
};

export const DIRECTION_LABELS: Record<SpawnDirection, string> = {
  north: '北',
  south: '南',
  east: '东',
  west: '西',
  northeast: '东北',
  northwest: '西北',
  southeast: '东南',
  southwest: '西南',
};

export const DIFFICULTY_BADGES: Record<DifficultyId, string> = {
  normal: '标准协议',
  veteran: '绝境老兵',
  endless_rush: '余烬狂潮',
};

export const BIOME_HAZARD_TEXT: Record<BiomeId, string> = {
  ashen_flats: '危级 I',
  crystal_crater: '危级 II',
  sunken_relay: '危级 III',
  obsidian_rift: '危级 IV',
};

export const META_CATEGORY_LABELS: Record<'defense' | 'offense' | 'mobility' | 'logistics', string> = {
  defense: '防御',
  offense: '火力',
  mobility: '机动',
  logistics: '后勤',
};

export const MECH_SHORT_NAMES: Record<MechId, string> = {
  echo7: '回声七号',
  titan_x: '泰坦十号',
  valkyrie_9: '女武神九号',
  solaris_0: '曜阳零号',
};

export const MECH_ROLE_LABELS: Record<MechId, string> = {
  echo7: '工程先锋',
  titan_x: '重装堡垒',
  valkyrie_9: '幽灵猎手',
  solaris_0: '星穹指挥',
};

export const GEAR_SET_SHORT_NAMES: Record<GearSetId, string> = {
  dyson_sovereign: '戴森星穹',
  void_cataclysm: '虚空裂变',
  cryo_storm: '寒霜雷暴',
  titan_bastion: '泰坦壁垒',
};

export const EVOLUTION_TIER_BADGES: Record<0 | 1 | 2 | 3, string> = {
  0: 'MK-I',
  1: 'EVO I',
  2: 'EVO II',
  3: 'APEX',
};

export const EVOLUTION_STAGE_LABELS: Record<0 | 1 | 2 | 3, string> = {
  0: 'Lv.1 基准',
  1: 'Lv.4 进化 I',
  2: 'Lv.7 进化 II',
  3: 'Lv.10 巅峰',
};

export const ARMORY_SLOT_ORDER: readonly GearSlot[] = [
  'weapon_core',
  'chassis_armor',
  'back_unit',
  'tactical_chip',
];

export const ARMORY_SLOT_LABELS: Record<GearSlot, string> = {
  weapon_core: '主武模块',
  chassis_armor: '机甲护甲',
  back_unit: '背部挂载',
  tactical_chip: '战术核心',
};

export const ARMORY_FILTER_LABELS: Record<'all' | GearSlot, string> = {
  all: '全部',
  weapon_core: '主武',
  chassis_armor: '护甲',
  back_unit: '背部',
  tactical_chip: '芯片',
};

export const MECH_ICONS: Record<MechId, string> = {
  echo7: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3l6 3.5v5.5L12 21l-6-9V6.5L12 3z"/>
    <circle cx="12" cy="10" r="2.2"/>
    <path d="M8.5 15.5h7"/>
  </svg>`,

  titan_x: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 7l3-3h10l3 3v7l-4 6H8l-4-6V7z"/>
    <path d="M8 9h8v5H8z"/>
    <path d="M12 4v5M12 14v6"/>
  </svg>`,

  valkyrie_9: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3l2.5 7 7.5-3.5-5.5 8.5L12 21l-4.5-6L2 6.5 9.5 10 12 3z"/>
    <circle cx="12" cy="12" r="1.6" fill="currentColor"/>
  </svg>`,

  solaris_0: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="12,4.5 17.5,12 12,19.5 6.5,12"/>
    <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none"/>
    <path d="M12 1.8v2.2M12 20v2.2M2 12h2.2M19.8 12H22M4.8 4.8l1.6 1.6M17.6 17.6l1.6 1.6M19.2 4.8l-1.6 1.6M6.4 17.6l-1.6 1.6"/>
  </svg>`,
};

export const GEAR_SLOT_ICONS: Record<GearSlot, string> = {
  weapon_core: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="10" cy="10" r="6"/>
    <circle cx="10" cy="10" r="2" fill="currentColor"/>
    <path d="M10 2v3M10 15v3M2 10h3M15 10h3"/>
  </svg>`,

  chassis_armor: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 2.5l6.5 2.8v4.6c0 3.8-2.6 6.4-6.5 7.6-3.9-1.2-6.5-3.8-6.5-7.6V5.3L10 2.5z"/>
    <path d="M10 6v7.5M7 9.2h6"/>
  </svg>`,

  back_unit: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 5l-7 3.5 2.5 5 4.5-2 4.5 2 2.5-5L10 5z"/>
    <path d="M10 3v14"/>
    <path d="M7 15.5L5.5 18M13 15.5L14.5 18"/>
  </svg>`,

  tactical_chip: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="5.5" y="5.5" width="9" height="9" rx="1.5"/>
    <rect x="8.2" y="8.2" width="3.6" height="3.6" fill="currentColor" stroke="none"/>
    <path d="M8 2.5v3M12 2.5v3M8 14.5v3M12 14.5v3M2.5 8h3M2.5 12h3M14.5 8h3M14.5 12h3"/>
  </svg>`,
};

export const TOWER_ICONS: Record<TowerId, string> = {
  pulse_turret: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 19h14"/>
    <path d="M8 19l1.5-6h5L16 19"/>
    <rect x="8" y="8" width="8" height="5" rx="1"/>
    <path d="M12 8V3"/>
    <path d="M16 10.5h5"/>
  </svg>`,

  plasma_mortar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 20h16"/>
    <path d="M7 20l2-5h6l2 5"/>
    <path d="M10 15l5-9 3 1.8-5 7.2"/>
    <circle cx="18" cy="4.5" r="1.5" fill="currentColor"/>
  </svg>`,

  cryo_pylon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 2v20"/>
    <path d="M4.5 6.5l15 11"/>
    <path d="M19.5 6.5l-15 11"/>
    <path d="M9.5 4.5L12 7l2.5-2.5"/>
    <path d="M9.5 19.5L12 17l2.5 2.5"/>
    <circle cx="12" cy="12" r="2.2"/>
  </svg>`,

  arc_tesla: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M13 2L6 13h5l-1 9 8-12h-5l0-8z"/>
  </svg>`,

  alloy_wall: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3l8 3.5v6c0 4.6-3.3 7.8-8 9-4.7-1.2-8-4.4-8-9v-6L12 3z"/>
    <path d="M12 7v10"/>
    <path d="M8 11h8"/>
  </svg>`,

  solar_collector: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="10" r="3.5"/>
    <path d="M12 3v2"/>
    <path d="M5 10H3"/>
    <path d="M21 10h-2"/>
    <path d="M7 5L5.6 3.6"/>
    <path d="M17 5l1.4-1.4"/>
    <path d="M6 17h12l-2 4H8l-2-4z"/>
  </svg>`,

  railgun_spire: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 20h14"/>
    <path d="M8.5 20V5.5"/>
    <path d="M15.5 20V5.5"/>
    <path d="M8.5 14h7"/>
    <path d="M8.5 9.5h7"/>
    <path d="M12.6 2.5L10.3 7h2.4l-1.3 4.2 3.3-5.2h-2.3l.2-3.5z" fill="currentColor" stroke="none"/>
  </svg>`,

  drone_hub: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="12,5 18,8.5 18,15.5 12,19 6,15.5 6,8.5"/>
    <circle cx="12" cy="12" r="2.1"/>
    <path d="M8.5 8.5L5 5M15.5 8.5L19 5M8.5 15.5L5 19M15.5 15.5L19 19"/>
    <circle cx="4.5" cy="4.5" r="1.4"/>
    <circle cx="19.5" cy="4.5" r="1.4"/>
    <circle cx="4.5" cy="19.5" r="1.4"/>
    <circle cx="19.5" cy="19.5" r="1.4"/>
  </svg>`,
};

export const WEAPON_ICONS: Record<WeaponModeId, string> = {
  carbine: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M2.5 10h11"/>
    <path d="M13.5 10l4-1.2v2.4l-4-1.2z" fill="currentColor" stroke="none"/>
    <path d="M5 10l-1.5 4.2h2.4L7.2 10"/>
    <path d="M7.5 7.5h4.5v2.5H7.5z"/>
    <path d="M9.5 10v3.2"/>
  </svg>`,

  shotgun: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M2.5 11.5h7.5v-3H2.5z"/>
    <path d="M4.5 11.5l-1.5 3.8"/>
    <path d="M12 10l5.5-4"/>
    <path d="M12.2 10h5.8"/>
    <path d="M12 10l5.5 4"/>
    <circle cx="17.5" cy="6" r="1" fill="currentColor" stroke="none"/>
    <circle cx="18" cy="10" r="1" fill="currentColor" stroke="none"/>
    <circle cx="17.5" cy="14" r="1" fill="currentColor" stroke="none"/>
  </svg>`,

  beam: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="2" y="7.5" width="4.5" height="5" rx="1"/>
    <path d="M6.5 10h11" stroke-width="2.2"/>
    <path d="M14.5 5.5l1.5 2M14.5 14.5l1.5-2M17.5 10l.8-2.5M17.5 10l.8 2.5"/>
  </svg>`,
};

export const UI_ICONS = {
  scrap: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
    <polygon points="10,2 17,6 17,14 10,18 3,14 3,6"/>
    <circle cx="10" cy="10" r="2.8"/>
  </svg>`,

  crystal: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
    <polygon points="10,1.5 16.5,7.5 10,18.5 3.5,7.5"/>
    <path d="M3.5 7.5h13"/>
    <path d="M10 1.5v17"/>
  </svg>`,

  chrono: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
    <path d="M5 2.5h10"/>
    <path d="M5 17.5h10"/>
    <path d="M6.5 2.5c0 4 3.5 5 3.5 7.5s-3.5 3.5-3.5 7.5"/>
    <path d="M13.5 2.5c0 4-3.5 5-3.5 7.5s3.5 3.5 3.5 7.5"/>
  </svg>`,

  beacon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
    <path d="M10 2l5.5 7.5L10 18 4.5 9.5 10 2z"/>
    <circle cx="10" cy="9.5" r="2" fill="currentColor"/>
  </svg>`,

  dash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 12h11"/>
    <path d="M12 6l7 6-7 6"/>
    <path d="M3 7h5"/>
    <path d="M3 17h5"/>
  </svg>`,

  orbital: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="7"/>
    <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
    <path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>
  </svg>`,

  overclock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M13 3L5 14h6l-1 7 9-11h-6l0-7z"/>
  </svg>`,

  autoaim: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
    <path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>`,

  pause: `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <rect x="4.5" y="3.5" width="3.8" height="13" rx="1"/>
    <rect x="11.7" y="3.5" width="3.8" height="13" rx="1"/>
  </svg>`,

  soundOn: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3.5 7.5H7l4-3.5v12L7 12.5H3.5v-5z"/>
    <path d="M14 7.2a4.2 4.2 0 010 5.6"/>
    <path d="M16.2 5a7 7 0 010 10"/>
  </svg>`,

  soundOff: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3.5 7.5H7l4-3.5v12L7 12.5H3.5v-5z"/>
    <path d="M14 7.5l4 5"/>
    <path d="M18 7.5l-4 5"/>
  </svg>`,

  wrench: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12.7 3.8a4.2 4.2 0 00-4.9 5.5L3.3 13.8a1.6 1.6 0 002.3 2.3l4.5-4.5a4.2 4.2 0 005.5-4.9l-2.3 2.3-2-2 2.4-2.2z"/>
  </svg>`,

  codex: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 3.5h9.5A2.5 2.5 0 0116 6v10.5H6.5A2.5 2.5 0 004 19V3.5z"/>
    <path d="M7.5 7.5h5M7.5 11h5"/>
  </svg>`,

  settings: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="10" cy="10" r="2.8"/>
    <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"/>
  </svg>`,

  phoenix: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 3c2.5 2.5 6 3.5 7 7-2.2.2-3.8 1.2-5 2.5 0 1.8-.8 3.5-2 4.5-1.2-1-2-2.7-2-4.5-1.2-1.3-2.8-2.3-5-2.5 1-3.5 4.5-4.5 7-7z"/>
  </svg>`,

  power: `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path d="M11.6 1.8L4.5 11h4.6l-1.1 7.2 7.5-9.5h-4.7l.8-6.9z"/>
  </svg>`,

  armory: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6.5 3.5h7l2.5 3-2 3.5V16a1.5 1.5 0 01-1.5 1.5h-5A1.5 1.5 0 016 16v-6L4 6.5l2.5-3z"/>
    <path d="M8.5 7.5h3v3h-3z"/>
    <path d="M10 10.5v4.5"/>
  </svg>`,
} as const;
