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
  TACTICAL_MUTATORS,
  clampGearRank,
  getNextGearForgeCost,
  type AchievementId,
  type DifficultyId,
  type GearId,
  type GearSlot,
  type MechId,
  type MetaUpgradeId,
  type MutatorId,
} from '../data';
import type {
  AudioSettings,
  BountyCompletionToast,
  BountyType,
  DailyTrialRecord,
  FieldBounty,
  GraphicsQuality,
  HighScoreEntry,
  LoadoutPreset,
  SaveProfile,
} from './types';

export const META_STORAGE_KEY = 'last_beacon_save_v1';
const MAX_HIGH_SCORES = 10;
const MAX_DAILY_RECORDS = 14;
const ACTIVE_BOUNTY_SLOTS = 3;

export interface FieldBountyTemplate {
  readonly kind: BountyType;
  readonly title: string;
  readonly target: number;
  readonly rewardChrono: number;
}

export const FIELD_BOUNTY_POOL: readonly FieldBountyTemplate[] = [
  { kind: 'combo_20', title: '单局达成 20 连杀', target: 20, rewardChrono: 20 },
  { kind: 's_grades_2', title: '无伤 S 级守波 2 次', target: 2, rewardChrono: 25 },
  { kind: 'golden_loot_1', title: '截杀 1 只黄金宝藏虫', target: 1, rewardChrono: 25 },
  { kind: 'build_towers_8', title: '建造 8 座防御塔', target: 8, rewardChrono: 20 },
  { kind: 'kill_enemies_60', title: '歼灭 60 只异星虫族', target: 60, rewardChrono: 20 },
  { kind: 'fever_2', title: '触发 2 次狂热过载', target: 2, rewardChrono: 25 },
];

const BOUNTY_TEMPLATE_MAP: Readonly<Record<BountyType, FieldBountyTemplate>> = {
  combo_20: FIELD_BOUNTY_POOL[0],
  s_grades_2: FIELD_BOUNTY_POOL[1],
  golden_loot_1: FIELD_BOUNTY_POOL[2],
  build_towers_8: FIELD_BOUNTY_POOL[3],
  kill_enemies_60: FIELD_BOUNTY_POOL[4],
  fever_2: FIELD_BOUNTY_POOL[5],
};

function isBountyType(value: unknown): value is BountyType {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(BOUNTY_TEMPLATE_MAP, value)
  );
}

function createBountyFromTemplate(
  tpl: FieldBountyTemplate,
  idSuffix: string | number
): FieldBounty {
  return {
    id: `${tpl.kind}_${idSuffix}`,
    kind: tpl.kind,
    title: tpl.title,
    target: tpl.target,
    progress: 0,
    rewardChrono: tpl.rewardChrono,
  };
}

function createInitialBounties(): FieldBounty[] {
  const starterKinds: readonly BountyType[] = [
    'kill_enemies_60',
    'build_towers_8',
    'combo_20',
  ];
  return starterKinds.map((kind, idx) =>
    createBountyFromTemplate(BOUNTY_TEMPLATE_MAP[kind], `init_${idx}`)
  );
}

function pickReplacementBounty(
  excludedKinds: ReadonlySet<BountyType>,
  completedCount: number
): FieldBounty {
  const candidates = FIELD_BOUNTY_POOL.filter((tpl) => !excludedKinds.has(tpl.kind));
  const pool = candidates.length > 0 ? candidates : FIELD_BOUNTY_POOL;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return createBountyFromTemplate(chosen, `${Date.now()}_${completedCount}`);
}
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
    winStreak: 0,
    bestWinStreak: 0,
    activeBounties: createInitialBounties(),
    bountiesCompleted: 0,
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
    loadoutPresets: [null, null, null],
    selectedMutators: [],
    completedDailyDates: [],
    dailyRecords: {},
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

function isMutatorId(value: unknown): value is MutatorId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(TACTICAL_MUTATORS, value)
  );
}

function clonePreset(preset: LoadoutPreset | null): LoadoutPreset | null {
  if (!preset) return null;
  return {
    name: preset.name,
    mechId: preset.mechId,
    equippedGear: { ...preset.equippedGear },
  };
}

function cloneProfile(profile: SaveProfile): SaveProfile {
  return {
    version: profile.version,
    chronoShards: profile.chronoShards,
    totalChronoEarned: profile.totalChronoEarned,
    runsPlayed: profile.runsPlayed,
    victories: profile.victories,
    bestWave: profile.bestWave,
    winStreak: profile.winStreak,
    bestWinStreak: profile.bestWinStreak,
    activeBounties: profile.activeBounties.map((bounty) => ({ ...bounty })),
    bountiesCompleted: profile.bountiesCompleted,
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
    loadoutPresets: profile.loadoutPresets.map(clonePreset),
    selectedMutators: [...profile.selectedMutators],
    completedDailyDates: [...profile.completedDailyDates],
    dailyRecords: Object.fromEntries(
      Object.entries(profile.dailyRecords ?? {}).map(([dateKey, rec]) => [dateKey, { ...rec }])
    ),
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
  base.winStreak = toNonNegInt(obj.winStreak, 0);
  base.bestWinStreak = Math.max(base.winStreak, toNonNegInt(obj.bestWinStreak, 0));
  base.bountiesCompleted = toNonNegInt(obj.bountiesCompleted, 0);

  if (Array.isArray(obj.activeBounties)) {
    const validBounties: FieldBounty[] = [];
    const seenKinds = new Set<BountyType>();
    for (const item of obj.activeBounties) {
      if (validBounties.length >= ACTIVE_BOUNTY_SLOTS) break;
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (!isBountyType(rec.kind) || seenKinds.has(rec.kind)) continue;
      const tpl = BOUNTY_TEMPLATE_MAP[rec.kind];
      seenKinds.add(rec.kind);
      const rawProgress = toNonNegInt(rec.progress, 0);
      validBounties.push({
        id:
          typeof rec.id === 'string' && rec.id.trim().length > 0
            ? rec.id
            : `${tpl.kind}_restored_${validBounties.length}`,
        kind: tpl.kind,
        title: tpl.title,
        target: tpl.target,
        progress: Math.min(Math.max(0, tpl.target - 1), rawProgress),
        rewardChrono: tpl.rewardChrono,
      });
    }
    for (const tpl of FIELD_BOUNTY_POOL) {
      if (validBounties.length >= ACTIVE_BOUNTY_SLOTS) break;
      if (seenKinds.has(tpl.kind)) continue;
      seenKinds.add(tpl.kind);
      validBounties.push(createBountyFromTemplate(tpl, `fill_${validBounties.length}`));
    }
    base.activeBounties = validBounties;
  }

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

  if (Array.isArray(obj.loadoutPresets)) {
    for (let i = 0; i < 3; i++) {
      const item = obj.loadoutPresets[i];
      if (!item || typeof item !== 'object') {
        base.loadoutPresets[i] = null;
        continue;
      }
      const rec = item as Record<string, unknown>;
      const mechId: MechId = isMechId(rec.mechId) ? rec.mechId : 'echo7';
      const eq: Partial<Record<GearSlot, GearId>> = {};
      if (rec.equippedGear && typeof rec.equippedGear === 'object') {
        const rawEq = rec.equippedGear as Record<string, unknown>;
        for (const slot of GEAR_SLOTS) {
          const cand = rawEq[slot];
          if (isGearId(cand) && ownedGearSet.has(cand) && EQUIPMENT[cand].slot === slot) {
            eq[slot] = cand;
          }
        }
      }
      base.loadoutPresets[i] = {
        name:
          typeof rec.name === 'string' && rec.name.trim().length > 0
            ? rec.name.trim().slice(0, 20)
            : `预设 ${i + 1}`,
        mechId,
        equippedGear: eq,
      };
    }
  }

  if (Array.isArray(obj.selectedMutators)) {
    const seenMut = new Set<MutatorId>();
    for (const m of obj.selectedMutators) {
      if (isMutatorId(m) && !seenMut.has(m)) {
        seenMut.add(m);
        base.selectedMutators.push(m);
      }
    }
  }

  if (Array.isArray(obj.completedDailyDates)) {
    const seenDates = new Set<string>();
    for (const d of obj.completedDailyDates) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !seenDates.has(d)) {
        seenDates.add(d);
        base.completedDailyDates.push(d);
      }
    }
  }

  if (obj.dailyRecords && typeof obj.dailyRecords === 'object') {
    const rawDaily = obj.dailyRecords as Record<string, unknown>;
    const validEntries: Array<[string, DailyTrialRecord]> = [];
    for (const [dateKey, val] of Object.entries(rawDaily)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !val || typeof val !== 'object') continue;
      const rec = val as Record<string, unknown>;
      validEntries.push([
        dateKey,
        {
          score: toNonNegInt(rec.score, 0),
          wave: toNonNegInt(rec.wave, 0),
          victory: Boolean(rec.victory),
          mechId: isMechId(rec.mechId) ? rec.mechId : 'echo7',
        },
      ]);
    }
    validEntries.sort((a, b) => b[0].localeCompare(a[0]));
    base.dailyRecords = Object.fromEntries(validEntries.slice(0, MAX_DAILY_RECORDS));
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

  public recordRunResult(result: RunResultRecord): {
    isNewBestScore: boolean;
    isNewBestWave: boolean;
  } {
    const chronoEarned = toNonNegInt(result.chronoEarned, 0);
    const wave = toNonNegInt(result.wave, 0);
    const score = toNonNegInt(result.score, 0);
    const kills = toNonNegInt(result.kills, 0);
    const difficulty: DifficultyId = isDifficultyId(result.difficulty)
      ? result.difficulty
      : 'normal';

    const prevBestScore = this.profile.highScores[0]?.score ?? 0;
    const prevBestWave = this.profile.bestWave ?? 0;
    const isNewBestScore = score > 0 && score > prevBestScore;
    const isNewBestWave = wave > 0 && wave > prevBestWave;

    this.profile.chronoShards += chronoEarned;
    this.profile.totalChronoEarned += chronoEarned;
    this.profile.runsPlayed += 1;
    if (result.victory) {
      this.profile.victories += 1;
      this.profile.winStreak += 1;
      this.profile.bestWinStreak = Math.max(
        this.profile.bestWinStreak,
        this.profile.winStreak
      );
    } else {
      this.profile.winStreak = 0;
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
    return { isNewBestScore, isNewBestWave };
  }

  public addChronoShards(amount: number): void {
    const gain = toNonNegInt(amount, 0);
    if (gain <= 0) return;
    this.profile.chronoShards += gain;
    this.profile.totalChronoEarned += gain;
    this.save();
  }

  public progressBounty(
    kind: BountyType,
    value: number,
    mode: 'add' | 'max' = 'add'
  ): BountyCompletionToast | null {
    if (!Number.isFinite(value) || value <= 0) return null;
    const idx = this.profile.activeBounties.findIndex((b) => b.kind === kind);
    if (idx < 0) return null;

    const bounty = this.profile.activeBounties[idx];
    const nextRaw = mode === 'max' ? Math.max(bounty.progress, value) : bounty.progress + value;
    const nextProgress = Math.min(bounty.target, Math.max(0, Math.floor(nextRaw)));
    if (nextProgress === bounty.progress && nextProgress < bounty.target) {
      return null;
    }

    bounty.progress = nextProgress;
    if (bounty.progress >= bounty.target) {
      this.profile.chronoShards += bounty.rewardChrono;
      this.profile.totalChronoEarned += bounty.rewardChrono;
      this.profile.bountiesCompleted += 1;

      const toast: BountyCompletionToast = {
        title: bounty.title,
        rewardChrono: bounty.rewardChrono,
      };

      const excludedKinds = new Set<BountyType>(
        this.profile.activeBounties.map((b) => b.kind)
      );
      this.profile.activeBounties[idx] = pickReplacementBounty(
        excludedKinds,
        this.profile.bountiesCompleted
      );
      this.save();
      return toast;
    }

    this.save();
    return null;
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

  public autoEquipBestGear(): number {
    const rarityScore: Record<string, number> = {
      common: 100,
      rare: 200,
      epic: 300,
      legendary: 400,
    };
    let equippedCount = 0;
    for (const slot of GEAR_SLOTS) {
      let bestId: GearId | null = null;
      let bestScore = -1;
      for (const gid of this.profile.ownedEquipmentIds) {
        const cfg = EQUIPMENT[gid];
        if (!cfg || cfg.slot !== slot) continue;
        const rank = this.getEquipmentRank(gid);
        const score = (rarityScore[cfg.rarity] ?? 100) + rank * 35;
        if (score > bestScore) {
          bestScore = score;
          bestId = gid;
        }
      }
      if (bestId) {
        this.profile.equippedGear[slot] = bestId;
        equippedCount += 1;
      }
    }
    this.save();
    return equippedCount;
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

  public toggleMutator(id: MutatorId): void {
    if (!isMutatorId(id)) return;
    const idx = this.profile.selectedMutators.indexOf(id);
    if (idx >= 0) {
      this.profile.selectedMutators.splice(idx, 1);
    } else {
      this.profile.selectedMutators.push(id);
    }
    this.save();
  }

  public clearMutators(): void {
    if (this.profile.selectedMutators.length === 0) return;
    this.profile.selectedMutators = [];
    this.save();
  }

  public markDailyCompleted(dateKey: string, bonusShards: number): boolean {
    if (this.profile.completedDailyDates.includes(dateKey)) return false;
    this.profile.completedDailyDates.push(dateKey);
    if (bonusShards > 0) {
      this.profile.chronoShards += bonusShards;
      this.profile.totalChronoEarned += bonusShards;
    }
    this.save();
    return true;
  }

  public recordDailyTrialResult(dateKey: string, record: DailyTrialRecord): boolean {
    if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return false;
    }
    const clean: DailyTrialRecord = {
      score: toNonNegInt(record.score, 0),
      wave: toNonNegInt(record.wave, 0),
      victory: Boolean(record.victory),
      mechId: isMechId(record.mechId) ? record.mechId : 'echo7',
    };

    const records = (this.profile.dailyRecords ??= {});
    const existing = records[dateKey];
    const shouldUpdate =
      !existing ||
      clean.score > existing.score ||
      (clean.victory && !existing.victory) ||
      (clean.score === existing.score && clean.wave > existing.wave);

    if (!shouldUpdate) {
      return false;
    }

    records[dateKey] = existing
      ? {
          score: Math.max(existing.score, clean.score),
          wave: Math.max(existing.wave, clean.wave),
          victory: existing.victory || clean.victory,
          mechId:
            clean.score >= existing.score || (clean.victory && !existing.victory)
              ? clean.mechId
              : existing.mechId,
        }
      : clean;

    const sortedKeys = Object.keys(records).sort((a, b) => b.localeCompare(a));
    if (sortedKeys.length > MAX_DAILY_RECORDS) {
      const trimmed: Record<string, DailyTrialRecord> = {};
      for (const key of sortedKeys.slice(0, MAX_DAILY_RECORDS)) {
        trimmed[key] = records[key];
      }
      this.profile.dailyRecords = trimmed;
    }

    this.save();
    return true;
  }

  public saveLoadoutPreset(slot: 0 | 1 | 2): void {
    const mechName = MECHS[this.profile.selectedMechId]?.callsign ?? 'MECH';
    this.profile.loadoutPresets[slot] = {
      name: `预设 ${slot + 1} · ${mechName}`,
      mechId: this.profile.selectedMechId,
      equippedGear: { ...this.profile.equippedGear },
    };
    this.save();
  }

  public applyLoadoutPreset(slot: 0 | 1 | 2): boolean {
    const preset = this.profile.loadoutPresets[slot];
    if (!preset) return false;
    this.profile.selectedMechId = isMechId(preset.mechId) ? preset.mechId : 'echo7';
    const nextEquipped: Partial<Record<GearSlot, GearId>> = {};
    for (const slotKey of GEAR_SLOTS) {
      const gid = preset.equippedGear[slotKey];
      if (gid && this.profile.ownedEquipmentIds.includes(gid) && EQUIPMENT[gid]?.slot === slotKey) {
        nextEquipped[slotKey] = gid;
      }
    }
    this.profile.equippedGear = nextEquipped;
    this.save();
    return true;
  }

  public exportSaveCode(): string {
    const json = JSON.stringify(this.profile);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return `LB8:${btoa(binary)}`;
  }

  public importSaveCode(code: string): { ok: boolean; reason?: string } {
    const trimmed = (code ?? '').trim();
    if (!trimmed.startsWith('LB8:')) {
      return { ok: false, reason: '无效的存档码格式（应以 LB8: 开头）。' };
    }
    try {
      const binary = atob(trimmed.slice(4));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const json = new TextDecoder().decode(bytes);
      const parsed: unknown = JSON.parse(json);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, reason: '存档数据解析失败。' };
      }
      this.profile = sanitizeProfile(parsed);
      this.save();
      return { ok: true };
    } catch {
      return { ok: false, reason: '存档码已损坏或格式不正确。' };
    }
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
