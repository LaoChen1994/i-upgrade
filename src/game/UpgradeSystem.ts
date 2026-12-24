// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Roguelike Upgrade, Synergy Evolution & Derived Stats Engine (Zero DOM Deps)
// ============================================================================

import {
  EQUIPMENT,
  GAME_CONSTANTS,
  GEAR_SETS,
  GEAR_SET_LIST,
  MECHS,
  META_UPGRADES,
  SYNERGY_BONUSES,
  SYNERGY_LIST,
  UPGRADES,
  UPGRADE_LIST,
  getEvolutionTierForLevel,
  getGearRankMultiplier,
  type GearId,
  type GearSetId,
  type GearSlot,
  type MechId,
  type MetaUpgradeId,
  type SynergyId,
  type TowerId,
  type UpgradeConfig,
  type UpgradeEffect,
  type UpgradeId,
  type UpgradeRarity,
  type UpgradeStatTarget,
} from '../data';
import type {
  ActiveGearSetStatus,
  ActiveSynergyStatus,
  ComputedStats,
  DraftState,
} from './types';

export type DraftSource = DraftState['source'];

const BASE_DRAFT_RARITY_WEIGHTS: Readonly<Record<UpgradeRarity, number>> = {
  common: 54,
  rare: 30,
  epic: 12,
  legendary: 4,
};

const RARITY_ORDER: readonly UpgradeRarity[] = ['common', 'rare', 'epic', 'legendary'];

const DRAFT_COPY: Record<DraftSource, { title: string; subtitle: string }> = {
  level_up: {
    title: '神经矩阵升级',
    subtitle: '选择 1 项战术强化模组 · 凑齐同系 2 / 4 件激活羁绊进化',
  },
  relic: {
    title: '旧时代遗物解码',
    subtitle: '高稀有度权重提升 · 选择 1 项遗物强化模组',
  },
  starting_bonus: {
    title: '轨道空降先遣强化',
    subtitle: '开局免费三选一 · 提前确立本局战术流派',
  },
  golden_loot: {
    title: '黄金宝藏虫爆装',
    subtitle: '✨ 欧皇彩金三选二 · 连拿 2 项高阶强化！',
  },
};

export interface DraftGenerationOptions {
  forceJackpot?: boolean;
  allowJackpotRoll?: boolean;
  excludeIds?: Set<UpgradeId>;
  skipPityIncrement?: boolean;
}

type NumericStatKey = Exclude<UpgradeStatTarget, 'special_flag'>;

interface StatAccumulator {
  flat: Record<NumericStatKey, number>;
  mult: Record<NumericStatKey, number>;
  cooldownFactor: {
    dash_cooldown: number;
    orbital_cooldown: number;
    overclock_cooldown: number;
  };
  perTowerDamageMult: Partial<Record<TowerId, number>>;
  perTowerFireRateMult: Partial<Record<TowerId, number>>;
  perTowerRangeMult: Partial<Record<TowerId, number>>;
  flags: Record<string, number>;
}

function createZeroNumericMap(): Record<NumericStatKey, number> {
  return {
    player_damage: 0,
    player_fire_rate: 0,
    player_crit_chance: 0,
    player_crit_mult: 0,
    player_move_speed: 0,
    player_max_hp: 0,
    player_shield: 0,
    player_pierce: 0,
    player_multishot: 0,
    player_pickup_radius: 0,
    dash_cooldown: 0,
    orbital_damage: 0,
    orbital_cooldown: 0,
    orbital_radius: 0,
    overclock_cooldown: 0,
    overclock_power: 0,
    tower_damage: 0,
    tower_fire_rate: 0,
    tower_range: 0,
    tower_max_hp: 0,
    tower_cost_discount: 0,
    tower_splash_radius: 0,
    tower_chain_count: 0,
    tower_slow_power: 0,
    wall_thorns: 0,
    beacon_max_hp: 0,
    beacon_regen: 0,
    scrap_gain: 0,
    crystal_gain: 0,
    xp_gain: 0,
    solar_income: 0,
    chill_bonus_damage: 0,
    burn_dps: 0,
    chain_lightning_chance: 0,
    chain_lightning_damage: 0,
    lifesteal_on_kill: 0,
    armor_shred: 0,
  };
}

function createAccumulator(): StatAccumulator {
  return {
    flat: createZeroNumericMap(),
    mult: createZeroNumericMap(),
    cooldownFactor: {
      dash_cooldown: 1,
      orbital_cooldown: 1,
      overclock_cooldown: 1,
    },
    perTowerDamageMult: {},
    perTowerFireRateMult: {},
    perTowerRangeMult: {},
    flags: {},
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundClean(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function applyEffectToAccumulator(
  acc: StatAccumulator,
  effect: UpgradeEffect,
  stacks: number
): void {
  if (stacks <= 0) return;

  if (effect.stat === 'special_flag' || effect.mode === 'flag') {
    if (effect.flagId) {
      acc.flags[effect.flagId] = roundClean(
        (acc.flags[effect.flagId] ?? 0) + effect.value * stacks
      );
    }
    return;
  }

  // Handle per-tower filtered damage/fireRate/range multipliers
  if (effect.towerFilter) {
    if (effect.stat === 'tower_damage') {
      const current = acc.perTowerDamageMult[effect.towerFilter] ?? 1;
      acc.perTowerDamageMult[effect.towerFilter] = Math.max(
        0.2,
        roundClean(current + effect.value * stacks)
      );
      return;
    }
    if (effect.stat === 'tower_fire_rate') {
      const current = acc.perTowerFireRateMult[effect.towerFilter] ?? 1;
      acc.perTowerFireRateMult[effect.towerFilter] = Math.max(
        0.2,
        roundClean(current + effect.value * stacks)
      );
      return;
    }
    if (effect.stat === 'tower_range') {
      const current = acc.perTowerRangeMult[effect.towerFilter] ?? 1;
      acc.perTowerRangeMult[effect.towerFilter] = Math.max(
        0.2,
        roundClean(current + effect.value * stacks)
      );
      return;
    }
  }

  // Cooldown multiply reductions compound cleanly per distinct upgrade/meta source
  if (
    effect.mode === 'multiply' &&
    (effect.stat === 'dash_cooldown' ||
      effect.stat === 'orbital_cooldown' ||
      effect.stat === 'overclock_cooldown')
  ) {
    const sourceFactor = clamp(1 + effect.value * stacks, 0.25, 2.5);
    acc.cooldownFactor[effect.stat] *= sourceFactor;
    return;
  }

  const stat: NumericStatKey = effect.stat;
  switch (effect.mode) {
    case 'multiply':
      acc.mult[stat] += effect.value * stacks;
      break;
    case 'add':
    case 'flat':
      acc.flat[stat] += effect.value * stacks;
      break;
    default: {
      const exhaustive: never = effect.mode;
      void exhaustive;
    }
  }
}

export class UpgradeSystem {
  private metaLevels: Partial<Record<MetaUpgradeId, number>> = {};
  private mechId: MechId = 'echo7';
  private equippedGear: Partial<Record<GearSlot, GearId>> = {};
  private equipmentRanks: Partial<Record<GearId, number>> = {};
  private playerLevel = 1;
  private owned = new Map<UpgradeId, number>();
  private draftPityCounter = 0;
  private synergyStatuses: ActiveSynergyStatus[] = [];
  private gearSetStatuses: ActiveGearSetStatus[] = [];
  private cachedStats!: ComputedStats;

  constructor(
    metaLevels: Partial<Record<MetaUpgradeId, number>> = {},
    mechId: MechId = 'echo7',
    equippedGear: Partial<Record<GearSlot, GearId>> = {},
    level = 1,
    equipmentRanks: Partial<Record<GearId, number>> = {}
  ) {
    this.reset(metaLevels, mechId, equippedGear, level, equipmentRanks);
  }

  public reset(
    metaLevels: Partial<Record<MetaUpgradeId, number>> = {},
    mechId: MechId = 'echo7',
    equippedGear: Partial<Record<GearSlot, GearId>> = {},
    level = 1,
    equipmentRanks: Partial<Record<GearId, number>> = {}
  ): void {
    this.metaLevels = { ...metaLevels };
    this.mechId = MECHS[mechId] ? mechId : 'echo7';
    this.equippedGear = { ...equippedGear };
    this.equipmentRanks = { ...equipmentRanks };
    this.playerLevel = Math.max(1, Math.floor(level));
    this.owned.clear();
    this.draftPityCounter = 0;
    this.recompute();
  }

  public setPlayerLevel(level: number): void {
    const normalized = Math.max(1, Math.floor(level));
    if (normalized === this.playerLevel) return;
    this.playerLevel = normalized;
    this.recompute();
  }

  public setLoadout(
    mechId: MechId,
    equippedGear: Partial<Record<GearSlot, GearId>>,
    equipmentRanks: Partial<Record<GearId, number>> = this.equipmentRanks
  ): void {
    this.mechId = MECHS[mechId] ? mechId : 'echo7';
    this.equippedGear = { ...equippedGear };
    this.equipmentRanks = { ...equipmentRanks };
    this.recompute();
  }

  public getGearSetStatuses(): ActiveGearSetStatus[] {
    return this.gearSetStatuses.map((s) => ({ ...s }));
  }

  public getMechId(): MechId {
    return this.mechId;
  }

  public getEvolutionTier(): 0 | 1 | 2 | 3 {
    return getEvolutionTierForLevel(this.playerLevel);
  }

  public addUpgrade(id: UpgradeId): boolean {
    const cfg = UPGRADES[id];
    if (!cfg) return false;
    const current = this.owned.get(id) ?? 0;
    if (current >= cfg.maxStacks) return false;

    this.owned.set(id, current + 1);
    this.recompute();
    return true;
  }

  public getOwnedStacks(id: UpgradeId): number {
    return this.owned.get(id) ?? 0;
  }

  public getOwnedList(): Array<{ id: UpgradeId; stacks: number }> {
    const list: Array<{ id: UpgradeId; stacks: number }> = [];
    for (const [id, stacks] of this.owned.entries()) {
      if (stacks > 0) {
        list.push({ id, stacks });
      }
    }
    return list;
  }

  public getSynergyStatuses(): ActiveSynergyStatus[] {
    return this.synergyStatuses.map((status) => ({ ...status }));
  }

  /**
   * Returns the live computed stats snapshot (zero-allocation read for 60fps loops).
   * Note: `playerMultishot` includes the base 1 projectile; `beaconRegenPerSec`
   * represents total wave-clear beacon repair ratio (including GAME_CONSTANTS baseline 0.08).
   */
  public getStats(): ComputedStats {
    return this.cachedStats;
  }

  public getDiscountedTowerCost(
    scrapCost: number,
    crystalCost: number
  ): { scrap: number; crystal: number } {
    const discount = this.cachedStats.towerCostDiscount;
    const factor = 1 - discount;
    const scrap = scrapCost > 0 ? Math.max(1, Math.round(scrapCost * factor)) : 0;
    const crystal = crystalCost > 0 ? Math.max(1, Math.round(crystalCost * factor)) : 0;
    return { scrap, crystal };
  }

  public rollDraftChoices(
    source: DraftSource,
    excludeIds?: Set<UpgradeId>,
    options?: { forceJackpot?: boolean; allowJackpotRoll?: boolean }
  ): DraftState {
    const bonusRerolls = Math.max(
      0,
      Math.floor(this.cachedStats.flags['draft_rerolls_bonus'] ?? 0)
    );
    return this.generateDraft(source, 1 + bonusRerolls, {
      forceJackpot: options?.forceJackpot,
      allowJackpotRoll: options?.allowJackpotRoll,
      excludeIds,
    });
  }

  public generateDraft(
    source: DraftSource,
    rerollsRemaining: number,
    options?: DraftGenerationOptions
  ): DraftState {
    const copy = DRAFT_COPY[source];
    const countsForPity =
      source === 'level_up' || source === 'relic' || source === 'golden_loot';
    if (countsForPity && !options?.skipPityIncrement) {
      this.draftPityCounter += 1;
    }

    const pityTriggered = countsForPity && this.draftPityCounter >= 4;
    const isJackpot = Boolean(
      options?.forceJackpot ||
        source === 'golden_loot' ||
        (options?.allowJackpotRoll && Math.random() < 0.15)
    );

    const choices = this.pickDraftUpgrades(
      3,
      source,
      options?.excludeIds,
      isJackpot,
      pityTriggered
    );

    const hasHighRarity = choices.some(
      (choice) => choice.rarity === 'epic' || choice.rarity === 'legendary'
    );
    if (hasHighRarity) {
      this.draftPityCounter = 0;
    }

    const pityGuaranteed = pityTriggered && hasHighRarity;
    if (isJackpot) {
      const picksTotal = Math.max(1, Math.min(2, choices.length));
      return {
        source,
        title:
          source === 'golden_loot'
            ? '黄金宝藏虫 · 欧皇三选二'
            : '✨ 欧皇时刻 · 彩金三选二',
        subtitle: '幸运暴击！本轮可连续带走 2 项强力强化！',
        choices,
        rerollsRemaining: Math.max(0, Math.floor(rerollsRemaining)),
        isJackpot: true,
        picksTotal,
        picksRemaining: picksTotal,
        pickedIndices: [],
        pityGuaranteed,
      };
    }

    return {
      source,
      title: copy.title,
      subtitle: pityGuaranteed
        ? '✨ 保底触发！本轮必出史诗/传说强化'
        : copy.subtitle,
      choices,
      rerollsRemaining: Math.max(0, Math.floor(rerollsRemaining)),
      isJackpot: false,
      picksTotal: 1,
      picksRemaining: 1,
      pickedIndices: [],
      pityGuaranteed,
    };
  }

  public rerollDraft(current: DraftState): DraftState | null {
    if (current.rerollsRemaining <= 0) return null;
    if ((current.pickedIndices?.length ?? 0) > 0) return null;

    const excludeIds = new Set<UpgradeId>(current.choices.map((choice) => choice.id));
    return this.generateDraft(current.source, current.rerollsRemaining - 1, {
      forceJackpot: Boolean(current.isJackpot),
      allowJackpotRoll: false,
      excludeIds,
      skipPityIncrement: true,
    });
  }

  private getEffectiveRarityWeights(
    source: DraftSource,
    isJackpot = false
  ): Record<UpgradeRarity, number> {
    const luck = Math.max(0, this.cachedStats.flags['draft_luck_bonus'] ?? 0);

    if (isJackpot) {
      let common = 10;
      let rare = 30;
      let epic = 36;
      let legendary = 24;
      if (luck > 0) {
        common = Math.max(4, common * (1 - luck * 0.4));
        epic *= 1 + luck * 0.5;
        legendary *= 1 + luck * 0.8;
      }
      return { common, rare, epic, legendary };
    }

    let common = BASE_DRAFT_RARITY_WEIGHTS.common;
    let rare = BASE_DRAFT_RARITY_WEIGHTS.rare;
    let epic = BASE_DRAFT_RARITY_WEIGHTS.epic;
    let legendary = BASE_DRAFT_RARITY_WEIGHTS.legendary;

    if (luck > 0) {
      common = Math.max(18, common * (1 - luck * 0.5));
      rare *= 1 + luck * 1.0;
      epic *= 1 + luck * 1.5;
      legendary *= 1 + luck * 2.0;
    }

    if (source === 'relic') {
      common *= 0.45;
      rare *= 1.35;
      epic *= 1.8;
      legendary *= 2.25;
    }

    return { common, rare, epic, legendary };
  }

  private pickDraftUpgrades(
    count: number,
    source: DraftSource,
    excludeIds?: Set<UpgradeId>,
    isJackpot = false,
    forceHighRarity = false
  ): UpgradeConfig[] {
    const allEligible = UPGRADE_LIST.filter(
      (cfg) => (this.owned.get(cfg.id) ?? 0) < cfg.maxStacks
    );
    if (allEligible.length === 0) return [];

    const preferredPool =
      excludeIds && excludeIds.size > 0
        ? allEligible.filter((cfg) => !excludeIds.has(cfg.id))
        : allEligible;

    const picked: UpgradeConfig[] = [];
    const pickedIds = new Set<UpgradeId>();
    const weights = this.getEffectiveRarityWeights(source, isJackpot);

    const drawWeightedOne = (
      pool: UpgradeConfig[],
      allowedRarities?: ReadonlySet<UpgradeRarity>
    ): boolean => {
      const remaining = pool.filter(
        (cfg) =>
          !pickedIds.has(cfg.id) &&
          (!allowedRarities || allowedRarities.has(cfg.rarity))
      );
      if (remaining.length === 0) return false;

      const buckets: Record<UpgradeRarity, UpgradeConfig[]> = {
        common: [],
        rare: [],
        epic: [],
        legendary: [],
      };
      for (const item of remaining) {
        buckets[item.rarity].push(item);
      }

      let totalRarityWeight = 0;
      for (const rarity of RARITY_ORDER) {
        if (buckets[rarity].length > 0) {
          totalRarityWeight += weights[rarity];
        }
      }

      let chosenRarity: UpgradeRarity = remaining[0].rarity;
      if (totalRarityWeight > 0) {
        let roll = Math.random() * totalRarityWeight;
        for (const rarity of RARITY_ORDER) {
          if (buckets[rarity].length === 0) continue;
          roll -= weights[rarity];
          if (roll <= 0) {
            chosenRarity = rarity;
            break;
          }
        }
      }

      const bucket = buckets[chosenRarity];
      const chosen = bucket[Math.floor(Math.random() * bucket.length)];
      picked.push(chosen);
      pickedIds.add(chosen.id);
      return true;
    };

    const drawGuaranteedTier = (allowedRarities: ReadonlySet<UpgradeRarity>): void => {
      if (picked.length >= count) return;
      if (!drawWeightedOne(preferredPool, allowedRarities)) {
        drawWeightedOne(allEligible, allowedRarities);
      }
    };

    const highRaritySet = new Set<UpgradeRarity>(['epic', 'legendary']);
    const rarePlusSet = new Set<UpgradeRarity>(['rare', 'epic', 'legendary']);

    if (isJackpot) {
      // Guarantee at least 1 epic/legendary AND at least 2 rare+ cards out of 3
      drawGuaranteedTier(highRaritySet);
      drawGuaranteedTier(rarePlusSet);
    } else if (forceHighRarity) {
      // 4-Draft Pity: guarantee at least 1 epic/legendary
      drawGuaranteedTier(highRaritySet);
    }

    // Fill remaining slots from preferred (non-excluded) pool, then fall back to all eligible
    while (picked.length < count && drawWeightedOne(preferredPool)) {
      // keep drawing
    }
    while (picked.length < count && drawWeightedOne(allEligible)) {
      // keep drawing
    }

    // Shuffle so guaranteed high-rarity cards aren't always fixed in slot 0
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = picked[i];
      picked[i] = picked[j];
      picked[j] = tmp;
    }

    return picked;
  }

  private recompute(): void {
    const acc = createAccumulator();

    // 1. Apply permanent Meta-Progression upgrades
    for (const id of Object.keys(META_UPGRADES) as MetaUpgradeId[]) {
      const cfg = META_UPGRADES[id];
      const rawLevel = this.metaLevels[id] ?? 0;
      const level = clamp(Math.floor(rawLevel), 0, cfg.maxLevel);
      if (level <= 0) continue;

      for (const effect of cfg.effectPerLevel) {
        applyEffectToAccumulator(acc, effect, level);
      }
    }

    // 2. Apply Selected Mech base stats & active Evolution stages (up to current player level)
    const mech = MECHS[this.mechId] ?? MECHS.echo7;
    for (const effect of mech.baseStatsEffects) {
      applyEffectToAccumulator(acc, effect, 1);
    }
    const activeEvoTier = getEvolutionTierForLevel(this.playerLevel);
    for (const stage of mech.evolutions) {
      if (stage.tier <= activeEvoTier) {
        for (const effect of stage.bonusEffects) {
          applyEffectToAccumulator(acc, effect, 1);
        }
      }
    }

    // 3. Apply all equipped Gear pieces (scaled by Forging Rank +0..+3) & tally 4 Set Resonances
    const appliedGear = new Set<GearId>();
    const gearSetCounts: Record<GearSetId, number> = {
      dyson_sovereign: 0,
      void_cataclysm: 0,
      cryo_storm: 0,
      titan_bastion: 0,
    };

    for (const [slot, gearId] of Object.entries(this.equippedGear) as Array<
      [GearSlot, GearId | undefined]
    >) {
      if (!gearId || appliedGear.has(gearId)) continue;
      const gearCfg = EQUIPMENT[gearId];
      if (!gearCfg || gearCfg.slot !== slot) continue;
      appliedGear.add(gearId);
      gearSetCounts[gearCfg.setId] += 1;

      const rankMult = getGearRankMultiplier(this.equipmentRanks[gearId]);
      for (const effect of gearCfg.effects) {
        if (effect.stat === 'special_flag' || effect.mode === 'flag') {
          // Scale numeric MW bonus flags slightly; keep boolean/reroll flags at 1x
          const isScaledFlag = effect.flagId === 'gear_dyson_plate_mw';
          applyEffectToAccumulator(acc, effect, isScaledFlag ? rankMult : 1);
        } else {
          // Keep integer pierce/multishot clean by preserving base or scaling gently
          const isDiscrete =
            effect.stat === 'player_pierce' ||
            effect.stat === 'player_multishot' ||
            effect.stat === 'tower_chain_count';
          applyEffectToAccumulator(acc, effect, isDiscrete ? 1 : rankMult);
        }
      }
    }

    // 3b. Evaluate & apply 2-piece and 4-piece Equipment Set Resonances
    const nextGearSets: ActiveGearSetStatus[] = [];
    for (const setCfg of GEAR_SET_LIST) {
      const count = gearSetCounts[setCfg.id];
      let activeTier: 0 | 2 | 4 = 0;
      const [tier2, tier4] = GEAR_SETS[setCfg.id].tiers;
      if (count >= tier2.requiredCount) {
        activeTier = 2;
        for (const effect of tier2.effects) {
          applyEffectToAccumulator(acc, effect, 1);
        }
      }
      if (count >= tier4.requiredCount) {
        activeTier = 4;
        for (const effect of tier4.effects) {
          applyEffectToAccumulator(acc, effect, 1);
        }
      }
      nextGearSets.push({
        id: setCfg.id,
        count,
        activeTier,
      });
    }
    this.gearSetStatuses = nextGearSets;

    // 4. Apply owned Roguelike upgrades & tally synergy counts (total stacks per synergySet)
    const synergyCounts: Record<SynergyId, number> = {
      stormfront: 0,
      cryo_shatter: 0,
      scorched_earth: 0,
      ark_aegis: 0,
    };

    for (const [id, stacks] of this.owned.entries()) {
      if (stacks <= 0) continue;
      const cfg = UPGRADES[id];
      if (!cfg) continue;

      synergyCounts[cfg.synergySet] += stacks;

      for (const effect of cfg.effects) {
        applyEffectToAccumulator(acc, effect, stacks);
      }
    }

    // 3. Evaluate & apply 2-piece and 4-piece Synergy Evolutions
    const nextSynergies: ActiveSynergyStatus[] = [];
    for (const synergy of SYNERGY_LIST) {
      const count = synergyCounts[synergy.id];
      let activeTier: 0 | 2 | 4 = 0;

      const [tier2, tier4] = SYNERGY_BONUSES[synergy.id].tiers;
      if (count >= tier2.requiredCount) {
        activeTier = 2;
        for (const effect of tier2.effects) {
          applyEffectToAccumulator(acc, effect, 1);
        }
      }
      if (count >= tier4.requiredCount) {
        activeTier = 4;
        for (const effect of tier4.effects) {
          applyEffectToAccumulator(acc, effect, 1);
        }
      }

      nextSynergies.push({
        id: synergy.id,
        count,
        activeTier,
      });
    }
    this.synergyStatuses = nextSynergies;

    // 4. Finalize Derived Stats from GAME_CONSTANTS baselines + safety clamps
    const p = GAME_CONSTANTS.player;
    const combine = (base: number, key: NumericStatKey, minMult = 0.2): number =>
      (base + acc.flat[key]) * Math.max(minMult, 1 + acc.mult[key]);

    const dashCooldownRaw =
      (p.dashBaseCooldownSec + acc.flat.dash_cooldown) * acc.cooldownFactor.dash_cooldown;
    const orbitalCooldownRaw =
      (p.orbitalBaseCooldownSec + acc.flat.orbital_cooldown) *
      acc.cooldownFactor.orbital_cooldown;
    const overclockCooldownRaw =
      (p.overclockBaseCooldownSec + acc.flat.overclock_cooldown) *
      acc.cooldownFactor.overclock_cooldown;

    this.cachedStats = {
      // Player combat
      playerDamage: Math.max(1, roundClean(combine(p.weaponDamage, 'player_damage'))),
      playerFireRate: Math.max(0.5, roundClean(combine(p.weaponFireRate, 'player_fire_rate'))),
      playerCritChance: clamp(
        roundClean(combine(p.weaponCritChance, 'player_crit_chance')),
        0,
        0.95
      ),
      playerCritMult: Math.max(1, roundClean(combine(p.weaponCritMult, 'player_crit_mult'))),
      playerMoveSpeed: Math.max(2, roundClean(combine(p.baseMoveSpeed, 'player_move_speed'))),
      playerMaxHp: Math.max(20, Math.round(combine(p.baseMaxHp, 'player_max_hp'))),
      playerMaxShield: Math.max(0, Math.round(combine(p.baseShield, 'player_shield'))),
      playerPierce: Math.max(0, Math.round(combine(0, 'player_pierce'))),
      playerMultishot: Math.max(1, Math.round(combine(1, 'player_multishot'))),
      playerPickupRadius: Math.max(
        1.5,
        roundClean(combine(p.basePickupRadius, 'player_pickup_radius'))
      ),
      dashCooldown: Math.max(0.8, roundClean(dashCooldownRaw)),
      orbitalDamage: Math.max(20, roundClean(combine(p.orbitalBaseDamage, 'orbital_damage'))),
      orbitalCooldown: Math.max(8, roundClean(orbitalCooldownRaw)),
      orbitalRadius: Math.max(2, roundClean(combine(p.orbitalBaseRadius, 'orbital_radius'))),
      overclockCooldown: Math.max(7, roundClean(overclockCooldownRaw)),
      overclockPower: Math.max(0.25, roundClean(combine(1, 'overclock_power'))),

      // Global tower modifiers
      towerDamageMult: Math.max(0.2, roundClean(combine(1, 'tower_damage'))),
      towerFireRateMult: Math.max(0.2, roundClean(combine(1, 'tower_fire_rate'))),
      towerRangeMult: Math.max(0.2, roundClean(combine(1, 'tower_range'))),
      towerMaxHpMult: Math.max(0.2, roundClean(combine(1, 'tower_max_hp'))),
      towerCostDiscount: clamp(roundClean(combine(0, 'tower_cost_discount')), 0, 0.45),
      towerSplashBonus: Math.max(0, roundClean(combine(0, 'tower_splash_radius'))),
      towerChainBonus: Math.max(0, Math.round(combine(0, 'tower_chain_count'))),
      towerSlowBonus: clamp(roundClean(combine(0, 'tower_slow_power')), 0, 0.45),
      wallThornsBonus: Math.max(0, roundClean(combine(0, 'wall_thorns'))),

      // Per-tower overrides
      perTowerDamageMult: acc.perTowerDamageMult,
      perTowerFireRateMult: acc.perTowerFireRateMult,
      perTowerRangeMult: acc.perTowerRangeMult,

      // Beacon
      beaconMaxHp: Math.max(
        100,
        Math.round(combine(GAME_CONSTANTS.beaconBaseMaxHp, 'beacon_max_hp'))
      ),
      beaconRegenPerSec: clamp(
        roundClean(combine(GAME_CONSTANTS.beaconWaveClearRegenRatio, 'beacon_regen')),
        0,
        0.5
      ),

      // Economy
      scrapGainMult: Math.max(0.2, roundClean(combine(1, 'scrap_gain'))),
      crystalGainMult: Math.max(0.2, roundClean(combine(1, 'crystal_gain'))),
      xpGainMult: Math.max(0.2, roundClean(combine(1, 'xp_gain'))),
      solarIncomeMult: Math.max(0.2, roundClean(combine(1, 'solar_income'))),

      // Status & Elemental
      chillBonusDamage: Math.max(0, roundClean(combine(0, 'chill_bonus_damage'))),
      burnDpsBonus: Math.max(0, roundClean(combine(0, 'burn_dps'))),
      chainLightningChance: clamp(
        roundClean(combine(0, 'chain_lightning_chance')),
        0,
        1
      ),
      chainLightningDamage: Math.max(
        0,
        roundClean(combine(0, 'chain_lightning_damage'))
      ),
      lifestealOnKill: Math.max(0, roundClean(combine(0, 'lifesteal_on_kill'))),
      armorShred: clamp(roundClean(combine(0, 'armor_shred')), 0, 0.75),

      // Special flags & meta flags
      flags: acc.flags,
    };
  }
}
