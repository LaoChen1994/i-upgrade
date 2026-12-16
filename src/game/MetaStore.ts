// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Persistent Meta-Progression Store (localStorage, Zero DOM Dependencies)
// ============================================================================

import {
  ACHIEVEMENTS,
  DIFFICULTIES,
  EQUIPMENT,
  MAX_GEAR_RANK,
  MECHS,
  META_UPGRADES,
  STARTER_GEAR_IDS,
  clampGearRank,
  getNextGearForgeCost,
  type AchievementId,
  type DifficultyId,
  type GearId,
  type GearSlot,
  type MechId,
  type MetaUpgradeId,
} from '../data';
import type {
  AudioSettings,
  GraphicsQuality,
  HighScoreEntry,
  SaveProfile,
} from './types';

export const META_STORAGE_KEY = 'last_beacon_save_v1';
const MAX_HIGH_SCORES = 10;
const GEAR_SLOTS: readonly GearSlot[] = [
  'weapon_core',
  'chassis_armor',
  'back_unit',
  'tactical_chip',
];

export interface RunResultRecord {
  score: number;
  wave: number;
  difficulty: DifficultyId;
  victory: boolean;
  kills: number;
  chronoEarned: number;
}

export interface PurchaseMetaResult {
  ok: boolean;
  reason?: string;
}

function createDefaultProfile(): SaveProfile {
  return {
    version: 1,
    chronoShards: 0,
    totalChronoEarned: 0,
    runsPlayed: 0,
    victories: 0,
    bestWave: 0,
    metaLevels: {},
    unlockedLogIds: [],
    unlockedAchievementIds: [],
    highScores: [],
    graphicsQuality: 'high',
    audio: {
      masterVolume: 0.8,
      sfxVolume: 0.85,
      musicVolume: 0.55,
      muted: false,
    },
    tutorialDismissed: false,
    selectedMechId: 'echo7',
    ownedEquipmentIds: [...STARTER_GEAR_IDS],
    equippedGear: {},
    equipmentRanks: {},
  };
}

function clampUnit(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function toNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function isGraphicsQuality(value: unknown): value is GraphicsQuality {
  return value === 'high' || value === 'medium' || value === 'low';
}

function isDifficultyId(value: unknown): value is DifficultyId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(DIFFICULTIES, value);
}

function isMechId(value: unknown): value is MechId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(MECHS, value);
}

function isGearId(value: unknown): value is GearId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(EQUIPMENT, value);
}

function cloneProfile(profile: SaveProfile): SaveProfile {
  return {
    version: profile.version,
    chronoShards: profile.chronoShards,
    totalChronoEarned: profile.totalChronoEarned,
    runsPlayed: profile.runsPlayed,
    victories: profile.victories,
    bestWave: profile.bestWave,
    metaLevels: { ...profile.metaLevels },
    unlockedLogIds: [...profile.unlockedLogIds],
    unlockedAchievementIds: [...profile.unlockedAchievementIds],
    highScores: profile.highScores.map((entry) => ({ ...entry })),
    graphicsQuality: profile.graphicsQuality,
    audio: { ...profile.audio },
    tutorialDismissed: profile.tutorialDismissed,
    selectedMechId: profile.selectedMechId,
    ownedEquipmentIds: [...profile.ownedEquipmentIds],
    equippedGear: { ...profile.equippedGear },
    equipmentRanks: { ...profile.equipmentRanks },
  };
}

function sanitizeProfile(raw: unknown): SaveProfile {
  const base = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  base.chronoShards = toNonNegInt(obj.chronoShards, 0);
  base.totalChronoEarned = toNonNegInt(obj.totalChronoEarned, base.chronoShards);
  base.runsPlayed = toNonNegInt(obj.runsPlayed, 0);
  base.victories = Math.min(base.runsPlayed, toNonNegInt(obj.victories, 0));
  base.bestWave = toNonNegInt(obj.bestWave, 0);

  if (obj.metaLevels && typeof obj.metaLevels === 'object') {
    const rawLevels = obj.metaLevels as Record<string, unknown>;
    for (const id of Object.keys(META_UPGRADES) as MetaUpgradeId[]) {
      const cfg = META_UPGRADES[id];
      const lv = Math.min(cfg.maxLevel, toNonNegInt(rawLevels[id], 0));
      if (lv > 0) {
        base.metaLevels[id] = lv;
      }
    }
  }

  if (Array.isArray(obj.unlockedLogIds)) {
    const seen = new Set<string>();
    for (const item of obj.unlockedLogIds) {
      if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
        seen.add(item);
        base.unlockedLogIds.push(item);
      }
    }
  }

  if (Array.isArray(obj.unlockedAchievementIds)) {
    const seen = new Set<AchievementId>();
    for (const item of obj.unlockedAchievementIds) {
      if (
        typeof item === 'string' &&
        Object.prototype.hasOwnProperty.call(ACHIEVEMENTS, item) &&
        !seen.has(item as AchievementId)
      ) {
        seen.add(item as AchievementId);
        base.unlockedAchievementIds.push(item as AchievementId);
      }
    }
  }

  if (Array.isArray(obj.highScores)) {
    const validScores: HighScoreEntry[] = [];
    for (const entry of obj.highScores) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      validScores.push({
        score: toNonNegInt(rec.score, 0),
        wave: toNonNegInt(rec.wave, 0),
        difficulty: isDifficultyId(rec.difficulty) ? rec.difficulty : 'normal',
        victory: Boolean(rec.victory),
        kills: toNonNegInt(rec.kills, 0),
        dateIso: typeof rec.dateIso === 'string' ? rec.dateIso : new Date(0).toISOString(),
      });
    }
    validScores.sort(compareHighScores);
    base.highScores = validScores.slice(0, MAX_HIGH_SCORES);
  }

  if (isGraphicsQuality(obj.graphicsQuality)) {
    base.graphicsQuality = obj.graphicsQuality;
  }

  if (obj.audio && typeof obj.audio === 'object') {
    const rawAudio = obj.audio as Record<string, unknown>;
    base.audio = {
      masterVolume: clampUnit(Number(rawAudio.masterVolume), base.audio.masterVolume),
      sfxVolume: clampUnit(Number(rawAudio.sfxVolume), base.audio.sfxVolume),
      musicVolume: clampUnit(Number(rawAudio.musicVolume), base.audio.musicVolume),
      muted: Boolean(rawAudio.muted),
    };
  }

  base.tutorialDismissed = Boolean(obj.tutorialDismissed);

  if (isMechId(obj.selectedMechId)) {
    base.selectedMechId = obj.selectedMechId;
  }

  const ownedGearSet = new Set<GearId>(STARTER_GEAR_IDS);
  base.ownedEquipmentIds = [...STARTER_GEAR_IDS];
  if (Array.isArray(obj.ownedEquipmentIds)) {
    for (const item of obj.ownedEquipmentIds) {
      if (isGearId(item) && !ownedGearSet.has(item)) {
        ownedGearSet.add(item);
        base.ownedEquipmentIds.push(item);
      }
    }
  }

  if (obj.equippedGear && typeof obj.equippedGear === 'object') {
    const rawEquipped = obj.equippedGear as Record<string, unknown>;
    for (const slot of GEAR_SLOTS) {
      const candidate = rawEquipped[slot];
      if (isGearId(candidate) && ownedGearSet.has(candidate) && EQUIPMENT[candidate].slot === slot) {
        base.equippedGear[slot] = candidate;
      }
    }
  }

  if (obj.equipmentRanks && typeof obj.equipmentRanks === 'object') {
    const rawRanks = obj.equipmentRanks as Record<string, unknown>;
    for (const gearId of base.ownedEquipmentIds) {
      const rank = clampGearRank(Number(rawRanks[gearId]));
      if (rank > 0) {
        base.equipmentRanks[gearId] = rank;
      }
    }
  }

  return base;
}

function compareHighScores(a: HighScoreEntry, b: HighScoreEntry): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.wave !== a.wave) return b.wave - a.wave;
  return b.kills - a.kills;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null;
    }
    const storage = globalThis.localStorage;
    return storage ?? null;
  } catch {
    return null;
  }
}

export class MetaStore {
  private readonly storageKey: string;
  private profile: SaveProfile;

  constructor(storageKey = META_STORAGE_KEY) {
    this.storageKey = storageKey;
    this.profile = this.load();
  }

  public getProfile(): SaveProfile {
    return cloneProfile(this.profile);
  }

  public getMetaLevel(id: MetaUpgradeId): number {
    const cfg = META_UPGRADES[id];
    if (!cfg) return 0;
    const raw = this.profile.metaLevels[id] ?? 0;
    return Math.min(cfg.maxLevel, Math.max(0, Math.floor(raw)));
  }

  public purchaseMetaUpgrade(id: MetaUpgradeId): PurchaseMetaResult {
    const cfg = META_UPGRADES[id];
    if (!cfg) {
      return { ok: false, reason: '未知的机库科技节点。' };
    }

    const currentLevel = this.getMetaLevel(id);
    if (currentLevel >= cfg.maxLevel) {
      return { ok: false, reason: '该科技已达到最高等级。' };
    }

    const cost = cfg.costs[currentLevel];
    if (cost === undefined || !Number.isFinite(cost)) {
      return { ok: false, reason: '无效的升级费用配置。' };
    }

    if (this.profile.chronoShards < cost) {
      return {
        ok: false,
        reason: `时空碎片不足（需要 ${cost}，当前 ${this.profile.chronoShards}）。`,
      };
    }

    this.profile.chronoShards -= cost;
    this.profile.metaLevels[id] = currentLevel + 1;
    this.save();
    return { ok: true };
  }

  public refundAllMetaUpgrades(): number {
    let refunded = 0;

    for (const id of Object.keys(META_UPGRADES) as MetaUpgradeId[]) {
      const cfg = META_UPGRADES[id];
      const level = this.getMetaLevel(id);
      for (let rank = 0; rank < level; rank++) {
        refunded += cfg.costs[rank] ?? 0;
      }
    }

    if (refunded > 0 || Object.keys(this.profile.metaLevels).length > 0) {
      this.profile.chronoShards += refunded;
      this.profile.metaLevels = {};
      this.save();
    }

    return refunded;
  }

  public recordRunResult(result: RunResultRecord): void {
    const chronoEarned = toNonNegInt(result.chronoEarned, 0);
    const wave = toNonNegInt(result.wave, 0);
    const score = toNonNegInt(result.score, 0);
    const kills = toNonNegInt(result.kills, 0);
    const difficulty: DifficultyId = isDifficultyId(result.difficulty)
      ? result.difficulty
      : 'normal';

    this.profile.chronoShards += chronoEarned;
    this.profile.totalChronoEarned += chronoEarned;
    this.profile.runsPlayed += 1;
    if (result.victory) {
      this.profile.victories += 1;
    }
    if (wave > this.profile.bestWave) {
      this.profile.bestWave = wave;
    }

    const entry: HighScoreEntry = {
      score,
      wave,
      difficulty,
      victory: Boolean(result.victory),
      kills,
      dateIso: new Date().toISOString(),
    };

    this.profile.highScores = [...this.profile.highScores, entry]
      .sort(compareHighScores)
      .slice(0, MAX_HIGH_SCORES);

    this.save();
  }

  public unlockFieldLog(logId: string): boolean {
    if (!logId || this.profile.unlockedLogIds.includes(logId)) {
      return false;
    }
    this.profile.unlockedLogIds.push(logId);
    this.save();
    return true;
  }

  public unlockAchievement(id: AchievementId): { newlyUnlocked: boolean; rewardShards: number } {
    const cfg = ACHIEVEMENTS[id];
    if (!cfg || this.profile.unlockedAchievementIds.includes(id)) {
      return { newlyUnlocked: false, rewardShards: 0 };
    }
    this.profile.unlockedAchievementIds.push(id);
    this.profile.chronoShards += cfg.rewardChronoShards;
    this.profile.totalChronoEarned += cfg.rewardChronoShards;
    this.save();
    return { newlyUnlocked: true, rewardShards: cfg.rewardChronoShards };
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    if (!isGraphicsQuality(q)) return;
    if (this.profile.graphicsQuality === q) return;
    this.profile.graphicsQuality = q;
    this.save();
  }

  public setAudioSettings(partial: Partial<AudioSettings>): void {
    const prev = this.profile.audio;
    this.profile.audio = {
      masterVolume:
        partial.masterVolume !== undefined
          ? clampUnit(partial.masterVolume, prev.masterVolume)
          : prev.masterVolume,
      sfxVolume:
        partial.sfxVolume !== undefined
          ? clampUnit(partial.sfxVolume, prev.sfxVolume)
          : prev.sfxVolume,
      musicVolume:
        partial.musicVolume !== undefined
          ? clampUnit(partial.musicVolume, prev.musicVolume)
          : prev.musicVolume,
      muted: partial.muted !== undefined ? Boolean(partial.muted) : prev.muted,
    };
    this.save();
  }

  public dismissTutorial(): void {
    if (this.profile.tutorialDismissed) return;
    this.profile.tutorialDismissed = true;
    this.save();
  }

  public selectMech(id: MechId): void {
    if (!isMechId(id)) return;
    if (this.profile.selectedMechId === id) return;
    this.profile.selectedMechId = id;
    this.save();
  }

  public grantEquipment(id: GearId): boolean {
    if (!isGearId(id)) return false;
    if (this.profile.ownedEquipmentIds.includes(id)) {
      return false;
    }
    this.profile.ownedEquipmentIds.push(id);
    this.save();
    return true;
  }

  public equipGear(id: GearId): boolean {
    if (!isGearId(id)) return false;
    if (!this.profile.ownedEquipmentIds.includes(id)) {
      return false;
    }
    const cfg = EQUIPMENT[id];
    if (this.profile.equippedGear[cfg.slot] === id) {
      return true;
    }
    this.profile.equippedGear[cfg.slot] = id;
    this.save();
    return true;
  }

  public unequipGearSlot(slot: GearSlot): void {
    if (!GEAR_SLOTS.includes(slot)) return;
    if (this.profile.equippedGear[slot] === undefined) return;
    delete this.profile.equippedGear[slot];
    this.save();
  }

  public getEquipmentRank(id: GearId): number {
    return clampGearRank(this.profile.equipmentRanks[id]);
  }

  public upgradeEquipment(
    id: GearId
  ): { ok: boolean; newRank: number; reason?: string } {
    if (!isGearId(id) || !this.profile.ownedEquipmentIds.includes(id)) {
      return { ok: false, newRank: 0, reason: '尚未持有该装备，无法精炼。' };
    }
    const currentRank = this.getEquipmentRank(id);
    const cost = getNextGearForgeCost(currentRank);
    if (cost === null || currentRank >= MAX_GEAR_RANK) {
      return { ok: false, newRank: currentRank, reason: '该装备已精炼至满阶 +3。' };
    }
    if (this.profile.chronoShards < cost) {
      return {
        ok: false,
        newRank: currentRank,
        reason: `时空碎片不足（需要 ${cost}，当前 ${this.profile.chronoShards}）。`,
      };
    }
    this.profile.chronoShards -= cost;
    const nextRank = currentRank + 1;
    this.profile.equipmentRanks[id] = nextRank;
    this.save();
    return { ok: true, newRank: nextRank };
  }

  public resetProfile(): void {
    this.profile = createDefaultProfile();
    this.save();
  }

  private load(): SaveProfile {
    const storage = getSafeStorage();
    if (!storage) return createDefaultProfile();
    try {
      const serialized = storage.getItem(this.storageKey);
      if (!serialized) return createDefaultProfile();
      const parsed: unknown = JSON.parse(serialized);
      return sanitizeProfile(parsed);
    } catch {
      return createDefaultProfile();
    }
  }

  private save(): void {
    const storage = getSafeStorage();
    if (!storage) return;
    try {
      storage.setItem(this.storageKey, JSON.stringify(this.profile));
    } catch {
      // Ignore quota / private browsing / restricted storage failures safely.
    }
  }
}

export const metaStore = new MetaStore();
