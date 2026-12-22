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
  pulse_turret: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 20h16" stroke-opacity="0.7"/>
    <polygon points="7,20 9,14 15,14 17,20" fill="currentColor" fill-opacity="0.18"/>
    <polygon points="7,8.5 15,8.5 16.5,10 16.5,14 7,14" fill="currentColor" fill-opacity="0.24"/>
    <path d="M16.5 9.8h5.2M16.5 12.6h4.2" stroke-width="2"/>
    <path d="M11 8.5V4.5M9.2 5.8h3.6"/>
    <circle cx="11.2" cy="11.2" r="1.2" fill="currentColor" stroke="none"/>
  </svg>`,

  plasma_mortar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3.5 20.5h17" stroke-opacity="0.7"/>
    <polygon points="6,20.5 8.5,15.5 15.5,15.5 18,20.5" fill="currentColor" fill-opacity="0.2"/>
    <path d="M9.5 15.5l6.2-10 3.6 2.2-6.2 7.8z" fill="currentColor" fill-opacity="0.22"/>
    <path d="M12.2 11.2l2.8 1.8"/>
    <circle cx="19" cy="4.2" r="2" fill="currentColor" fill-opacity="0.85" stroke="none"/>
    <path d="M18.8 1.5v.9M21.8 4.2h-.9" stroke-opacity="0.8"/>
  </svg>`,

  cryo_pylon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="12,3 17.5,8.5 17.5,15.5 12,21 6.5,15.5 6.5,8.5" fill="currentColor" fill-opacity="0.14" stroke-opacity="0.5"/>
    <path d="M12 2v20M4.2 7l15.6 10M19.8 7L4.2 17"/>
    <path d="M9.8 4.6L12 6.8l2.2-2.2M9.8 19.4L12 17.2l2.2 2.2"/>
    <polygon points="12,9.2 14.8,12 12,14.8 9.2,12" fill="currentColor" fill-opacity="0.75"/>
  </svg>`,

  arc_tesla: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6.5 20.5h11"/>
    <polygon points="9,20.5 10.6,14.5 13.4,14.5 15,20.5" fill="currentColor" fill-opacity="0.2"/>
    <ellipse cx="12" cy="11.2" rx="5.5" ry="1.8" stroke-opacity="0.65"/>
    <ellipse cx="12" cy="7.5" rx="3.8" ry="1.4" stroke-opacity="0.85"/>
    <path d="M13.2 2L8.2 9.8h3.4l-1.2 5.4 5.6-7.6h-3.4L13.2 2z" fill="currentColor" fill-opacity="0.85"/>
  </svg>`,

  alloy_wall: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 2.5l8.2 3.6v6.2c0 4.8-3.4 8-8.2 9.4-4.8-1.4-8.2-4.6-8.2-9.4V6.1L12 2.5z" fill="currentColor" fill-opacity="0.16"/>
    <path d="M12 6l4.8 2.2v3.8c0 2.8-1.9 4.7-4.8 5.6-2.9-.9-4.8-2.8-4.8-5.6V8.2L12 6z" fill="currentColor" fill-opacity="0.22"/>
    <path d="M12 6v11.6M7.4 11.4h9.2"/>
  </svg>`,

  solar_collector: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="8.5" r="3.2" fill="currentColor" fill-opacity="0.35"/>
    <path d="M12 2.2v1.8M5.8 8.5H4M20 8.5h-1.8M7.5 4L6.3 2.8M16.5 4l1.2-1.2" stroke-opacity="0.85"/>
    <polygon points="4,15 20,15 17.6,20.5 6.4,20.5" fill="currentColor" fill-opacity="0.22"/>
    <path d="M8.5 15l1 5.5M15.5 15l-1 5.5M5.3 17.8h13.4"/>
  </svg>`,

  railgun_spire: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4.5 20.5h15" stroke-opacity="0.75"/>
    <path d="M8.2 20.5V5.2M15.8 20.5V5.2" stroke-width="1.9"/>
    <rect x="8.2" y="13.5" width="7.6" height="7" fill="currentColor" fill-opacity="0.18" stroke="none"/>
    <path d="M8.2 15.8h7.6M8.2 12h7.6M8.2 8.2h7.6"/>
    <polygon points="12,1.8 14,6.4 12,11.6 10,6.4" fill="currentColor" stroke="none"/>
  </svg>`,

  drone_hub: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="12,5 18.2,8.6 18.2,15.4 12,19 5.8,15.4 5.8,8.6" fill="currentColor" fill-opacity="0.18"/>
    <circle cx="12" cy="12" r="2.2" fill="currentColor" fill-opacity="0.8"/>
    <path d="M8.5 8.5L5.2 5.2M15.5 8.5l3.3-3.3M8.5 15.5l-3.3 3.3M15.5 15.5l3.3 3.3"/>
    <circle cx="4.4" cy="4.4" r="1.7" fill="currentColor" fill-opacity="0.25"/>
    <circle cx="19.6" cy="4.4" r="1.7" fill="currentColor" fill-opacity="0.25"/>
    <circle cx="4.4" cy="19.6" r="1.7" fill="currentColor" fill-opacity="0.25"/>
    <circle cx="19.6" cy="19.6" r="1.7" fill="currentColor" fill-opacity="0.25"/>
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
    <path d="M6.5 3.5h7l2.5 3-2 3.5V16a1.5 1.5 0 01-1.5 1.5h-5A1.5 1.5 0 016 16v-6L4 6.5l2.5-3z" fill="currentColor" fill-opacity="0.14"/>
    <path d="M8.5 7.5h3v3h-3z"/>
    <path d="M10 10.5v4.5"/>
  </svg>`,

  trials: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="10,2 12.6,7.2 18.2,8 14.1,12 15.1,17.6 10,14.9 4.9,17.6 5.9,12 1.8,8 7.4,7.2" fill="currentColor" fill-opacity="0.16"/>
  </svg>`,

  guide: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" fill="currentColor" fill-opacity="0.12"/>
    <path d="M8.2 7.8a2 2 0 013.6 1c0 1.4-1.8 1.6-1.8 2.8"/>
    <circle cx="10" cy="14.2" r="0.8" fill="currentColor" stroke="none"/>
  </svg>`,

  skull: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 2.4c-3.8 0-6.6 2.6-6.6 6.1 0 2 1 3.7 2.4 4.7V16h8.4v-2.8c1.4-1 2.4-2.7 2.4-4.7 0-3.5-2.8-6.1-6.6-6.1z" fill="currentColor" fill-opacity="0.18"/>
    <circle cx="7.4" cy="9.2" r="1.35" fill="currentColor" stroke="none"/>
    <circle cx="12.6" cy="9.2" r="1.35" fill="currentColor" stroke="none"/>
    <path d="M8.5 16v-2M11.5 16v-2"/>
  </svg>`,
} as const;
