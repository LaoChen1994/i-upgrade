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
  void_cataclysm: '虚空爆炸',
  cryo_storm: '冰雷连锁',
  titan_bastion: '重甲守城',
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
  weapon_core: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" fill="currentColor" fill-opacity="0.12" stroke-opacity="0.55"/>
    <circle cx="10" cy="10" r="4.2"/>
    <circle cx="10" cy="10" r="1.6" fill="currentColor" stroke="none"/>
    <path d="M10 2.5v2.6M10 14.9v2.6M2.5 10h2.6M14.9 10h2.6"/>
  </svg>`,

  chassis_armor: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 2l6.8 2.8v4.8c0 4-2.8 6.8-6.8 8.2-4-1.4-6.8-4.2-6.8-8.2V4.8L10 2z" fill="currentColor" fill-opacity="0.14"/>
    <path d="M10 5.4l3.8 1.6v2.8c0 2.2-1.5 3.8-3.8 4.6-2.3-.8-3.8-2.4-3.8-4.6V7L10 5.4z" fill="currentColor" fill-opacity="0.22"/>
    <path d="M10 5.5v9M6.8 9.2h6.4"/>
  </svg>`,

  back_unit: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 4.5l-7.5 3.6 2.6 5.4 4.9-2.2 4.9 2.2 2.6-5.4L10 4.5z" fill="currentColor" fill-opacity="0.16"/>
    <path d="M10 2.5v13.5"/>
    <path d="M6.8 14.8L5.2 18M13.2 14.8L14.8 18M10 15.8v2.2"/>
  </svg>`,

  tactical_chip: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="6,4.5 14,4.5 15.5,6 15.5,14 14,15.5 6,15.5 4.5,14 4.5,6" fill="currentColor" fill-opacity="0.14"/>
    <polygon points="10,7 13,10 10,13 7,10" fill="currentColor" fill-opacity="0.7" stroke="none"/>
    <path d="M7.5 2v2.5M12.5 2v2.5M7.5 15.5V18M12.5 15.5V18M2 7.5h2.5M2 12.5h2.5M15.5 7.5H18M15.5 12.5H18"/>
  </svg>`,
};

export const TOWER_ICONS: Record<TowerId, string> = {
  pulse_turret: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="3.5,36 36.5,36 34.5,38.5 5.5,38.5" fill="#060a12"/>
    <polygon points="4.5,36 7.5,27.5 28.5,27.5 31.5,36" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="20.5,27.5 28.5,27.5 31.5,36 22.5,36" fill="#162032"/>
    <polygon points="7.8,27.5 28.2,27.5 26.8,30.2 9.2,30.2" fill="#475569"/>
    <polygon points="8.2,27.6 27.8,27.6 27.4,28.7 8.6,28.7" fill="#cbd5e1"/>
    <rect x="10.5" y="31.8" width="4.4" height="2.1" rx="0.4" fill="#080d17"/>
    <rect x="16.8" y="31.8" width="4.4" height="2.1" rx="0.4" fill="#080d17"/>
    <polygon points="18,13.6 34.8,8.8 36.3,13.2 19.5,18" fill="#060a12"/>
    <polygon points="18.6,14.2 34.1,9.7 35.2,12.8 19.7,17.3" fill="#334155"/>
    <polygon points="18.6,14.2 34.1,9.7 34.5,10.8 19,15.3" fill="#cbd5e1"/>
    <polygon points="19.3,16.2 34.8,11.7 35.2,12.8 19.7,17.3" fill="#162032"/>
    <polygon points="19.5,19 34.8,14.6 36.2,18.8 20.9,23.2" fill="#060a12"/>
    <polygon points="20.1,19.6 34.1,15.5 35.1,18.4 21.1,22.5" fill="#27364f"/>
    <polygon points="20.1,19.6 34.1,15.5 34.4,16.5 20.4,20.6" fill="#94a3b8"/>
    <polygon points="26.2,11.4 29.1,10.5 31.6,19.6 28.7,20.5" fill="#475569" stroke="#060a12" stroke-width="0.95"/>
    <polygon points="26.7,11.6 28.4,11.1 29.3,14.4 27.6,14.9" fill="#cbd5e1"/>
    <polygon points="34.4,9.8 39.6,6.8 37.8,11.4 39.8,12.8 35,12.9" fill="currentColor"/>
    <polygon points="35.1,10.6 38.2,8.8 37.1,11.5 35.3,12.1" fill="#ffffff" fill-opacity="0.9"/>
    <polygon points="34.2,15.8 39,13.6 37.6,17 39.4,18.2 34.6,18.3" fill="currentColor"/>
    <polygon points="34.8,16.4 37.5,15.2 36.7,17.2 35,17.5" fill="#ffffff" fill-opacity="0.86"/>
    <polygon points="5,27.5 5,15 10.6,10.2 22.6,10.2 25.8,14.2 25.8,25 22,27.5" fill="#27364f" stroke="#060a12" stroke-width="1.3" stroke-linejoin="round"/>
    <polygon points="5.7,15.4 10.8,10.9 22.3,10.9 25,14.1 20.8,16.2 6.6,16.2" fill="#475569"/>
    <polygon points="10.8,10.9 22.3,10.9 21.8,12.2 11.3,12.2" fill="#cbd5e1"/>
    <polygon points="17,16.2 25.1,14.2 25.1,24.7 21.8,26.9 17,26.9" fill="#162032"/>
    <rect x="16" y="19" width="6.2" height="2.4" rx="0.6" fill="#080d17"/>
    <rect x="16.6" y="19.5" width="5" height="1.4" rx="0.4" fill="currentColor"/>
    <rect x="17.6" y="19.8" width="3" height="0.7" fill="#ffffff" fill-opacity="0.82"/>
    <circle cx="9.2" cy="22.6" r="5.4" fill="#162032" stroke="#060a12" stroke-width="1.2"/>
    <circle cx="8.9" cy="22.3" r="3.8" fill="#334155"/>
    <path d="M5.8 21.2a3.5 3.5 0 0 1 5.1-2" stroke="#94a3b8" stroke-width="1.15" stroke-linecap="round"/>
    <circle cx="9.2" cy="22.6" r="1.8" fill="#080d17"/>
    <circle cx="9.2" cy="22.6" r="1" fill="currentColor"/>
    <polygon points="10.2,10.4 11.6,5.6 19,5.6 20.2,10.4" fill="#1e293b" stroke="#060a12" stroke-width="1.15" stroke-linejoin="round"/>
    <rect x="12.1" y="6.1" width="6.4" height="1" fill="#94a3b8"/>
    <rect x="12.6" y="7.7" width="6.2" height="2.1" rx="0.6" fill="currentColor"/>
    <rect x="13.9" y="8.2" width="3.6" height="0.95" fill="#ffffff" fill-opacity="0.9"/>
  </svg>`,

  plasma_mortar: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="3,36 37,36 35,38.5 5,38.5" fill="#060a12"/>
    <circle cx="31.2" cy="9.2" r="7.2" fill="currentColor" fill-opacity="0.24"/>
    <path d="M23 5A10.4 10.4 0 0 1 35.8 16.6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-opacity="0.75"/>
    <polygon points="3.5,36 7.5,27.8 32.5,27.8 36.5,36" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="24.5,27.8 32.5,27.8 36.5,36 28,36" fill="#162032"/>
    <polygon points="13.2,36 15.2,31.6 24.8,31.6 26.8,36" fill="#080d17"/>
    <polygon points="7.8,27.8 32.2,27.8 30.6,30.4 9.4,30.4" fill="#475569"/>
    <rect x="8.6" y="27.9" width="22.8" height="1.1" fill="#cbd5e1"/>
    <circle cx="8.2" cy="33.4" r="1.2" fill="#080d17"/>
    <circle cx="31.8" cy="33.4" r="1.2" fill="#080d17"/>
    <polygon points="20.6,28.2 26.4,20.2 29.2,21.8 24,28.2" fill="#94a3b8" stroke="#060a12" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="22.2,28.2 27.6,21 29.2,21.8 24,28.2" fill="#475569"/>
    <polygon points="8.4,28.2 11.4,21.4 14.4,22.8 12,28.2" fill="#334155" stroke="#060a12" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="9.6,25.6 22.2,12.8 28.8,19.4 16.2,30.6" fill="#27364f" stroke="#060a12" stroke-width="1.3" stroke-linejoin="round"/>
    <polygon points="9.8,25.4 22.2,13 25.5,16.3 13,28" fill="#475569"/>
    <polygon points="11.2,24.4 22,13.6 23,14.6 12.2,25.4" fill="#cbd5e1"/>
    <polygon points="13,28 25.5,16.3 28.6,19.4 16.2,30.4" fill="#162032"/>
    <polygon points="15.4,22.4 21.2,16.6 23.2,18.6 17.4,24.4" fill="#080d17"/>
    <polygon points="16.1,22.3 21.1,17.3 22.4,18.6 17.4,23.6" fill="currentColor"/>
    <polygon points="17,22.1 20.8,18.3 21.5,19 17.7,22.8" fill="#ffffff" fill-opacity="0.82"/>
    <polygon points="7.8,24.4 13,19.2 18.8,25 13.6,30.2" fill="#334155" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="8.6,24.4 13,20 15.8,22.8 11.4,27.2" fill="#64748b"/>
    <polygon points="20.4,11.6 23.2,9.2 31.4,17.4 29,20.2" fill="#334155" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="20.8,11.6 23.2,9.6 27,13.4 24.6,15.4" fill="#94a3b8"/>
    <polygon points="23.4,10.2 30.4,17.2 29,18.6 22,11.6" fill="currentColor"/>
    <circle cx="31.2" cy="9.2" r="4.6" fill="currentColor"/>
    <circle cx="30.7" cy="8.7" r="2.4" fill="#ffffff" fill-opacity="0.9"/>
    <polygon points="36.6,3 38.2,4.6 36.6,6.2 35,4.6" fill="currentColor"/>
    <polygon points="24.2,2.2 25.4,3.4 24.2,4.6 23,3.4" fill="#ffffff" fill-opacity="0.82"/>
  </svg>`,

  cryo_pylon: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="6,36 34,36 32,38.5 8,38.5" fill="#060a12"/>
    <polygon points="20,2.2 28.8,14 26.2,28.5 13.8,28.5 11.2,14" fill="currentColor" fill-opacity="0.22"/>
    <polygon points="6.5,36 9.5,29.5 30.5,29.5 33.5,36" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="21.5,29.5 30.5,29.5 33.5,36 23.5,36" fill="#162032"/>
    <polygon points="9.6,29.5 30.4,29.5 28.6,31.6 11.4,31.6" fill="#475569"/>
    <rect x="10.2" y="29.6" width="19.6" height="1" fill="#cbd5e1"/>
    <polygon points="5.5,30.5 7,14.2 12.2,10.8 13.2,30.5" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="7.2,14.4 12,11.2 12.3,13.4 8.2,16.2" fill="#cbd5e1"/>
    <rect x="8.2" y="17.8" width="3.3" height="1.7" fill="#080d17"/>
    <rect x="8" y="21.2" width="3.5" height="1.7" fill="#080d17"/>
    <rect x="7.8" y="24.6" width="3.7" height="1.7" fill="#080d17"/>
    <polygon points="34.5,30.5 33,14.2 27.8,10.8 26.8,30.5" fill="#162032" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="32.8,14.4 28,11.2 27.7,13.4 31.8,16.2" fill="#64748b"/>
    <rect x="28.5" y="17.8" width="3.3" height="1.7" fill="#080d17"/>
    <rect x="28.5" y="21.2" width="3.5" height="1.7" fill="#080d17"/>
    <rect x="28.5" y="24.6" width="3.7" height="1.7" fill="#080d17"/>
    <polygon points="20,3.8 13.2,14.6 15.6,28.2 20,30.2" fill="currentColor"/>
    <polygon points="20,3.8 26.8,14.6 24.4,28.2 20,30.2" fill="currentColor" fill-opacity="0.68"/>
    <polygon points="20,3.8 26.8,14.6 24.4,28.2 20,30.2 15.6,28.2 13.2,14.6" stroke="#060a12" stroke-width="1.15" stroke-linejoin="round"/>
    <polygon points="20,5.2 15.2,14.6 20,17.2" fill="#ffffff" fill-opacity="0.56"/>
    <polygon points="20,11.2 23.3,17.2 20,23.2 16.7,17.2" fill="#ffffff" fill-opacity="0.84"/>
    <polygon points="11.8,26.4 28.2,26.4 29.2,30.5 10.8,30.5" fill="#334155" stroke="#060a12" stroke-width="1.15" stroke-linejoin="round"/>
    <rect x="12.4" y="26.8" width="15.2" height="1.1" fill="#cbd5e1"/>
    <rect x="17" y="28.2" width="6" height="1.6" rx="0.4" fill="currentColor"/>
    <polygon points="1.8,18 5.2,14.6 5.2,16.8 3.6,18 5.2,19.2 5.2,21.4" fill="currentColor"/>
    <polygon points="38.2,18 34.8,14.6 34.8,16.8 36.4,18 34.8,19.2 34.8,21.4" fill="currentColor"/>
    <polygon points="8.2,6.4 13.4,5.2 11.4,8.2" fill="currentColor"/>
    <polygon points="31.8,6.4 26.6,5.2 28.6,8.2" fill="currentColor"/>
  </svg>`,

  arc_tesla: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="6,36 34,36 32,38.5 8,38.5" fill="#060a12"/>
    <circle cx="20" cy="9" r="7.5" fill="currentColor" fill-opacity="0.24"/>
    <polygon points="6.5,36 10,27.5 30,27.5 33.5,36" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="21,27.5 30,27.5 33.5,36 23,36" fill="#162032"/>
    <polygon points="10,27.5 30,27.5 28.6,29.6 11.4,29.6" fill="#475569"/>
    <rect x="10.8" y="27.6" width="18.4" height="1" fill="#cbd5e1"/>
    <rect x="15" y="31.2" width="10" height="3.2" rx="0.6" fill="#080d17"/>
    <rect x="16.8" y="32.2" width="6.4" height="1.3" fill="currentColor"/>
    <rect x="17.4" y="11" width="5.2" height="17" fill="#1e293b" stroke="#060a12" stroke-width="1.1"/>
    <rect x="18" y="11.5" width="1.6" height="16" fill="#475569"/>
    <rect x="10.5" y="23.4" width="19" height="3.2" rx="1.2" fill="#27364f" stroke="#060a12" stroke-width="1.1"/>
    <rect x="11.5" y="23.8" width="17" height="1" rx="0.4" fill="#cbd5e1"/>
    <rect x="13" y="26.2" width="14" height="1.1" fill="currentColor" fill-opacity="0.72"/>
    <rect x="12.5" y="19" width="15" height="3" rx="1.1" fill="#334155" stroke="#060a12" stroke-width="1.1"/>
    <rect x="13.5" y="19.4" width="13" height="1" rx="0.4" fill="#cbd5e1"/>
    <rect x="14.5" y="21.7" width="11" height="1.1" fill="currentColor" fill-opacity="0.8"/>
    <rect x="14.5" y="14.8" width="11" height="2.8" rx="1" fill="#334155" stroke="#060a12" stroke-width="1.1"/>
    <rect x="15.3" y="15.2" width="9.4" height="0.9" rx="0.4" fill="#cbd5e1"/>
    <polygon points="15.8,12 24.2,12 22.8,14.6 17.2,14.6" fill="#475569" stroke="#060a12" stroke-width="1"/>
    <circle cx="20" cy="9" r="4.6" fill="currentColor"/>
    <circle cx="19.2" cy="8.2" r="2.3" fill="#ffffff" fill-opacity="0.9"/>
    <polygon points="15.4,8.4 8.2,11 11.2,14.4 3.2,20.8 8.6,18 6.6,23.2 12.6,16.4 9.8,14.4 15.8,10.4" fill="currentColor"/>
    <polygon points="14.6,9.2 9.8,11.3 11.8,13.6 7.4,17.4 10.6,14.2 8.8,12.1 14.4,9.8" fill="#ffffff" fill-opacity="0.82"/>
    <polygon points="24.6,8.4 31.8,11 28.8,14.4 36.8,20.8 31.4,18 33.4,23.2 27.4,16.4 30.2,14.4 24.2,10.4" fill="currentColor"/>
    <polygon points="25.4,9.2 30.2,11.3 28.2,13.6 32.6,17.4 29.4,14.2 31.2,12.1 25.6,9.8" fill="#ffffff" fill-opacity="0.82"/>
    <polygon points="20,1.2 21.8,4.2 18.2,4.2" fill="currentColor"/>
  </svg>`,

  alloy_wall: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="2.5,35.5 37.5,35.5 35.5,38.5 4.5,38.5" fill="#060a12"/>
    <polygon points="3.5,14.5 7.6,6.4 20,3.2 32.4,6.4 36.5,14.5 36.5,17.5 3.5,17.5" fill="currentColor" fill-opacity="0.28"/>
    <polygon points="4.2,14.2 8.2,7.2 20,4.2 31.8,7.2 35.8,14.2 33.4,15.4 30.2,9.5 20,6.8 9.8,9.5 6.6,15.4" fill="currentColor"/>
    <polygon points="8.2,7.2 20,4.2 31.8,7.2 30.9,8.7 20,5.8 9.1,8.7" fill="#ffffff" fill-opacity="0.92"/>
    <rect x="11.2" y="9.2" width="1.6" height="4.2" fill="#ffffff" fill-opacity="0.55"/>
    <rect x="27.2" y="9.2" width="1.6" height="4.2" fill="#ffffff" fill-opacity="0.55"/>
    <polygon points="3.5,35.5 3.5,17 7.5,13 32.5,13 36.5,17 36.5,35.5" fill="#27364f" stroke="#060a12" stroke-width="1.3" stroke-linejoin="round"/>
    <polygon points="23.5,13 32.5,13 36.5,17 36.5,35.5 23.5,35.5" fill="#162032"/>
    <polygon points="5,18 8.5,14.5 14.4,14.5 14.4,32.2 5,32.2" fill="#334155" stroke="#060a12" stroke-width="1"/>
    <polygon points="5.5,18 8.7,14.9 14.1,14.9 14.1,16.1 9.1,16.1 6.4,18.8" fill="#cbd5e1"/>
    <polygon points="25.6,14.5 31.5,14.5 35,18 35,32.2 25.6,32.2" fill="#1e293b" stroke="#060a12" stroke-width="1"/>
    <polygon points="25.9,14.9 31.3,14.9 34.5,18 33.6,18.8 30.9,16.1 25.9,16.1" fill="#64748b"/>
    <circle cx="8.2" cy="20.2" r="1.25" fill="#060a12"/>
    <circle cx="7.9" cy="19.9" r="0.45" fill="#cbd5e1"/>
    <circle cx="8.2" cy="29.4" r="1.25" fill="#060a12"/>
    <circle cx="7.9" cy="29.1" r="0.45" fill="#cbd5e1"/>
    <circle cx="31.8" cy="20.2" r="1.25" fill="#060a12"/>
    <circle cx="31.5" cy="19.9" r="0.45" fill="#94a3b8"/>
    <circle cx="31.8" cy="29.4" r="1.25" fill="#060a12"/>
    <circle cx="31.5" cy="29.1" r="0.45" fill="#94a3b8"/>
    <polygon points="14.4,11.4 25.6,11.4 27.2,15 26,35.5 14,35.5 12.8,15" fill="#334155" stroke="#060a12" stroke-width="1.3" stroke-linejoin="round"/>
    <polygon points="20,11.4 25.6,11.4 27.2,15 26,35.5 20,35.5" fill="#1e293b"/>
    <polygon points="15,12.1 25,12.1 26.1,14.9 20,17.8 13.9,14.9" fill="#64748b"/>
    <rect x="15.2" y="12" width="9.6" height="1.2" fill="#f1f5f9"/>
    <polygon points="15.8,20.2 20,23.6 24.2,20.2 24.2,23.2 20,26.6 15.8,23.2" fill="currentColor"/>
    <polygon points="16.8,20.8 20,23.4 23.2,20.8 20,22.4" fill="#ffffff" fill-opacity="0.86"/>
    <rect x="13.8" y="31.6" width="12.4" height="3.8" fill="#162032" stroke="#060a12" stroke-width="1"/>
    <rect x="16" y="32.9" width="8" height="1.3" fill="#cbd5e1"/>
  </svg>`,

  solar_collector: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="10,36 30,36 28.5,38.5 11.5,38.5" fill="#060a12"/>
    <circle cx="20" cy="14.5" r="8" fill="currentColor" fill-opacity="0.22"/>
    <polygon points="11,36 14,29.4 26,29.4 29,36" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="20,29.4 26,29.4 29,36 20,36" fill="#162032"/>
    <rect x="14.4" y="29.5" width="11.2" height="1.1" fill="#cbd5e1"/>
    <rect x="17.4" y="18" width="5.2" height="11.8" fill="#334155" stroke="#060a12" stroke-width="1.1"/>
    <rect x="19" y="20" width="2" height="9" fill="currentColor"/>
    <rect x="19.6" y="20.4" width="0.8" height="8" fill="#ffffff" fill-opacity="0.75"/>
    <polygon points="2,13.4 15.6,10.8 16.6,24.6 3.4,22.4" fill="#162032" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="2.4,13.5 15.3,11.1 15.4,12.3 2.6,14.6" fill="#cbd5e1"/>
    <polygon points="3.6,14.8 8.8,13.8 9.1,17.8 4,17.6" fill="currentColor" fill-opacity="0.9"/>
    <polygon points="9.8,13.6 14.8,12.7 15.1,17.8 10.1,17.8" fill="currentColor" fill-opacity="0.65"/>
    <polygon points="4.1,18.7 9.2,18.8 9.5,22.2 4.6,21.4" fill="currentColor" fill-opacity="0.58"/>
    <polygon points="10.2,18.8 15.2,18.8 15.5,23.2 10.5,22.4" fill="currentColor" fill-opacity="0.82"/>
    <polygon points="4.2,14.9 7.8,14.3 5.2,21.4 4.4,21.2" fill="#ffffff" fill-opacity="0.35"/>
    <polygon points="38,13.4 24.4,10.8 23.4,24.6 36.6,22.4" fill="#162032" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="37.6,13.5 24.7,11.1 24.6,12.3 37.4,14.6" fill="#94a3b8"/>
    <polygon points="25.2,12.7 30.2,13.6 29.9,17.8 24.9,17.8" fill="currentColor" fill-opacity="0.9"/>
    <polygon points="31.2,13.8 36.4,14.8 36,17.6 30.9,17.8" fill="currentColor" fill-opacity="0.62"/>
    <polygon points="24.8,18.8 29.8,18.8 29.5,22.4 24.5,23.2" fill="currentColor" fill-opacity="0.68"/>
    <polygon points="30.8,18.8 35.9,18.7 35.4,21.4 30.5,22.2" fill="currentColor" fill-opacity="0.85"/>
    <polygon points="25.6,13 29.2,13.7 26.6,22.6 25,22.8" fill="#ffffff" fill-opacity="0.3"/>
    <polygon points="20,8 25.4,11.2 25.4,17.8 20,21 14.6,17.8 14.6,11.2" fill="#27364f" stroke="#060a12" stroke-width="1.25" stroke-linejoin="round"/>
    <polygon points="20,8.7 24.6,11.4 23.6,12.4 20,10.2 16.4,12.4 15.4,11.4" fill="#cbd5e1"/>
    <circle cx="20" cy="14.5" r="3.6" fill="currentColor"/>
    <circle cx="19.5" cy="14" r="1.8" fill="#ffffff" fill-opacity="0.92"/>
    <polygon points="20,2 21.7,6.6 18.3,6.6" fill="currentColor"/>
    <polygon points="12.2,4.8 16.2,7.4 14.6,9" fill="currentColor" fill-opacity="0.82"/>
    <polygon points="27.8,4.8 25.4,9 23.8,7.4" fill="currentColor" fill-opacity="0.82"/>
  </svg>`,

  railgun_spire: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="5,36 35,36 33,38.5 7,38.5" fill="#060a12"/>
    <polygon points="20,0.8 26.2,9.8 20,16.8 13.8,9.8" fill="currentColor" fill-opacity="0.32"/>
    <polygon points="6,36 9,26.5 31,26.5 34,36" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="21,26.5 31,26.5 34,36 22,36" fill="#162032"/>
    <polygon points="9,26.5 31,26.5 29.6,28.6 10.4,28.6" fill="#475569"/>
    <rect x="9.6" y="26.6" width="20.8" height="1" fill="#cbd5e1"/>
    <rect x="15.4" y="9" width="9.2" height="25.5" fill="#060a12"/>
    <polygon points="9.8,34.8 9.8,10.2 12.8,7.2 16.2,7.2 16.2,34.8" fill="#334155" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="10.4,10.5 13,7.8 14.2,7.8 12,10.5 12,34 10.4,34" fill="#64748b"/>
    <rect x="14.7" y="7.9" width="1.2" height="26.2" fill="#cbd5e1"/>
    <rect x="10.3" y="13.8" width="2.4" height="1.6" fill="#080d17"/>
    <rect x="10.3" y="19" width="2.4" height="1.6" fill="#080d17"/>
    <rect x="10.3" y="24.2" width="2.4" height="1.6" fill="#080d17"/>
    <polygon points="30.2,34.8 30.2,10.2 27.2,7.2 23.8,7.2 23.8,34.8" fill="#1e293b" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <rect x="24.1" y="7.9" width="1.2" height="26.2" fill="#94a3b8"/>
    <rect x="27.3" y="13.8" width="2.4" height="1.6" fill="#080d17"/>
    <rect x="27.3" y="19" width="2.4" height="1.6" fill="#080d17"/>
    <rect x="27.3" y="24.2" width="2.4" height="1.6" fill="#080d17"/>
    <polygon points="16.5,31 20,27.5 23.5,31 23.5,32.9 20,29.4 16.5,32.9" fill="currentColor" fill-opacity="0.68"/>
    <polygon points="16.5,25.2 20,21.7 23.5,25.2 23.5,27.1 20,23.6 16.5,27.1" fill="currentColor" fill-opacity="0.88"/>
    <polygon points="16.5,19.4 20,15.9 23.5,19.4 23.5,21.3 20,17.8 16.5,21.3" fill="currentColor"/>
    <polygon points="18.1,18.4 20,16.5 21.9,18.4 20,17.7" fill="#ffffff" fill-opacity="0.85"/>
    <polygon points="20,1 23.8,8.6 20,15.4 16.2,8.6" fill="currentColor"/>
    <polygon points="20,2.5 21.7,8.6 20,13.6 18.3,8.6" fill="#ffffff" fill-opacity="0.94"/>
    <polygon points="11.4,6.4 17,4.2 15.8,6.8" fill="currentColor" fill-opacity="0.88"/>
    <polygon points="28.6,6.4 23,4.2 24.2,6.8" fill="currentColor" fill-opacity="0.88"/>
  </svg>`,

  drone_hub: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="5,35.5 35,35.5 33,38.5 7,38.5" fill="#060a12"/>
    <polygon points="3.5,31.5 9.5,24 30.5,24 36.5,31.5 33.5,36 6.5,36" fill="#27364f" stroke="#060a12" stroke-width="1.3" stroke-linejoin="round"/>
    <polygon points="3.5,31.5 36.5,31.5 33.5,36 6.5,36" fill="#162032"/>
    <polygon points="5.2,31 10.2,24.8 29.8,24.8 34.8,31" fill="#334155"/>
    <polygon points="10.2,24.8 29.8,24.8 29.2,25.8 10.8,25.8" fill="#cbd5e1"/>
    <polygon points="11.4,30.2 14.2,26.4 25.8,26.4 28.6,30.2" fill="#080d17"/>
    <polygon points="15.2,29.3 16.8,27.2 23.2,27.2 24.8,29.3" fill="currentColor" fill-opacity="0.48"/>
    <polygon points="6.8,30 9.4,26.8 11.2,26.8 8.6,30" fill="currentColor" fill-opacity="0.85"/>
    <polygon points="33.2,30 30.6,26.8 28.8,26.8 31.4,30" fill="currentColor" fill-opacity="0.85"/>
    <rect x="17" y="33.1" width="6" height="1.5" rx="0.5" fill="currentColor"/>
    <polygon points="15.4,27.2 20,18.2 24.6,27.2" fill="currentColor" fill-opacity="0.24"/>
    <polygon points="8.5,8.4 16.5,9.6 15.8,11.6 8.2,10.6" fill="#475569" stroke="#060a12" stroke-width="0.9"/>
    <polygon points="31.5,8.4 23.5,9.6 24.2,11.6 31.8,10.6" fill="#334155" stroke="#060a12" stroke-width="0.9"/>
    <ellipse cx="8.5" cy="9.4" rx="4.6" ry="2.1" fill="#162032" stroke="#060a12" stroke-width="1"/>
    <ellipse cx="8.5" cy="9.3" rx="3" ry="1.1" fill="currentColor" fill-opacity="0.85"/>
    <ellipse cx="31.5" cy="9.4" rx="4.6" ry="2.1" fill="#162032" stroke="#060a12" stroke-width="1"/>
    <ellipse cx="31.5" cy="9.3" rx="3" ry="1.1" fill="currentColor" fill-opacity="0.85"/>
    <polygon points="5.2,14.5 14,9.4 26,9.4 34.8,14.5 31.2,17 24.4,14.6 15.6,14.6 8.8,17" fill="#334155" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="20,9.4 26,9.4 34.8,14.5 31.2,17 24.4,14.6 20,14.6" fill="#1e293b"/>
    <polygon points="6.6,14.2 14.2,9.8 25.8,9.8 25.2,10.8 14.6,10.8 7.6,14.8" fill="#cbd5e1"/>
    <ellipse cx="9.2" cy="17" rx="3.9" ry="1.8" fill="#162032" stroke="#060a12" stroke-width="1"/>
    <ellipse cx="9.2" cy="16.9" rx="2.4" ry="0.95" fill="currentColor"/>
    <ellipse cx="30.8" cy="17" rx="3.9" ry="1.8" fill="#162032" stroke="#060a12" stroke-width="1"/>
    <ellipse cx="30.8" cy="16.9" rx="2.4" ry="0.95" fill="currentColor"/>
    <polygon points="20,5 25.2,10.2 23.5,17.8 20,19.8 16.5,17.8 14.8,10.2" fill="#475569" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="20,5 25.2,10.2 23.5,17.8 20,19.8" fill="#27364f"/>
    <polygon points="20,5.7 16.1,10 17.3,10.6 20,7.3" fill="#f1f5f9"/>
    <circle cx="20" cy="12.8" r="2.7" fill="currentColor"/>
    <circle cx="19.5" cy="12.3" r="1.3" fill="#ffffff" fill-opacity="0.92"/>
  </svg>`,
};

export const DRAFT_TAG_ART: Record<SynergyTag, string> = {
  weapon: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" fill="currentColor" fill-opacity="0.1" stroke-opacity="0.45"/>
    <circle cx="18" cy="18" r="7.5" stroke-dasharray="4 3"/>
    <path d="M18 7.5v5.5M18 23v5.5M7.5 18H13M23 18h5.5"/>
    <polygon points="18,14 22,18 18,22 14,18" fill="currentColor" fill-opacity="0.85" stroke="none"/>
  </svg>`,

  tower: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" fill="currentColor" fill-opacity="0.1" stroke-opacity="0.45"/>
    <polygon points="11,26 13.5,17 22.5,17 25,26" fill="currentColor" fill-opacity="0.22"/>
    <rect x="13" y="11" width="10" height="6" fill="currentColor" fill-opacity="0.28"/>
    <path d="M18 7v4M23 13h6M23 15.5h4.5M9.5 26h17"/>
  </svg>`,

  economy: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" fill="currentColor" fill-opacity="0.1" stroke-opacity="0.45"/>
    <polygon points="18,8 25.5,15.5 18,28 10.5,15.5" fill="currentColor" fill-opacity="0.22"/>
    <path d="M10.5 15.5h15M18 8v20"/>
    <circle cx="18" cy="15.5" r="2.2" fill="currentColor" stroke="none"/>
  </svg>`,

  survival: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" fill="currentColor" fill-opacity="0.1" stroke-opacity="0.45"/>
    <path d="M18 8.5l8 3.2v5.8c0 4.6-3.2 7.8-8 9.4-4.8-1.6-8-4.8-8-9.4v-5.8l8-3.2z" fill="currentColor" fill-opacity="0.22"/>
    <path d="M18 13v8M14 17h8" stroke-width="2.1"/>
  </svg>`,
};

export function renderCommsPortraitSvg(speaker: string): string {
  if (speaker === 'ORBITAL-CMD' || speaker === 'ARK-CMD') {
    return `<svg class="holo-portrait is-cmd" viewBox="0 0 56 56" fill="none" aria-hidden="true">
      <circle class="holo-ring-outer" cx="28" cy="24" r="19" stroke="currentColor" stroke-opacity="0.38" stroke-width="1.3" stroke-dasharray="5 4"/>
      <path class="holo-ring-inner" d="M13 24a15 15 0 0 1 30 0" stroke="currentColor" stroke-width="1.8"/>
      <polygon points="28,11 36,24 28,37 20,24" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.16"/>
      <polygon points="28,16.5 33,24 28,31.5 23,24" fill="currentColor" fill-opacity="0.65"/>
      <g class="holo-eq">
        <rect class="eq-b1" x="15" y="45" width="3" height="6" fill="currentColor"/>
        <rect class="eq-b2" x="21" y="42" width="3" height="9" fill="currentColor"/>
        <rect class="eq-b3" x="27" y="44" width="3" height="7" fill="currentColor"/>
        <rect class="eq-b4" x="33" y="41" width="3" height="10" fill="currentColor"/>
        <rect class="eq-b5" x="39" y="45" width="3" height="6" fill="currentColor"/>
      </g>
    </svg>`;
  }
  if (speaker === 'ECHO-7') {
    return `<svg class="holo-portrait is-echo" viewBox="0 0 56 56" fill="none" aria-hidden="true">
      <polygon class="holo-ring-outer" points="28,5 45,14.5 45,33.5 28,43 11,33.5 11,14.5" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.2" stroke-dasharray="6 4"/>
      <path d="M17 19l5-5h12l5 5v9l-6 7H23l-6-7v-9z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.5"/>
      <path d="M19.5 22.5h17l-2.5 4.2H22l-2.5-4.2z" fill="currentColor" fill-opacity="0.82"/>
      <circle class="holo-core-dot" cx="28" cy="24.5" r="2" fill="#04070e"/>
      <g class="holo-eq">
        <rect class="eq-b1" x="15" y="45" width="3" height="6" fill="currentColor"/>
        <rect class="eq-b2" x="21" y="42" width="3" height="9" fill="currentColor"/>
        <rect class="eq-b3" x="27" y="43" width="3" height="8" fill="currentColor"/>
        <rect class="eq-b4" x="33" y="42" width="3" height="9" fill="currentColor"/>
        <rect class="eq-b5" x="39" y="45" width="3" height="6" fill="currentColor"/>
      </g>
    </svg>`;
  }
  return `<svg class="holo-portrait is-aria" viewBox="0 0 56 56" fill="none" aria-hidden="true">
    <circle class="holo-ring-outer" cx="28" cy="24" r="19" stroke="currentColor" stroke-opacity="0.38" stroke-width="1.2" stroke-dasharray="7 4"/>
    <circle class="holo-ring-inner" cx="28" cy="24" r="13.5" stroke="currentColor" stroke-opacity="0.72" stroke-width="1.5" stroke-dasharray="12 6"/>
    <polygon points="28,13 37,24 28,35 19,24" stroke="currentColor" stroke-width="1.4" fill="currentColor" fill-opacity="0.16"/>
    <circle class="holo-core-dot" cx="28" cy="24" r="3.4" fill="currentColor"/>
    <path d="M28 5v4M28 39v3M9 24h4M43 24h4" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.2"/>
    <g class="holo-eq">
      <rect class="eq-b1" x="15" y="45" width="3" height="6" fill="currentColor"/>
      <rect class="eq-b2" x="21" y="41" width="3" height="10" fill="currentColor"/>
      <rect class="eq-b3" x="27" y="43" width="3" height="8" fill="currentColor"/>
      <rect class="eq-b4" x="33" y="42" width="3" height="9" fill="currentColor"/>
      <rect class="eq-b5" x="39" y="45" width="3" height="6" fill="currentColor"/>
    </g>
  </svg>`;
}

export const WEAPON_ICONS: Record<WeaponModeId, string> = {
  carbine: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <polygon points="1.8,11.2 7.5,11.2 8.8,9.4 18.4,9.4 20.6,10.8 20.6,14.8 16.5,15.6 15.8,16.4 16.6,21.5 13.5,21.5 12.6,16.2 9.4,16.2 7.2,21.2 4.2,21.2 6,15.6 1.8,15.6" fill="#27364f" stroke="#060a12" stroke-width="1.15" stroke-linejoin="round"/>
    <polygon points="2.2,11.6 7.8,11.6 9.1,9.9 18.2,9.9 20,11 20,12.6 2.2,12.6" fill="#475569"/>
    <rect x="9.2" y="9.8" width="8.6" height="1" fill="#cbd5e1"/>
    <polygon points="10.4,7.4 15.2,7.4 16,9.5 9.8,9.5" fill="#334155" stroke="#060a12" stroke-width="0.9"/>
    <rect x="11.2" y="7.9" width="3.2" height="0.9" fill="currentColor"/>
    <polygon points="12.8,16.2 15.6,16.2 16.3,21 13.8,21" fill="#162032"/>
    <rect x="11.4" y="12.2" width="8.6" height="1.8" rx="0.5" fill="currentColor"/>
    <rect x="12.6" y="12.7" width="5.8" height="0.7" fill="#ffffff" fill-opacity="0.85"/>
    <polygon points="20.6,10.4 27,13 20.6,15.6 22.1,13" fill="currentColor"/>
    <polygon points="21.4,11.8 25.2,13 21.4,14.2 22.3,13" fill="#ffffff" fill-opacity="0.9"/>
  </svg>`,

  shotgun: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <polygon points="15.2,13.5 26.8,4.6 26.8,22.4" fill="currentColor" fill-opacity="0.22"/>
    <polygon points="1.8,11.6 6.2,11.6 7.4,9.8 14.8,9.8 15.6,11.2 15.6,16.2 11.4,16.8 8.6,16.8 6.4,21.6 3.2,21.6 5.1,16 1.8,15.8" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="7.5,10.2 14.6,10.2 15.2,11.4 15.2,13 6.5,13" fill="#475569"/>
    <rect x="7.6" y="10.2" width="6.8" height="1" fill="#cbd5e1"/>
    <rect x="9.6" y="14.2" width="5.2" height="2.2" rx="0.5" fill="#162032"/>
    <rect x="8.6" y="12.1" width="5.6" height="1.6" rx="0.4" fill="currentColor"/>
    <polygon points="16.2,12 24.4,5.4 25.8,7.4 17.2,13.2" fill="currentColor"/>
    <polygon points="16.8,12.5 26.4,12.5 26.4,15 16.8,15" fill="currentColor"/>
    <polygon points="16.2,15.5 24.4,22.1 25.8,20.1 17.2,14.3" fill="currentColor"/>
    <circle cx="24.5" cy="6.6" r="1.4" fill="#ffffff" fill-opacity="0.88"/>
    <circle cx="25.2" cy="13.75" r="1.5" fill="#ffffff" fill-opacity="0.92"/>
    <circle cx="24.5" cy="20.9" r="1.4" fill="#ffffff" fill-opacity="0.88"/>
  </svg>`,

  beam: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect x="10.5" y="10" width="14.8" height="8" rx="3" fill="currentColor" fill-opacity="0.26"/>
    <polygon points="1.8,9.8 8.4,9.8 10.8,8 12,9.2 12,18.8 10.8,20 8.4,18.2 1.8,18.2" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="2.2,10.2 8.4,10.2 10.7,8.6 11.4,9.3 11.4,13.8 2.2,13.8" fill="#475569"/>
    <rect x="2.5" y="10.3" width="6.2" height="1" fill="#cbd5e1"/>
    <rect x="3.8" y="12" width="1.4" height="4.2" fill="#080d17"/>
    <rect x="6.4" y="12" width="1.4" height="4.2" fill="#080d17"/>
    <rect x="10.6" y="11.6" width="14.6" height="4.8" rx="1.2" fill="currentColor"/>
    <rect x="11.4" y="12.9" width="13.2" height="2.2" rx="0.8" fill="#ffffff" fill-opacity="0.92"/>
    <polygon points="24.4,6.4 25.8,12 27.6,14 25.8,16 24.4,21.6 22.8,16 20.6,14 22.8,12" fill="currentColor"/>
    <polygon points="24.4,9.4 25.2,12.8 26.8,14 25.2,15.2 24.4,18.6 23.6,15.2 22,14 23.6,12.8" fill="#ffffff" fill-opacity="0.92"/>
  </svg>`,
};

export const UI_ICONS = {
  scrap: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="10,1.6 17.4,5.8 17.4,14.2 10,18.4 2.6,14.2 2.6,5.8" fill="#27364f" stroke="#060a12" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="10,2.4 16.6,6.2 16.6,13.8 10,17.6 3.4,13.8 3.4,6.2" fill="currentColor" fill-opacity="0.86"/>
    <polygon points="10,2.4 16.6,6.2 10,10 3.4,6.2" fill="#ffffff" fill-opacity="0.42"/>
    <polygon points="10,10 16.6,6.2 16.6,13.8 10,17.6" fill="#080d17" fill-opacity="0.28"/>
    <polygon points="10,6.2 13.4,8.1 13.4,11.9 10,13.8 6.6,11.9 6.6,8.1" fill="#080d17"/>
    <polygon points="10,7.5 12.2,8.8 12.2,11.2 10,12.5 7.8,11.2 7.8,8.8" fill="#334155"/>
    <circle cx="10" cy="10" r="1.2" fill="#ffffff" fill-opacity="0.82"/>
  </svg>`,

  crystal: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="4.5,16.8 2.2,11.4 5.2,7 7.6,15.4" fill="currentColor" fill-opacity="0.58" stroke="#060a12" stroke-width="0.9" stroke-linejoin="round"/>
    <polygon points="15.5,16.8 17.8,11.4 14.8,7 12.4,15.4" fill="currentColor" fill-opacity="0.52" stroke="#060a12" stroke-width="0.9" stroke-linejoin="round"/>
    <polygon points="10,1.4 14.8,7.4 12.8,17.4 10,18.8 7.2,17.4 5.2,7.4" fill="currentColor" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <polygon points="10,1.8 14.4,7.4 12.5,17.1 10,18.4" fill="#080d17" fill-opacity="0.24"/>
    <polygon points="10,2.2 6.2,7.6 10,10.2" fill="#ffffff" fill-opacity="0.62"/>
    <polygon points="10,6.2 12.2,9.8 10,14.6 7.8,9.8" fill="#ffffff" fill-opacity="0.82"/>
    <polygon points="6.2,16.4 13.8,16.4 12.4,18.8 7.6,18.8" fill="#1e293b" stroke="#060a12" stroke-width="0.8"/>
  </svg>`,

  chrono: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="4" y="1.8" width="12" height="2.6" rx="0.8" fill="#334155" stroke="#060a12" stroke-width="1"/>
    <rect x="4.8" y="2.2" width="10.4" height="0.9" fill="#cbd5e1"/>
    <rect x="4" y="15.6" width="12" height="2.6" rx="0.8" fill="#27364f" stroke="#060a12" stroke-width="1"/>
    <rect x="4.8" y="16" width="10.4" height="0.9" fill="#94a3b8"/>
    <polygon points="5.6,4.4 14.4,4.4 11.4,10 14.4,15.6 5.6,15.6 8.6,10" fill="#0f172a" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <polygon points="6.9,5.4 13.1,5.4 10,9.4" fill="currentColor"/>
    <polygon points="10,11 13.2,14.8 6.8,14.8" fill="currentColor" fill-opacity="0.82"/>
    <polygon points="7.8,5.7 10.6,5.7 9.8,8.2" fill="#ffffff" fill-opacity="0.58"/>
    <circle cx="10" cy="10" r="1.2" fill="#ffffff" fill-opacity="0.9"/>
  </svg>`,

  beacon: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="4.2,18.2 6.4,13.4 13.6,13.4 15.8,18.2" fill="#27364f" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <rect x="6.8" y="13.6" width="6.4" height="0.9" fill="#cbd5e1"/>
    <polygon points="5.2,14 6.2,7.2 8.2,5.6 8.6,14" fill="#334155" stroke="#060a12" stroke-width="0.9"/>
    <polygon points="14.8,14 13.8,7.2 11.8,5.6 11.4,14" fill="#1e293b" stroke="#060a12" stroke-width="0.9"/>
    <polygon points="10,1.4 13.2,7.8 11.4,15.2 8.6,15.2 6.8,7.8" fill="currentColor" stroke="#060a12" stroke-width="0.95" stroke-linejoin="round"/>
    <polygon points="10,4.6 11.9,8.2 10,12 8.1,8.2" fill="#ffffff" fill-opacity="0.88"/>
  </svg>`,

  dash: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect x="1.8" y="9" width="6.2" height="2" rx="1" fill="currentColor" fill-opacity="0.45"/>
    <rect x="1.8" y="17" width="6.2" height="2" rx="1" fill="currentColor" fill-opacity="0.45"/>
    <rect x="3" y="13" width="6.8" height="2" rx="1" fill="currentColor" fill-opacity="0.72"/>
    <polygon points="5.2,6.2 11.6,6.2 18.2,14 11.6,21.8 5.2,21.8 11.8,14" fill="currentColor" fill-opacity="0.58"/>
    <polygon points="11.2,4.4 18.6,4.4 26.2,14 18.6,23.6 11.2,23.6 18.8,14" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="12.8,5.8 18.2,5.8 24.8,14 18.2,22.2 12.8,22.2 19.4,14" fill="currentColor"/>
    <polygon points="14.2,6.4 18,6.4 23.8,14 21.8,14 17.2,7.8 15.2,7.8" fill="#ffffff" fill-opacity="0.86"/>
  </svg>`,

  orbital: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect x="8.8" y="1.5" width="10.4" height="20" fill="currentColor" fill-opacity="0.24"/>
    <ellipse cx="14" cy="21" rx="11.2" ry="4.6" fill="#0f172a" stroke="#475569" stroke-width="1.5"/>
    <ellipse cx="14" cy="21" rx="8.4" ry="3.2" fill="currentColor" fill-opacity="0.34"/>
    <polygon points="2.2,20.2 6.2,20.2 6.2,21.8 2.2,21.8" fill="#cbd5e1"/>
    <polygon points="21.8,20.2 25.8,20.2 25.8,21.8 21.8,21.8" fill="#cbd5e1"/>
    <rect x="11" y="1.6" width="6" height="19.6" fill="currentColor"/>
    <rect x="12.7" y="1.6" width="2.6" height="19.4" fill="#ffffff" fill-opacity="0.9"/>
    <polygon points="6.6,9 9.8,9 9.8,10.6 6.6,10.6" fill="#94a3b8"/>
    <polygon points="18.2,9 21.4,9 21.4,10.6 18.2,10.6" fill="#94a3b8"/>
    <ellipse cx="14" cy="21" rx="4.8" ry="2" fill="currentColor"/>
    <ellipse cx="14" cy="20.8" rx="2.4" ry="1" fill="#ffffff" fill-opacity="0.92"/>
  </svg>`,

  overclock: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <polygon points="11.8,2.6 16.2,2.6 17,5.4 19.3,6.4 21.8,4.9 24.8,7.9 23.3,10.4 24.3,12.7 26.6,13.5 26.6,17.5 24.3,18.3 23.3,20.6 24.8,23.1 21.8,25.6 19.3,24.1 17,25.1 16.2,26.8 11.8,26.8 11,25.1 8.7,24.1 6.2,25.6 3.2,23.1 4.7,20.6 3.7,18.3 1.4,17.5 1.4,13.5 3.7,12.7 4.7,10.4 3.2,7.9 6.2,4.9 8.7,6.4 11,5.4" fill="#27364f" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="14" cy="15.2" r="7.4" fill="#334155"/>
    <path d="M8.6 10.8a7 7 0 0 1 10.8 0" stroke="#cbd5e1" stroke-width="1.2" stroke-linecap="round"/>
    <circle cx="14" cy="15.2" r="4.6" fill="#080d17"/>
    <polygon points="16.4,1.6 6.4,15.2 12.8,15.2 11,26.6 22,12.4 15.4,12.4" fill="currentColor" stroke="#060a12" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="15.4,4.8 9.2,13.8 14,13.8 12.9,21.6 19.2,13.8 14.4,13.8" fill="#ffffff" fill-opacity="0.82"/>
  </svg>`,

  superweapon: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect x="9.5" y="7.5" width="9" height="17" fill="currentColor" fill-opacity="0.26"/>
    <path d="M2.2 11.6C5.6 6.4 9.6 4.2 14 4.2c4.4 0 8.4 2.2 11.8 7.4" stroke="#060a12" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M2.6 11.2C5.8 6.4 9.7 4.4 14 4.4c4.3 0 8.2 2 11.4 6.8" stroke="#334155" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M4.2 9.4C7 6.2 10.3 4.6 14 4.6c3.7 0 7 1.6 9.8 4.8" stroke="#cbd5e1" stroke-width="0.95" stroke-linecap="round"/>
    <circle cx="5.4" cy="8.4" r="1.4" fill="currentColor"/>
    <circle cx="22.6" cy="8.4" r="1.4" fill="currentColor"/>
    <polygon points="11.2,7.2 16.8,7.2 17.6,23.6 10.4,23.6" fill="currentColor"/>
    <polygon points="12.7,7.2 15.3,7.2 15.8,23.6 12.2,23.6" fill="#ffffff" fill-opacity="0.92"/>
    <circle cx="14" cy="6.8" r="3.4" fill="#162032" stroke="#060a12" stroke-width="1"/>
    <circle cx="14" cy="6.8" r="2.1" fill="currentColor"/>
    <circle cx="14" cy="6.8" r="1" fill="#ffffff" fill-opacity="0.94"/>
    <path d="M3 22.8C6.2 25.4 9.8 26.5 14 26.5c4.2 0 7.8-1.1 11-3.7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M6.4 21.4C8.8 23.2 11.3 24 14 24c2.7 0 5.2-.8 7.6-2.6" stroke="#ffffff" stroke-width="1.2" stroke-opacity="0.82" stroke-linecap="round"/>
    <ellipse cx="14" cy="23.4" rx="5.2" ry="2.1" fill="currentColor"/>
    <ellipse cx="14" cy="23.2" rx="2.6" ry="1.1" fill="#ffffff" fill-opacity="0.92"/>
  </svg>`,

  autoaim: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <polygon points="3,10.5 3,3 10.5,3 10.5,6 6,6 6,10.5" fill="#334155" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <polygon points="3.8,9.8 3.8,3.8 9.8,3.8 9.8,4.9 4.9,4.9 4.9,9.8" fill="#cbd5e1"/>
    <polygon points="25,10.5 25,3 17.5,3 17.5,6 22,6 22,10.5" fill="#334155" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <polygon points="24.2,9.8 24.2,3.8 18.2,3.8 18.2,4.9 23.1,4.9 23.1,9.8" fill="#cbd5e1"/>
    <polygon points="3,17.5 3,25 10.5,25 10.5,22 6,22 6,17.5" fill="#27364f" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <polygon points="25,17.5 25,25 17.5,25 17.5,22 22,22 22,17.5" fill="#27364f" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <rect x="13.2" y="4.2" width="1.6" height="3.2" fill="currentColor" fill-opacity="0.8"/>
    <rect x="13.2" y="20.6" width="1.6" height="3.2" fill="currentColor" fill-opacity="0.8"/>
    <rect x="4.2" y="13.2" width="3.2" height="1.6" fill="currentColor" fill-opacity="0.8"/>
    <rect x="20.6" y="13.2" width="3.2" height="1.6" fill="currentColor" fill-opacity="0.8"/>
    <polygon points="14,7.8 20.2,14 14,20.2 7.8,14" fill="currentColor" fill-opacity="0.28"/>
    <polygon points="14,9.4 18.6,14 14,18.6 9.4,14" fill="currentColor" stroke="#060a12" stroke-width="1"/>
    <polygon points="14,11.6 16.4,14 14,16.4 11.6,14" fill="#ffffff" fill-opacity="0.92"/>
  </svg>`,

  pause: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="4.2,3.2 8.4,3.2 8.4,16.8 4.2,16.8" fill="currentColor" stroke="#060a12" stroke-width="0.9" stroke-linejoin="round"/>
    <rect x="4.8" y="3.8" width="3" height="1.6" fill="#ffffff" fill-opacity="0.5"/>
    <polygon points="11.6,3.2 15.8,3.2 15.8,16.8 11.6,16.8" fill="currentColor" stroke="#060a12" stroke-width="0.9" stroke-linejoin="round"/>
    <rect x="12.2" y="3.8" width="3" height="1.6" fill="#ffffff" fill-opacity="0.5"/>
  </svg>`,

  soundOn: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="2.5,7.2 6.5,7.2 11.2,3.4 11.2,16.6 6.5,12.8 2.5,12.8" fill="#334155" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <polygon points="3.2,7.8 6.8,7.8 10.4,4.8 10.4,10 3.2,10" fill="currentColor" fill-opacity="0.88"/>
    <path d="M13.6 7a4.2 4.2 0 0 1 0 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M16 4.6a7.2 7.2 0 0 1 0 10.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.72"/>
  </svg>`,

  soundOff: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="2.5,7.2 6.5,7.2 11.2,3.4 11.2,16.6 6.5,12.8 2.5,12.8" fill="#334155" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <polygon points="3.2,7.8 6.8,7.8 10.4,4.8 10.4,10 3.2,10" fill="#94a3b8"/>
    <path d="M13.5 7.2l4.5 5.6M18 7.2l-4.5 5.6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
  </svg>`,

  wrench: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M13.2 2.4a4.5 4.5 0 0 0-5.1 5.8L2.6 13.7a1.9 1.9 0 0 0 2.7 2.7l5.5-5.5a4.5 4.5 0 0 0 5.8-5.1l-2.6 2.6-2.4-2.4 2.6-2.6z" fill="#334155" stroke="#060a12" stroke-width="1.05" stroke-linejoin="round"/>
    <path d="M12.6 3.5a3.5 3.5 0 0 0-3.6 4.6L3.6 13.5a.9.9 0 0 0 1.2 1.2l5.4-5.4a3.5 3.5 0 0 0 4.6-3.6l-1.9 1.9-2.2-2.2 1.9-1.9z" fill="currentColor" fill-opacity="0.88"/>
    <circle cx="4.4" cy="14.6" r="0.85" fill="#080d17"/>
  </svg>`,

  codex: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="3.2,2.6 15.2,2.6 17,4.4 17,17.4 3.2,17.4" fill="#27364f" stroke="#060a12" stroke-width="1.1" stroke-linejoin="round"/>
    <rect x="3.8" y="3.2" width="2.4" height="13.6" fill="currentColor"/>
    <rect x="6.4" y="3.2" width="8.4" height="1" fill="#cbd5e1"/>
    <rect x="8" y="6.2" width="6.8" height="2" rx="0.4" fill="currentColor"/>
    <rect x="8" y="9.8" width="6.8" height="1.6" rx="0.4" fill="#94a3b8"/>
    <rect x="8" y="13" width="4.6" height="1.6" rx="0.4" fill="#64748b"/>
  </svg>`,

  settings: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="8.4,1.8 11.6,1.8 12.2,4.1 14,4.8 16,3.6 18.2,5.8 17,7.8 17.7,9.6 18.8,10.2 18.8,12.8 16.6,13.4 15.9,15.2 17.1,17.2 14.9,18.6 12.9,17.4 11.1,18.1 8.4,18.1 6.6,17.4 4.6,18.6 2.4,17.2 3.6,15.2 2.9,13.4 1.2,12.8 1.2,10.2 2.3,9.6 3,7.8 1.8,5.8 4,3.6 6,4.8 7.8,4.1" fill="#334155" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <circle cx="10" cy="10.2" r="4.4" fill="currentColor" fill-opacity="0.88"/>
    <circle cx="10" cy="10.2" r="2.2" fill="#080d17"/>
    <circle cx="10" cy="10.2" r="0.9" fill="#ffffff" fill-opacity="0.75"/>
  </svg>`,

  phoenix: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="10,2.2 11.8,6.6 18.8,3.6 16.4,9.2 18,11.4 13.4,12.4 10,18.4 6.6,12.4 2,11.4 3.6,9.2 1.2,3.6 8.2,6.6" fill="currentColor" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/>
    <polygon points="10,5.2 11.4,8.6 15.8,6.6 13.4,10.6 10,15.2 6.6,10.6 4.2,6.6 8.6,8.6" fill="#ffffff" fill-opacity="0.62"/>
    <polygon points="10,7.2 11.5,10.4 10,13.8 8.5,10.4" fill="#ffffff" fill-opacity="0.9"/>
  </svg>`,

  power: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="11.8,1.2 3.8,11.2 9.2,11.2 7.8,18.8 16.4,8.6 10.8,8.6" fill="currentColor" stroke="#060a12" stroke-width="1.05" stroke-linejoin="round"/>
    <polygon points="11.1,3.4 6.2,10.1 10.4,10.1 9.6,15.2 14.2,9.7 10.1,9.7" fill="#ffffff" fill-opacity="0.62"/>
  </svg>`,

  armory: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="5.4,2.6 14.6,2.6 17.6,6.6 15.8,14.6 12.4,17.8 7.6,17.8 4.2,14.6 2.4,6.6" fill="#27364f" stroke="#060a12" stroke-width="1.15" stroke-linejoin="round"/>
    <polygon points="10,2.6 14.6,2.6 17.6,6.6 15.8,14.6 12.4,17.8 10,17.8" fill="#162032"/>
    <polygon points="5.8,3.2 14.2,3.2 15.8,6.2 10,7.8 4.2,6.2" fill="#475569"/>
    <rect x="6.4" y="3.2" width="7.2" height="1" fill="#cbd5e1"/>
    <polygon points="4.8,8.2 10,9.8 15.2,8.2 14.4,11.2 10,12.4 5.6,11.2" fill="currentColor"/>
    <polygon points="7.4,9.3 10,10.2 12.6,9.3 10,11.2" fill="#ffffff" fill-opacity="0.88"/>
    <polygon points="7.8,14.2 12.2,14.2 11.4,16.8 8.6,16.8" fill="#080d17"/>
    <rect x="9.3" y="12.6" width="1.4" height="3.6" fill="#94a3b8"/>
  </svg>`,

  trials: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="10,1.6 12.7,6.8 18.4,7.6 14.2,11.7 15.2,17.6 10,14.8 4.8,17.6 5.8,11.7 1.6,7.6 7.3,6.8" fill="currentColor" stroke="#060a12" stroke-width="1.05" stroke-linejoin="round"/>
    <polygon points="10,2.4 10,14.2 14.6,16.7 13.7,11.4 17.4,7.9 12.3,7.2" fill="#080d17" fill-opacity="0.22"/>
    <polygon points="10,4.6 11.4,7.6 14.6,8.2 10,10.2 5.4,8.2 8.6,7.6" fill="#ffffff" fill-opacity="0.65"/>
  </svg>`,

  guide: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="10,1.6 17.4,5.8 17.4,14.2 10,18.4 2.6,14.2 2.6,5.8" fill="#27364f" stroke="#060a12" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="10,2.4 16.6,6.2 16.6,9.8 3.4,9.8 3.4,6.2" fill="#334155"/>
    <polygon points="10,2.4 16.6,6.2 15.5,6.8 10,3.6 4.5,6.8 3.4,6.2" fill="#cbd5e1"/>
    <path d="M7.6 7.7a2.4 2.4 0 0 1 4.6.9c0 1.4-2.2 1.7-2.2 3.1" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
    <circle cx="10" cy="14.5" r="1.25" fill="currentColor"/>
  </svg>`,

  skull: `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <polygon points="10,2 15.2,3.6 17.2,8.4 15.4,13.4 13.8,14.2 13.8,17.6 6.2,17.6 6.2,14.2 4.6,13.4 2.8,8.4 4.8,3.6" fill="currentColor" stroke="#060a12" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="10,2.6 14.8,4 16.4,8.4 14.8,12.8 10,13.4" fill="#080d17" fill-opacity="0.22"/>
    <polygon points="5.4,4.2 10,2.8 14.6,4.2 13.2,6.2 6.8,6.2" fill="#ffffff" fill-opacity="0.48"/>
    <polygon points="5.4,8.2 8.8,8.8 8.4,11.4 5.8,11" fill="#080d17"/>
    <polygon points="14.6,8.2 11.2,8.8 11.6,11.4 14.2,11" fill="#080d17"/>
    <circle cx="7.2" cy="9.8" r="0.95" fill="#ffffff" fill-opacity="0.9"/>
    <circle cx="12.8" cy="9.8" r="0.95" fill="#ffffff" fill-opacity="0.9"/>
    <polygon points="10,11.6 11,13.4 9,13.4" fill="#080d17"/>
    <rect x="7.8" y="14.8" width="1.2" height="2.6" fill="#080d17"/>
    <rect x="11" y="14.8" width="1.2" height="2.6" fill="#080d17"/>
  </svg>`,
} as const;
