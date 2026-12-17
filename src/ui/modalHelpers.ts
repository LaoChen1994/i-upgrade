// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Lightweight Modal & Copy Helpers (Kept in Critical Bundle; Modals Lazy-Loaded)
// ============================================================================

import {
  GEAR_SETS,
  SYNERGY_BONUSES,
  type GearSetId,
  type GearSlot,
  type SynergyId,
} from '../data';
import type { SaveProfile } from '../game/types';
import { ARMORY_SLOT_ORDER, escapeHtml } from './icons';

export type CodexTab = 'logs' | 'records' | 'controls' | 'medals';
export type ArmoryFilter = 'all' | GearSlot;

export const PLAIN_SLOT_LABELS: Record<GearSlot, string> = {
  weapon_core: '主武器',
  chassis_armor: '装甲',
  back_unit: '背部挂件',
  tactical_chip: '芯片',
};

const COPY_NUMBER_RE =
  /[+-]?\d+(?:\.\d+)?%|×\d+(?:\.\d+)?|[+-]\d+(?:\.\d+)?\s*(?:MW|秒|发|个|米|m(?![a-zA-Z])|血|点|碎片|电力)?/g;

export function highlightCopyNumbers(text: string): string {
  return escapeHtml(text).replace(COPY_NUMBER_RE, '<strong class="copy-num">$&</strong>');
}

export function getSynergyTooltip(id: SynergyId, count: number): string {
  const cfg = SYNERGY_BONUSES[id];
  const t1 = cfg.tiers[0];
  const t2 = cfg.tiers[1];
  return `${cfg.name} (${count}/4)\n[${count >= 2 ? '已激活' : '未激活'}] ${t1.tierName}: ${t1.description}\n[${count >= 4 ? '已激活' : '未激活'}] ${t2.tierName}: ${t2.description}`;
}

export function countEquippedGear(profile: SaveProfile): number {
  let count = 0;
  for (const slot of ARMORY_SLOT_ORDER) {
    if (profile.equippedGear?.[slot]) count += 1;
  }
  return count;
}

export function getGearSetTooltip(setId: GearSetId, count: number): string {
  const cfg = GEAR_SETS[setId];
  const t2 = cfg.tiers[0];
  const t4 = cfg.tiers[1];
  return `${cfg.name} (${count}/4)\n[${count >= 2 ? '已激活' : '未激活'}] 2件套：${t2.summary}\n[${count >= 4 ? '已激活' : '未激活'}] 4件套：${t4.summary}`;
}
