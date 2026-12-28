// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Launch-Grade Tactical Sci-Fi UI Controller (Zero-Thrash Smart Diffing)
// ============================================================================

import {
  ACHIEVEMENT_LIST,
  BIOMES,
  DIFFICULTY_LIST,
  FIELD_LOGS,
  GEAR_SETS,
  MECHS,
  MECH_LIST,
  META_UPGRADE_LIST,
  RARITY_LABELS,
  SYNERGY_BONUSES,
  TACTICAL_MUTATORS,
  TOWERS,
  TOWER_LIST,
  UPGRADES,
  WEAPON_MODE_LIST,
  computeMutatorChronoMult,
  type DifficultyId,
  type GearId,
  type GearSlot,
  type MechId,
  type MetaUpgradeId,
  type MutatorId,
  type TowerConfig,
  type TowerId,
  type TowerTargetPriority,
  type WeaponModeId,
} from '../data';
import type { IGameController } from '../game/GameController';
import type {
  GameScreen,
  GameStateSnapshot,
  GraphicsQuality,
  SelectedTowerSnapshot,
} from '../game/types';
import { MinimapRenderer } from './MinimapRenderer';
import {
  BIOME_HAZARD_TEXT,
  DIRECTION_LABELS,
  EVOLUTION_TIER_BADGES,
  GEAR_SLOT_ICONS,
  MECH_ICONS,
  MECH_ROLE_LABELS,
  MECH_SHORT_NAMES,
  TOWER_ICONS,
  TOWER_PRIORITY_LABELS,
  TOWER_ROLE_LABELS,
  UI_ICONS,
  WEAPON_ICONS,
  WEAPON_SHORT_LABELS,
  escapeHtml,
  formatNum,
  renderCommsPortraitSvg,
} from './icons';
import {
  type ArmoryFilter,
  type CodexTab,
  PLAIN_SLOT_LABELS,
  countEquippedGear,
  getGearSetTooltip,
  getSynergyTooltip,
  highlightCopyNumbers,
} from './modalHelpers';

type ModalsModule = typeof import('./modals');

const PLAIN_DIFFICULTY_DESCRIPTIONS: Record<DifficultyId, string> = {
  normal: '标准节奏 · 体验完整 10 波',
  veteran: '怪血 +35% · 准备 -5s · 碎片 ×1.4',
  endless_rush: '开局送三选一 · 爽快节奏 · 碎片 ×1.6',
};

const TOWER_SHORT_NAMES: Record<TowerId, string> = {
  pulse_turret: '脉冲机枪',
  plasma_mortar: '迫击炮',
  cryo_pylon: '冰霜塔',
  arc_tesla: '闪电塔',
  alloy_wall: '防爆墙',
  solar_collector: '发电塔',
  railgun_spire: '轨道炮',
  drone_hub: '无人机',
};

const TOWER_SYNERGY_HINTS: Partial<Record<TowerId, { tone: 'cyan' | 'amber'; text: string }>> = {
  cryo_pylon: {
    tone: 'cyan',
    text: '联动：附近闪电/轨道炮触发「脆裂过载 +35%」· 迫击炮触发「热能蒸爆 +30%」',
  },
  arc_tesla: {
    tone: 'cyan',
    text: '联动：攻击冰霜塔减速目标触发「脆裂过载 +35% 暴击」',
  },
  railgun_spire: {
    tone: 'cyan',
    text: '联动：狙击冰霜塔减速目标触发「脆裂过载 +35% 暴击」',
  },
  plasma_mortar: {
    tone: 'amber',
    text: '联动：轰击冰霜塔减速目标触发「热能蒸爆 +30% 范围伤」',
  },
  solar_collector: {
    tone: 'amber',
    text: '联动：提供「日耀光环」周边攻速加成与维修，供电≥120%全图超载 +15%',
  },
};

type TitleDrawer = 'armory' | 'trials' | 'hangar' | 'codex' | 'settings' | null;

interface TowerSlotRefs {
  button: HTMLButtonElement;
  scrapVal: HTMLElement;
  crystalWrap: HTMLElement;
  crystalVal: HTMLElement;
  discountBadge: HTMLElement;
}

interface LaneBadgeRefs {
  el: HTMLDivElement;
  arrow: HTMLSpanElement;
  dir: HTMLSpanElement;
  chips: HTMLSpanElement[];
  lastKey: string;
}

interface PoiLocatorRefs {
  el: HTMLDivElement;
  arrow: HTMLSpanElement;
  dot: HTMLSpanElement;
  label: HTMLSpanElement;
  lastKey: string;
}

export class UIController {
  private readonly root: HTMLElement;
  private readonly controller: IGameController;
  private unsubscribe: (() => void) | null = null;
  private minimap: MinimapRenderer | null = null;
  private modalsMod: ModalsModule | null = null;
  private modalsPromise: Promise<ModalsModule | null> | null = null;
  private disposed = false;

  private selectedDifficulty: DifficultyId = 'normal';
  private titleDrawer: TitleDrawer = null;
  private codexTab: CodexTab = 'logs';
  private armoryFilter: ArmoryFilter = 'all';
  private inRunArmoryOpen = false;
  private armoryPreviewActive = false;
  private telemetryOpen = false;
  private cinemaMode = false;
  private hoveredTowerId: TowerId | null = null;
  private lastSnapshot: GameStateSnapshot | null = null;

  // Smart diffing keys to prevent DOM thrashing
  private lastScreen: GameScreen | null = null;
  private lastTitleDrawerKey = '';
  private lastTitleMechBriefId = '';
  private lastTitleBountiesKey = '';
  private lastInRunArmoryKey = '';
  private lastTelemetryKey = '';
  private lastHudMechKey = '';
  private lastSynergyKey = '';
  private lastGearSetKey = '';
  private lastTrialBadgesKey = '';
  private lastDraftKey = '';
  private saveCodeValue = '';
  private saveCodeFeedback: { text: string; tone: 'success' | 'error' } | null = null;
  private lastPauseBuildKey = '';
  private lastPauseSettingsKey = '';
  private lastSummaryKey = '';
  private lastTransmissionId = '';
  private lastLogToastId = '';
  private lastAchievementToastId = '';
  private lastGearDropToastId = '';
  private lastBountyToastKey = '';
  private lastBannerKey = '';
  private lastWaveGradeKey = '';
  private lastInspectorMetaKey = '';
  private lastInspectorSynergyKey = '';
  private lastBuildHintKey = '';
  private lastSpawnDirKey = '';
  private isDraggingSlider = false;
  private touchStickPointerId: number | null = null;
  private guideOpen = false;
  private guidePausedRun = false;
  private lastOnboardingKey = '';
  private copyReportResetTimer: number | null = null;

  // Floating text pool keyed by event id
  private readonly floatingNodes = new Map<number, HTMLDivElement>();
  // Pooled tactical overlay DOM nodes (zero per-frame innerHTML thrashing)
  private readonly laneBadgePool: LaneBadgeRefs[] = [];
  private readonly poiLocatorPool: PoiLocatorRefs[] = [];
  private readonly bphTagSpans: HTMLSpanElement[] = [];

  // Cached DOM references
  private screenTitle!: HTMLElement;
  private titleShellEl!: HTMLElement;
  private titleVignetteEl!: HTMLElement;
  private screenHud!: HTMLElement;
  private titleDrawerBackdrop!: HTMLElement;
  private titleDrawerPanel!: HTMLElement;
  private modalInRunArmory!: HTMLElement;
  private inRunArmoryPanel!: HTMLElement;
  private modalDraft!: HTMLElement;
  private modalPause!: HTMLElement;
  private modalGuide!: HTMLElement;
  private modalSummary!: HTMLElement;
  private summaryPanel!: HTMLElement;

  // Title refs
  private titleChronoVal!: HTMLElement;
  private hangarAffordBadgeEl!: HTMLElement;
  private titleWinStreakEl!: HTMLElement;
  private titleBountiesEl!: HTMLElement;
  private titleBountiesDoneEl!: HTMLElement;
  private titleBountiesGridEl!: HTMLElement;
  private titleArmoryCountVal!: HTMLElement;
  private titleTrialsBtn!: HTMLButtonElement;
  private titleTrialsMultVal!: HTMLElement;
  private titleGuideBadgeEl!: HTMLElement;
  private titleRecordVal!: HTMLElement;
  private titlePreviewCallsignEl!: HTMLElement;
  private titlePreviewNameEl!: HTMLElement;
  private titleMechBriefEl!: HTMLElement;
  private titleMechButtons = new Map<MechId, HTMLButtonElement>();
  private armoryEvoButtons = new Map<0 | 1 | 2 | 3, HTMLButtonElement>();
  private difficultyButtons = new Map<DifficultyId, HTMLButtonElement>();

  // HUD Top-Left refs
  private hudMechIconEl!: HTMLElement;
  private hudMechCallsignEl!: HTMLElement;
  private hudMechNameEl!: HTMLElement;
  private hudEvoBadgeEl!: HTMLElement;
  private playerHpBar!: HTMLElement;
  private playerHpText!: HTMLElement;
  private playerHpRow!: HTMLElement;
  private playerShieldBar!: HTMLElement;
  private playerShieldText!: HTMLElement;
  private playerLevelBadge!: HTMLElement;
  private playerXpBar!: HTMLElement;
  private playerXpText!: HTMLElement;
  private phoenixBadge!: HTMLElement;
  private biomeBadge!: HTMLElement;
  private biomeNameEl!: HTMLElement;
  private biomeGuardiansEl!: HTMLElement;
  private biomeHazardEl!: HTMLElement;
  private hudSynergiesEl!: HTMLElement;
  private hudGearSetsEl!: HTMLElement;
  private hudTrialBadgesEl!: HTMLElement;
  private hudMutatorPillEl!: HTMLElement;
  private hudVaultEventPillEl!: HTMLElement;

  // HUD Top-Center refs
  private waveNumberEl!: HTMLElement;
  private waveTitleEl!: HTMLElement;
  private phaseTagEl!: HTMLElement;
  private waveProgressBar!: HTMLElement;
  private waveStatusText!: HTMLElement;
  private spawnDirEl!: HTMLElement;
  private launchWaveBtn!: HTMLButtonElement;
  private launchWaveBonusEl!: HTMLElement;
  private wavePreviewEl!: HTMLElement;
  private comboBadgeEl!: HTMLElement;
  private comboCountEl!: HTMLElement;
  private comboTierEl!: HTMLElement;
  private comboBarFillEl!: HTMLElement;
  private feverVignetteEl!: HTMLElement;
  private feverPillEl!: HTMLElement;
  private feverTimerEl!: HTMLElement;
  private feverBarFillEl!: HTMLElement;
  private goldenLootPillEl!: HTMLElement;
  private goldenLootMetaEl!: HTMLElement;
  private goldenLootHpBarEl!: HTMLElement;
  private bossBarWrap!: HTMLElement;
  private bossNameEl!: HTMLElement;
  private bossCallsignEl!: HTMLElement;
  private bossSkillEl!: HTMLElement;
  private bossHpBar!: HTMLElement;
  private bossHpText!: HTMLElement;

  // HUD Top-Right refs
  private resScrapEl!: HTMLElement;
  private resCrystalEl!: HTMLElement;
  private resScoreEl!: HTMLElement;
  private fpsBadgeEl!: HTMLElement;
  private beaconCardEl!: HTMLElement;
  private beaconHpBar!: HTMLElement;
  private beaconHpText!: HTMLElement;
  private repairAllBtn!: HTMLButtonElement;
  private repairAllTextEl!: HTMLElement;
  private repairBeaconBtn!: HTMLButtonElement;
  private repairBeaconCostEl!: HTMLElement;
  private telemetryBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private powerStatusEl!: HTMLElement;
  private powerMwEl!: HTMLElement;
  private powerStateEl!: HTMLElement;
  private arkFillEl!: HTMLElement;
  private arkPctEl!: HTMLElement;
  private dronesCountEl!: HTMLElement;

  // HUD Bottom-Center refs
  private relayCaptureBarEl!: HTMLElement;
  private relayCaptureTextEl!: HTMLElement;
  private relayCaptureFillEl!: HTMLElement;
  private modeBannerEl!: HTMLElement;
  private towerTooltipEl!: HTMLElement;
  private weaponButtons = new Map<WeaponModeId, HTMLButtonElement>();
  private skillDashBtn!: HTMLButtonElement;
  private skillDashFill!: HTMLElement;
  private skillDashCd!: HTMLElement;
  private skillOrbitalBtn!: HTMLButtonElement;
  private skillOrbitalNameEl!: HTMLElement;
  private skillOrbitalFill!: HTMLElement;
  private skillOrbitalCd!: HTMLElement;
  private skillOverclockBtn!: HTMLButtonElement;
  private skillOverclockNameEl!: HTMLElement;
  private skillOverclockFill!: HTMLElement;
  private skillOverclockCd!: HTMLElement;
  private skillSuperweaponBtn!: HTMLButtonElement;
  private skillSuperweaponFill!: HTMLElement;
  private skillSuperweaponState!: HTMLElement;
  private skillAutoAimBtn!: HTMLButtonElement;
  private skillAutoAimState!: HTMLElement;
  private towerSlots = new Map<TowerId, TowerSlotRefs>();

  // HUD V7: Live Telemetry Drawer, Cinema Hint & Touch Virtual Controls
  private telemetryDrawerEl!: HTMLElement;
  private telemetryBodyEl!: HTMLElement;
  private cinemaHintEl!: HTMLElement;
  private touchStickZone!: HTMLElement;
  private touchStickKnob!: HTMLElement;
  private touchSuperweaponBtn!: HTMLButtonElement;

  // HUD Bottom-Right refs
  private inspectorEl!: HTMLElement;
  private inspTitleEl!: HTMLElement;
  private inspCallsignEl!: HTMLElement;
  private inspPipsEl!: HTMLElement;
  private inspOverclockBadge!: HTMLElement;
  private inspPowerBadge!: HTMLElement;
  private inspHpBar!: HTMLElement;
  private inspHpText!: HTMLElement;
  private inspKillsEl!: HTMLElement;
  private inspDamageEl!: HTMLElement;
  private inspSynergyRowEl!: HTMLElement;
  private inspSynergyTagsEl!: HTMLElement;
  private inspSynergyTriggersEl!: HTMLElement;
  private inspPriorityWrap!: HTMLElement;
  private priorityButtons = new Map<TowerTargetPriority, HTMLButtonElement>();
  private inspNextNoteEl!: HTMLElement;
  private inspUpgradeBtn!: HTMLButtonElement;
  private inspUpgradeLabelEl!: HTMLElement;
  private inspUpgradeSameBtn!: HTMLButtonElement;
  private inspUpgradeSameLabelEl!: HTMLElement;
  private inspRepairBtn!: HTMLButtonElement;
  private inspRepairLabelEl!: HTMLElement;
  private inspSellLabelEl!: HTMLElement;
  private tutorialCardEl!: HTMLElement;
  private tutorialProgressEl!: HTMLElement;
  private tutorialStepsEl!: HTMLElement;

  // Overlays & Toasts refs
  private commsToastEl!: HTMLElement;
  private commsAvatarEl!: HTMLElement;
  private commsSpeakerEl!: HTMLElement;
  private commsSubEl!: HTMLElement;
  private commsTextEl!: HTMLElement;
  private logToastEl!: HTMLElement;
  private logToastCodeEl!: HTMLElement;
  private logToastTitleEl!: HTMLElement;
  private logToastRewardsEl!: HTMLElement;
  private achToastEl!: HTMLElement;
  private achToastGlyphEl!: HTMLElement;
  private achToastKickerEl!: HTMLElement;
  private achToastTitleEl!: HTMLElement;
  private achToastRewardEl!: HTMLElement;
  private gearDropToastEl!: HTMLElement;
  private gearDropIconEl!: HTMLElement;
  private gearDropKickerEl!: HTMLElement;
  private gearDropRarityEl!: HTMLElement;
  private gearDropNameEl!: HTMLElement;
  private gearDropDescEl!: HTMLElement;
  private bountyToastEl!: HTMLElement;
  private bountyToastTextEl!: HTMLElement;
  private centerBannerEl!: HTMLElement;
  private centerBannerTitleEl!: HTMLElement;
  private centerBannerSubEl!: HTMLElement;
  private waveGradeBannerEl!: HTMLElement;
  private bossIntroOverlayEl!: HTMLElement;
  private bossIntroDirEl!: HTMLElement;
  private bossIntroNameEl!: HTMLElement;
  private bossIntroCallsignEl!: HTMLElement;
  private bossIntroTipEl!: HTMLElement;
  private bossIntroBarEl!: HTMLElement;
  private bossLocatorEl!: HTMLElement;
  private bossLocatorArrowEl!: HTMLElement;
  private bossLocatorTextEl!: HTMLElement;
  private goldenLootLocatorEl!: HTMLElement;
  private goldenLootLocatorArrowEl!: HTMLElement;
  private goldenLootLocatorTextEl!: HTMLElement;
  private waveLaneLayerEl!: HTMLElement;
  private poiLocatorLayerEl!: HTMLElement;
  private buildPreviewHintEl!: HTMLElement;
  private bphPowerEl!: HTMLElement;
  private bphTagsEl!: HTMLElement;
  private hurtArcEl!: HTMLElement;
  private floatingLayerEl!: HTMLElement;

  // Draft refs
  private draftKickerEl!: HTMLElement;
  private draftTitleEl!: HTMLElement;
  private draftSubEl!: HTMLElement;
  private draftJackpotBannerEl!: HTMLElement;
  private draftCardsEl!: HTMLElement;
  private rerollBtn!: HTMLButtonElement;
  private rerollCountEl!: HTMLElement;

  // Pause refs
  private pauseSettingsHost!: HTMLElement;
  private pauseBuildHost!: HTMLElement;

  // Event listeners for clean teardown
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onRootClickBound: (e: MouseEvent) => void;
  private readonly onRootInputBound: (e: Event) => void;
  private readonly onRootPointerDownBound: (e: PointerEvent) => void;
  private readonly onRootPointerUpBound: () => void;

  constructor(root: HTMLElement, controller: IGameController) {
    this.root = root;
    this.controller = controller;

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onRootClickBound = (e) => this.handleRootClick(e);
    this.onRootInputBound = (e) => this.handleRootInput(e);
    this.onRootPointerDownBound = (e) => this.handleRootPointerDown(e);
    this.onRootPointerUpBound = () => {
      this.isDraggingSlider = false;
    };

    this.mount();
    this.bindEvents();

    const initial = this.controller.getSnapshot();
    this.selectedDifficulty = initial.difficulty;
    this.render(initial);

    this.unsubscribe = this.controller.subscribe((snapshot) => {
      this.render(snapshot);
    });

    // Warm-preload modals chunk on idle after Title UI renders so drawers open instantaneously
    window.setTimeout(() => {
      if (!this.disposed) void this.ensureModalsLoaded();
    }, 60);
  }

  private ensureModalsLoaded(): Promise<ModalsModule | null> {
    if (this.disposed) return Promise.resolve(null);
    if (this.modalsMod) return Promise.resolve(this.modalsMod);
    if (!this.modalsPromise) {
      this.modalsPromise = import('./modals')
        .then((mod) => {
          if (this.disposed) return null;
          this.modalsMod = mod;
          this.lastTitleDrawerKey = '';
          this.lastInRunArmoryKey = '';
          this.lastTelemetryKey = '';
          this.lastDraftKey = '';
          this.lastPauseSettingsKey = '';
          this.lastPauseBuildKey = '';
          this.lastSummaryKey = '';
          if (this.lastSnapshot) {
            this.render(this.lastSnapshot);
          }
          return mod;
        })
        .catch(() => null);
    }
    return this.modalsPromise;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.copyReportResetTimer !== null) {
      window.clearTimeout(this.copyReportResetTimer);
      this.copyReportResetTimer = null;
    }
    this.setArmoryPreviewState(false);
    this.resetTouchStick();
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    window.removeEventListener('keydown', this.onKeyDownBound, true);
    window.removeEventListener('pointerup', this.onRootPointerUpBound);
    this.root.removeEventListener('click', this.onRootClickBound);
    this.root.removeEventListener('input', this.onRootInputBound);
    this.root.removeEventListener('pointerdown', this.onRootPointerDownBound);
    this.floatingNodes.clear();
    this.laneBadgePool.length = 0;
    this.poiLocatorPool.length = 0;
    this.bphTagSpans.length = 0;
    this.root.innerHTML = '';
  }

  // --------------------------------------------------------------------------
  // Initial DOM Mount (Created Once, Mutated In-Place)
  // --------------------------------------------------------------------------

  private mount(): void {
    this.root.innerHTML = `
      <!-- 1. LIVE-3D TITLE OVERLAY -->
      <section class="screen-title" id="screen-title" aria-label="主菜单">
        <div class="title-vignette"></div>

        <!-- Floating Live 3D Showcase Control Bar (Visible when Title Armory Side-Panel is open) -->
        <div class="armory-live-stage-badge armory-live-badge interactive" role="region" aria-label="3D 机甲实时预览控制栏">
          <div class="armory-stage-top">
            <div>
              <div class="armory-stage-kicker mono">LIVE 3D SHOWCASE // OUTPOST DAWN</div>
              <div class="armory-stage-name-row">
                <span class="armory-stage-callsign mono" id="title-preview-callsign">ECHO-7</span>
                <span class="armory-stage-name" id="title-preview-name">回声七号 · 工程先锋</span>
              </div>
            </div>
          </div>
          <div class="armory-showcase-controls">
            <div class="armory-evo-switcher" role="group" aria-label="进化形态预览切换">
              <button type="button" class="armory-evo-btn mono active" data-action="armory-evo-tier" data-tier="0" data-testid="armory-evo-0" aria-pressed="true">LV.1</button>
              <button type="button" class="armory-evo-btn mono" data-action="armory-evo-tier" data-tier="1" data-testid="armory-evo-1" aria-pressed="false">EVO I</button>
              <button type="button" class="armory-evo-btn mono" data-action="armory-evo-tier" data-tier="2" data-testid="armory-evo-2" aria-pressed="false">EVO II</button>
              <button type="button" class="armory-evo-btn mono is-apex" data-action="armory-evo-tier" data-tier="3" data-testid="armory-evo-3" aria-pressed="false">APEX</button>
            </div>
            <div class="armory-rotate-group" role="group" aria-label="360度视角旋转">
              <button type="button" class="armory-rotate-btn" data-action="armory-rotate" data-dir="-1" data-testid="armory-rotate-left" title="向左旋转机甲 360°" aria-label="向左旋转">⟲</button>
              <button type="button" class="armory-rotate-btn" data-action="armory-rotate" data-dir="1" data-testid="armory-rotate-right" title="向右旋转机甲 360°" aria-label="向右旋转">⟳</button>
            </div>
          </div>
          <div class="armory-stage-hint mono">拖动3D画面 360° 看机甲 · 点按钮预览进化外观 · 按 [ESC] 返回</div>
        </div>

        <div class="title-shell">
          <header class="title-hero">
            <div class="title-kicker-row">
              <div class="title-kicker mono">
                <span class="title-kicker-dot" aria-hidden="true"></span>
                <span>OUTPOST DAWN // YEAR 2147 // LAST ARK SIGNAL</span>
              </div>
              <span class="title-streak-badge hidden mono" id="title-win-streak" data-testid="title-win-streak"></span>
            </div>
            <h1 class="title-logo">最后信标：地球余烬</h1>
            <div class="title-subtitle mono">LAST BEACON // ASHES OF TERRA</div>
            <p class="title-tagline">白天探索采矿筑防线 · 夜晚迎战怪潮守信标</p>
          </header>

          <div class="title-mech-section" data-testid="title-mech-strip">
            <div class="section-micro-label mono">出战机甲 // MECH UNIT</div>
            <div class="mech-strip-grid" id="title-mech-grid">
              ${MECH_LIST.map((m) => `
                <button
                  type="button"
                  class="mech-card interactive"
                  style="--mech-accent: ${m.accentColor}; --mech-secondary: ${m.secondaryColor}"
                  data-action="select-mech"
                  data-mech-id="${m.id}"
                  data-testid="mech-card-${m.id}"
                  title="${escapeHtml(m.name)} — Q: ${escapeHtml(m.qSkillName)} / E: ${escapeHtml(m.eSkillName)}"
                >
                  <div class="mech-card-head">
                    <span class="mech-card-icon">${MECH_ICONS[m.id]}</span>
                    <div class="mech-card-id">
                      <span class="mech-card-name">${escapeHtml(MECH_SHORT_NAMES[m.id])}</span>
                      <span class="mech-role-tag">${escapeHtml(MECH_ROLE_LABELS[m.id])}</span>
                    </div>
                  </div>
                </button>
              `).join('')}
            </div>
            <div class="title-mech-brief" id="title-mech-brief"></div>
          </div>

          <div class="title-difficulty-section">
            <div class="section-micro-label mono">作战难度 // DIFFICULTY PROTOCOL</div>
            <div class="difficulty-grid" id="difficulty-grid">
              ${DIFFICULTY_LIST.map((d) => {
                const modChips = [
                  `怪血 ${Math.round(d.enemyHpMult * 100)}%`,
                  d.freeStartingDraft ? '开局三选一' : d.prepTimeOffsetSec !== 0 ? `准备 ${d.prepTimeOffsetSec}s` : '标准准备',
                  `碎片 ×${d.chronoShardMult.toFixed(1)}`,
                ]
                  .map((txt) => `<span class="diff-mod mono">${txt}</span>`)
                  .join('');

                return `
                  <button
                    type="button"
                    class="diff-card interactive"
                    style="--diff-accent: ${d.accentColor}"
                    data-action="select-difficulty"
                    data-difficulty="${d.id}"
                    data-testid="difficulty-${d.id}"
                    title="${escapeHtml(d.description)}"
                  >
                    <div class="diff-card-head">
                      <span class="diff-name">${escapeHtml(d.name)}</span>
                      <span class="diff-callsign mono">${escapeHtml(d.callsign)}</span>
                    </div>
                    <p class="diff-desc">${highlightCopyNumbers(PLAIN_DIFFICULTY_DESCRIPTIONS[d.id] ?? d.description)}</p>
                    <div class="diff-mods">${modChips}</div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="title-actions">
            <button type="button" class="btn btn-deploy interactive" data-action="deploy" data-testid="btn-deploy">
              <span class="btn-deploy-sheen" aria-hidden="true"></span>
              <span class="btn-deploy-main">部署至曙光前哨</span>
              <span class="btn-deploy-sub mono">DEPLOY // OUTPOST DAWN</span>
            </button>

            <div class="title-secondary-row title-action-row">
              <button type="button" class="btn btn-panel btn-armory-cta interactive" data-action="open-drawer" data-drawer="armory" data-testid="btn-armory">
                <span class="inline-icon text-cyan">${UI_ICONS.armory}</span>
                <span>机甲装备库</span>
                <span class="btn-badge btn-badge-cyan mono" id="title-armory-count">0/4</span>
              </button>
              <button type="button" class="btn btn-panel btn-trials-cta interactive" id="btn-title-trials" data-action="open-drawer" data-drawer="trials" data-testid="btn-trials">
                <span class="inline-icon text-amber">${UI_ICONS.trials}</span>
                <span>星穹试炼</span>
                <span class="btn-badge btn-badge-trials hidden mono" id="title-trials-mult">×1.00</span>
              </button>
              <button type="button" class="btn btn-panel interactive" data-action="open-drawer" data-drawer="hangar" data-testid="btn-hangar">
                <span class="inline-icon text-amber">${UI_ICONS.wrench}</span>
                <span>时空机库</span>
                <span class="nav-afford-badge hidden mono" id="hangar-afford-badge" data-testid="hangar-afford-badge"></span>
                <span class="btn-badge mono" id="title-chrono-val">0</span>
              </button>
              <button type="button" class="btn btn-panel interactive" data-action="open-drawer" data-drawer="codex" data-testid="btn-codex">
                <span class="inline-icon text-cyan">${UI_ICONS.codex}</span>
                <span>废土档案馆</span>
              </button>
              <button type="button" class="btn btn-panel interactive" data-action="open-drawer" data-drawer="settings" data-testid="btn-settings">
                <span class="inline-icon">${UI_ICONS.settings}</span>
                <span>系统设置</span>
              </button>
              <button type="button" class="btn btn-panel btn-guide-cta interactive" data-action="open-guide" data-testid="btn-title-guide">
                <span class="inline-icon text-cyan">${UI_ICONS.guide}</span>
                <span>玩法指南</span>
                <span class="btn-badge btn-badge-cyan mono" id="title-guide-badge">必看</span>
              </button>
            </div>
          </div>

          <div class="title-bounties-strip hidden" id="title-bounties" data-testid="title-bounties">
            <div class="title-bounties-head">
              <span class="section-micro-label mono">今日悬赏 · 完成立刻发时空碎片</span>
              <span class="title-bounties-done mono" id="title-bounties-done"></span>
            </div>
            <div class="title-bounties-grid" id="title-bounties-grid"></div>
          </div>

          <footer class="title-footer mono">
            <span id="title-record-val">最高纪录：WAVE 0 · 0 胜</span>
            <span class="title-controls-hint">WASD 移动 · 1-8 造塔 · Q/E/R 技能 · I 装备库</span>
          </footer>
        </div>
      </section>

      <!-- 2. IN-GAME TACTICAL HUD -->
      <section class="screen-hud hidden" id="screen-hud" aria-label="战术抬头显示">
        <!-- V12.0 FEVER OVERDRIVE Screen-Edge Vignette (z-index: 8, non-blocking) -->
        <div class="fever-vignette hidden" id="fever-vignette" data-testid="fever-vignette" aria-hidden="true"></div>

        <!-- Floating Damage & Pickup Numbers -->
        <div class="floating-layer" id="floating-layer" aria-hidden="true"></div>

        <!-- Thronefall Wave Lane Threat Badges (Pooled, transform-only) -->
        <div class="wave-lane-intel-layer" id="wave-lane-intel-layer" data-testid="wave-lane-intel-layer" aria-hidden="true"></div>

        <!-- Dome Keeper POI & Return-to-Base Compass Layer (Pooled, transform-only) -->
        <div class="poi-locator-layer" id="poi-locator-layer" data-testid="poi-locator-layer" aria-hidden="true"></div>

        <!-- Single Reusable Build Preview Power & Synergy Chip -->
        <div class="build-preview-hint hidden" id="build-preview-hint" data-testid="build-preview-hint" aria-hidden="true">
          <span class="bph-power mono" id="bph-power"></span>
          <div class="bph-tags" id="bph-tags"></div>
        </div>

        <!-- TOP-LEFT: Survivor Status + Biome + Synergies + Comms Toast -->
        <div class="hud-top-left">
          <div class="tac-panel survivor-panel interactive">
            <div class="survivor-head">
              <div class="survivor-id">
                <span class="survivor-icon" id="hud-mech-icon" aria-hidden="true">${MECH_ICONS.echo7}</span>
                <span class="survivor-callsign mono" id="hud-mech-callsign">ECHO-7</span>
                <span class="survivor-name" id="hud-mech-name">回声七号</span>
              </div>
              <div class="survivor-badges">
                <span class="evo-badge hidden mono" id="hud-evo-badge" data-testid="hud-evo-badge">EVO I</span>
                <span class="phoenix-badge hidden" id="hud-phoenix" title="涅槃协议已就绪：致命伤时满血重生并冰冻周围敌军">
                  ${UI_ICONS.phoenix}
                </span>
                <span class="level-badge mono" id="hud-level">LV.1</span>
              </div>
            </div>

            <div class="bar-group" id="hud-hp-row">
              <div class="bar-label-row">
                <span class="bar-tag">血量 HP</span>
                <span class="bar-num mono" id="hud-hp-text">120 / 120</span>
              </div>
              <div class="bar-track bar-hp-track">
                <div class="bar-fill bar-hp-fill" id="hud-hp-bar"></div>
              </div>
            </div>

            <div class="bar-group">
              <div class="bar-label-row">
                <span class="bar-tag">护盾</span>
                <span class="bar-num mono" id="hud-shield-text">40 / 40</span>
              </div>
              <div class="bar-track bar-shield-track">
                <div class="bar-fill bar-shield-fill" id="hud-shield-bar"></div>
              </div>
            </div>

            <div class="bar-group xp-group">
              <div class="bar-label-row">
                <span class="bar-tag">升级经验 XP</span>
                <span class="bar-num mono" id="hud-xp-text">0 / 100</span>
              </div>
              <div class="bar-track bar-xp-track">
                <div class="bar-fill bar-xp-fill" id="hud-xp-bar"></div>
              </div>
            </div>

            <div class="biome-row" id="hud-biome">
              <span class="biome-dot"></span>
              <span class="biome-name" id="hud-biome-name">灰烬平原</span>
              <span class="biome-guardians hidden mono" id="hud-biome-guardians">废土守卫 0</span>
              <span class="biome-hazard mono" id="hud-biome-hazard">危级 I</span>
            </div>
          </div>

          <div class="hud-synergies" id="hud-synergies"></div>
          <div class="hud-gear-sets hidden" id="hud-gear-sets" data-testid="hud-gear-sets"></div>
          <div class="hud-trial-badges hidden" id="hud-trial-badges">
            <div class="hud-mutator-pill hidden interactive mono" id="hud-mutator-pill" data-testid="hud-mutator-pill"></div>
            <div class="hud-vault-event-pill hidden interactive mono" id="hud-vault-event-pill" data-testid="hud-vault-event-pill"></div>
          </div>

          <!-- A.R.I.A. Comms Toast (Flow-stacked below synergies so it never overlaps) -->
          <aside class="comms-toast hidden interactive" id="comms-toast" data-action="dismiss-transmission" data-testid="btn-dismiss-transmission" aria-live="polite">
            <div class="comms-avatar" id="comms-avatar" aria-hidden="true">${renderCommsPortraitSvg('A.R.I.A.')}</div>
            <div class="comms-body">
              <div class="comms-head">
                <span class="comms-speaker" id="comms-speaker">A.R.I.A.</span>
                <span class="comms-sub" id="comms-sub">曙光前哨战术人工智能</span>
                <span class="comms-dismiss mono">点击关闭</span>
              </div>
              <p class="comms-text" id="comms-text"></p>
            </div>
          </aside>
        </div>

        <!-- TOP-CENTER: Wave / Phase + Boss Health Bar -->
        <div class="hud-top-center">
          <div class="tac-panel wave-panel interactive">
            <div class="wave-top-row">
              <span class="wave-number mono" id="hud-wave-number">WAVE 1 / 10</span>
              <span class="wave-title" id="hud-wave-title">初临焦土</span>
              <span class="phase-pill mono" id="hud-phase-tag">准备阶段</span>
            </div>

            <div class="wave-progress-track">
              <div class="wave-progress-fill" id="hud-wave-bar"></div>
            </div>

            <div class="wave-bottom-row">
              <span class="wave-status mono" id="hud-wave-status">准备倒计时 25.0s</span>
              <span class="spawn-dir mono" id="hud-spawn-dir">来袭：北</span>
              <button
                type="button"
                class="btn-launch-wave"
                id="btn-launch-wave"
                data-action="launch-wave"
                data-testid="btn-launch-wave"
              >
                <span>提前开怪</span>
                <span class="mono" id="hud-launch-bonus">+25</span>
                <kbd>G</kbd>
              </button>
            </div>
            <div class="wave-preview-row mono" id="hud-wave-preview" data-testid="hud-wave-preview">下波预告：小虫群</div>
          </div>

          <!-- Kill-Streak Combo Counter Badge (Flow-stacked cleanly above Boss Bar) -->
          <div class="combo-badge hidden" id="hud-combo-badge" data-testid="hud-combo-badge" aria-live="polite">
            <div class="combo-content">
              <span class="combo-count mono" id="hud-combo-count">3× COMBO</span>
              <span class="combo-tier hidden" id="hud-combo-tier">连杀热潮</span>
            </div>
            <div class="combo-decay-track">
              <div class="combo-decay-fill" id="hud-combo-bar"></div>
            </div>
          </div>

          <!-- V12.0 FEVER OVERDRIVE Energy Pill (Hidden unless Fever is active) -->
          <div class="fever-pill hidden" id="hud-fever-pill" data-testid="hud-fever-pill" aria-live="polite">
            <div class="fever-pill-row">
              <span class="fever-pill-label">🔥 狂热过载 · 暴击+25% 射速+25%</span>
              <span class="fever-pill-timer mono" id="hud-fever-timer">8.0s</span>
            </div>
            <div class="fever-bar-track">
              <div class="fever-bar-fill" id="hud-fever-bar"></div>
            </div>
          </div>

          <!-- V12.1 GOLDEN LOOT SCARAB Tactical Alert Bar -->
          <div class="golden-loot-pill hidden" id="golden-loot-pill" data-testid="golden-loot-pill" aria-live="polite">
            <div class="golden-loot-top">
              <span class="golden-loot-title">💰 黄金宝藏虫出没！</span>
              <span class="golden-loot-meta mono" id="golden-loot-meta">东北 32m · 剩余 18.0s</span>
            </div>
            <div class="golden-loot-bar-track">
              <div class="golden-loot-bar-fill" id="golden-loot-hp-bar"></div>
            </div>
            <div class="golden-loot-reward">击杀必爆：+15碎片 · 欧皇3选2</div>
          </div>

          <div class="tac-panel boss-panel hidden" id="hud-boss-wrap">
            <div class="boss-head">
              <div class="boss-id">
                <span class="boss-tag mono"><span class="boss-skull-icon">${UI_ICONS.skull}</span><span>BOSS THREAT</span></span>
                <span class="boss-name" id="hud-boss-name">裂隙巨兽</span>
                <span class="boss-callsign mono" id="hud-boss-callsign">RIFT BEHEMOTH</span>
              </div>
              <span class="boss-skill hidden" id="hud-boss-skill"></span>
            </div>
            <div class="boss-bar-track">
              <div class="boss-bar-fill" id="hud-boss-bar"></div>
              <span class="boss-hp-text mono" id="hud-boss-hp">0 / 0</span>
            </div>
          </div>
        </div>

        <!-- TOP-RIGHT: Resources + Ark Beacon + Quick Controls -->
        <div class="hud-top-right">
          <div class="tac-panel resource-panel interactive">
            <div class="res-top-row">
              <div class="res-currency-group">
                <div class="res-item res-pill res-pill-scrap" title="废金属：用于建造与维修防御塔">
                  <span class="inline-icon text-amber">${UI_ICONS.scrap}</span>
                  <span class="res-label">废料</span>
                  <span class="res-val mono text-amber" id="hud-scrap" data-testid="hud-scrap">160</span>
                </div>
                <div class="res-item res-pill res-pill-crystal" title="以太晶核：用于建造高阶炮塔与升级">
                  <span class="inline-icon text-cyan">${UI_ICONS.crystal}</span>
                  <span class="res-label">晶核</span>
                  <span class="res-val mono text-cyan" id="hud-crystal" data-testid="hud-crystal">25</span>
                </div>
              </div>
              <div class="quick-actions">
                <button type="button" class="hud-telemetry-btn" id="btn-hud-telemetry" data-action="toggle-telemetry" data-testid="btn-hud-telemetry" title="实时战术战报与 DPS 统计 (T)" aria-label="打开实时战报" aria-pressed="false">
                  <span>战报</span>
                  <kbd>T</kbd>
                </button>
                <button type="button" class="hud-armory-btn" id="btn-hud-armory" data-action="toggle-inrun-armory" data-testid="btn-hud-armory" title="打开机甲装备库 (I)" aria-label="打开机甲装备库">
                  <span class="inline-icon">${UI_ICONS.armory}</span>
                  <span>装备</span>
                  <kbd>I</kbd>
                </button>
                <button type="button" class="hud-icon-btn" id="btn-hud-guide" data-action="open-guide" data-testid="btn-hud-guide" title="新手玩法指南 (?)" aria-label="打开玩法指南">
                  <span class="mono" style="font-weight:800;font-size:13px;">?</span>
                </button>
                <button type="button" class="hud-icon-btn" id="btn-mute" data-action="toggle-mute" data-testid="btn-mute" title="静音切换" aria-label="静音切换">
                  ${UI_ICONS.soundOn}
                </button>
                <button type="button" class="hud-icon-btn" id="btn-pause" data-action="toggle-pause" data-testid="btn-pause" title="暂停 / 设置 (ESC)" aria-label="暂停游戏">
                  ${UI_ICONS.pause}
                </button>
              </div>
            </div>

            <div class="res-meta-strip">
              <div class="res-item score-item" title="本局战绩积分">
                <span class="res-label">积分</span>
                <span class="res-val score-val mono" id="hud-score">0</span>
              </div>
              <span class="fps-badge mono" id="hud-fps">60 FPS</span>
            </div>

            <div class="beacon-row" id="hud-beacon-card">
              <div class="beacon-head">
                <div class="beacon-label">
                  <span class="inline-icon text-cyan">${UI_ICONS.beacon}</span>
                  <span>方舟信标</span>
                  <span class="mono beacon-hp-num" id="hud-beacon-hp">1000 / 1000</span>
                </div>
                <div class="beacon-actions">
                  <button
                    type="button"
                    class="btn-repair-all hidden"
                    id="btn-repair-all"
                    data-action="repair-all-towers"
                    data-testid="btn-repair-all"
                    title="全体维修所有受损防御塔 (F)"
                  >
                    <span class="mono" id="hud-repair-all-text">修塔×0 -0</span>
                    <kbd>F</kbd>
                  </button>
                  <button
                    type="button"
                    class="btn-beacon-repair"
                    id="btn-repair-beacon"
                    data-action="repair-beacon"
                    data-testid="btn-repair-beacon"
                    title="消耗废料立即修复方舟信标耐久"
                  >
                    <span>紧急修复</span>
                    <span class="mono" id="hud-beacon-repair-cost">-20</span>
                  </button>
                </div>
              </div>
              <div class="bar-track bar-beacon-track">
                <div class="bar-fill bar-beacon-fill" id="hud-beacon-bar"></div>
              </div>
            </div>

            <div class="dyson-telemetry">
              <div class="power-telemetry-row" id="hud-power-status" data-testid="hud-power-status" title="戴森电网供电 / 耗电遥测：供电≥120%触发超载加速+15%，不足则降频">
                <span class="power-readout">
                  <span class="inline-icon power-icon">${UI_ICONS.power}</span>
                  <span class="power-label">电力</span>
                  <span class="mono power-mw-val" id="hud-power-mw">45/0 MW</span>
                </span>
                <span class="power-state-pill mono is-normal" id="hud-power-state">正常</span>
              </div>
              <div class="ark-telemetry-row">
                <div class="ark-progress-pill" title="轨道方舟巨构环完工进度">
                  <span class="ark-label">方舟环</span>
                  <span class="ark-mini-track">
                    <span class="ark-mini-fill" id="hud-ark-fill"></span>
                  </span>
                  <span class="mono ark-pct-val" id="hud-ark-pct">0%</span>
                </div>
                <div class="ark-telemetry-right">
                  <div class="drone-count-pill mono" id="hud-drones-count" title="当前巡弋协防的自动化无人机数量">无人机 0</div>
                  <button
                    type="button"
                    class="btn-quick-blueprint"
                    id="btn-quick-blueprint"
                    data-action="deploy-blueprint"
                    data-testid="btn-quick-blueprint"
                    title="一键蓝图快建 (B)：自动围绕信标部署预设防线阵型"
                  >
                    <span>蓝图</span>
                    <kbd>B</kbd>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- V12.1 Live Field Bounty Completion Toast (Flow-stacked below resource panel) -->
          <div class="bounty-toast hidden" id="bounty-toast" data-testid="bounty-toast" aria-live="polite">
            <span class="bounty-toast-text" id="bounty-toast-text">🎯 悬赏完成</span>
          </div>

          <!-- Field Log Discovered Toast (Flow-stacked below resource panel) -->
          <div class="log-toast hidden" id="log-toast" aria-live="polite">
            <span class="log-toast-badge mono" id="log-toast-code">LOG-AF-01</span>
            <div class="log-toast-info">
              <div class="log-toast-title" id="log-toast-title">外勤日志已归档</div>
              <div class="log-toast-rewards mono" id="log-toast-rewards"></div>
            </div>
          </div>

          <!-- Achievement Medal Unlocked Toast (Flow-stacked below Field Log Toast) -->
          <div class="achievement-toast hidden" id="achievement-toast" data-testid="achievement-toast" aria-live="polite">
            <div class="ach-toast-emblem" id="ach-toast-glyph" aria-hidden="true">★</div>
            <div class="ach-toast-body">
              <div class="ach-toast-kicker mono" id="ach-toast-kicker">战地勋章解锁 · FIRST DAWN</div>
              <div class="ach-toast-title" id="ach-toast-title">《初火守望》</div>
              <div class="ach-toast-reward mono" id="ach-toast-reward">奖励 +25 时空碎片</div>
            </div>
          </div>

          <!-- Gear Drop Celebratory Toast (Flow-stacked inside hud-top-right, clickable) -->
          <aside class="gear-drop-toast hidden interactive" id="gear-drop-toast" data-testid="gear-drop-toast" aria-live="polite">
            <div class="gear-toast-icon" id="gear-drop-icon" aria-hidden="true"></div>
            <div class="gear-toast-body">
              <div class="gear-toast-head">
                <span class="gear-toast-kicker mono" id="gear-drop-kicker">空投装备获取 · 主武模块</span>
                <span class="gear-rarity-pill" id="gear-drop-rarity">史诗</span>
              </div>
              <div class="gear-toast-name" id="gear-drop-name">熔核裂变炮管</div>
              <div class="gear-toast-desc" id="gear-drop-desc"></div>
              <div class="gear-toast-actions">
                <button type="button" class="btn btn-sm btn-gear-equip" data-action="equip-toast-gear" data-testid="btn-equip-toast-gear">
                  立即装备
                </button>
              </div>
            </div>
          </aside>
        </div>

        <!-- CENTER CINEMATIC WAVE / ALERT BANNER -->
        <div class="center-banner hidden" id="center-banner" aria-live="assertive">
          <div class="center-banner-line"></div>
          <div class="center-banner-title" id="center-banner-title"></div>
          <div class="center-banner-sub" id="center-banner-sub"></div>
          <div class="center-banner-line"></div>
        </div>

        <!-- V12.0 WAVE CLEAR S/A/B GRADE CELEBRATION CARD (Non-blocking, top-center) -->
        <div class="wave-grade-banner hidden" id="wave-grade-banner" data-testid="wave-grade-banner" aria-live="polite"></div>

        <!-- BOTTOM-LEFT: Live Minimap Radar -->
        <div class="hud-bottom-left">
          <div class="tac-panel minimap-panel interactive">
            <div class="minimap-head">
              <span class="minimap-title">战区雷达</span>
              <span class="minimap-zoom-group">
                <button type="button" class="minimap-zoom-btn" data-action="zoom-in" data-testid="btn-zoom-in" title="拉近视野 (+)" aria-label="拉近视野">+</button>
                <button type="button" class="minimap-zoom-btn" data-action="zoom-out" data-testid="btn-zoom-out" title="拉远视野 (-)" aria-label="拉远视野">-</button>
              </span>
            </div>
            <canvas class="minimap-canvas" id="minimap-canvas" width="156" height="156"></canvas>
            <div class="minimap-legend-bar" aria-label="雷达图例">
              <span class="radar-key"><i class="rk-tri"></i>我方</span>
              <span class="radar-key"><i class="rk-sq"></i>炮塔</span>
              <span class="radar-key"><i class="rk-dot"></i>敌军</span>
              <span class="radar-key"><i class="rk-hex"></i>中继</span>
            </div>
          </div>
        </div>

        <!-- BOTTOM-CENTER: Relay Capture + Mode Hint + Tooltip + Weapon/Skill Bar + 8-Tower Build Hotbar -->
        <div class="hud-bottom-center">
          <div class="relay-capture-bar hidden" id="relay-capture-bar" data-testid="relay-capture-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-live="polite">
            <div class="relay-capture-head">
              <span class="inline-icon relay-capture-icon">${UI_ICONS.power}</span>
              <span class="relay-capture-text" id="relay-capture-text">正在同步能源中继站 — 0%</span>
            </div>
            <div class="relay-capture-track">
              <div class="relay-capture-fill" id="relay-capture-fill"></div>
            </div>
          </div>

          <div class="mode-banner hidden mono" id="hud-mode-banner"></div>
          <div class="tower-tooltip hidden" id="hud-tower-tooltip"></div>

          <div class="bottom-action-row">
            <div class="weapon-bar interactive" id="weapon-bar" data-testid="weapon-bar" role="group" aria-label="武器模式切换">
              ${WEAPON_MODE_LIST.map((w) => `
                <button
                  type="button"
                  class="weapon-chip"
                  style="--weapon-accent: ${w.accentColor}"
                  data-action="set-weapon"
                  data-weapon-id="${w.id}"
                  data-testid="weapon-${w.id}"
                  title="${escapeHtml(w.name)} (${w.hotkey})：${escapeHtml(w.description)}"
                >
                  <span class="weapon-icon">${WEAPON_ICONS[w.id]}</span>
                  <span class="weapon-name">${WEAPON_SHORT_LABELS[w.id]}</span>
                  <kbd>${w.hotkey}</kbd>
                </button>
              `).join('')}
            </div>

            <div class="skill-bar interactive">
              <button type="button" class="skill-chip" id="btn-skill-dash" data-action="skill-dash" data-testid="skill-dash" title="相位冲刺 (Space)：高速位移并获得短暂无敌">
                <div class="skill-cd-fill" id="skill-dash-fill"></div>
                <span class="skill-icon text-cyan">${UI_ICONS.dash}</span>
                <span class="skill-name">冲刺</span>
                <span class="skill-cd mono" id="skill-dash-cd">READY</span>
                <kbd>Space</kbd>
              </button>

              <button type="button" class="skill-chip" id="btn-skill-orbital" data-action="skill-orbital" data-testid="skill-orbital" title="轨道打击 (Q)：点击战场目标召唤高伤轨道轰炸">
                <div class="skill-cd-fill" id="skill-orbital-fill"></div>
                <span class="skill-icon text-amber">${UI_ICONS.orbital}</span>
                <span class="skill-name" id="skill-orbital-name">天基轨道打击</span>
                <span class="skill-cd mono" id="skill-orbital-cd">READY</span>
                <kbd>Q</kbd>
              </button>

              <button type="button" class="skill-chip" id="btn-skill-overclock" data-action="skill-overclock" data-testid="skill-overclock" title="脉冲超频 (E)：修复周边建筑与信标并大幅提升炮塔射速">
                <div class="skill-cd-fill" id="skill-overclock-fill"></div>
                <span class="skill-icon text-emerald">${UI_ICONS.overclock}</span>
                <span class="skill-name" id="skill-overclock-name">脉冲超频</span>
                <span class="skill-cd mono" id="skill-overclock-cd">READY</span>
                <kbd>E</kbd>
              </button>

              <button type="button" class="skill-chip skill-superweapon" id="btn-skill-superweapon" data-action="trigger-superweapon" data-testid="btn-superweapon" title="天基裁决 (R)：蓄能至 100% 后召唤方舟轨道净空光束（单塔维修已迁至 H 键，互不冲突）">
                <div class="superweapon-fill" id="skill-superweapon-fill"></div>
                <span class="skill-icon superweapon-icon">${(UI_ICONS as Record<string, string>).superweapon ?? UI_ICONS.orbital}</span>
                <span class="skill-name">天基裁决</span>
                <span class="skill-cd mono" id="skill-superweapon-state">0%</span>
                <kbd>R</kbd>
              </button>

              <button type="button" class="skill-chip" id="btn-skill-autoaim" data-action="toggle-autoaim" data-testid="skill-autoaim" title="自动索敌开关 (Tab)">
                <span class="skill-icon text-cyan">${UI_ICONS.autoaim}</span>
                <span class="skill-name">自瞄</span>
                <span class="skill-cd mono" id="skill-autoaim-state">关</span>
                <kbd>Tab</kbd>
              </button>
            </div>
          </div>

          <div class="tac-panel build-hotbar interactive" id="build-hotbar">
            ${TOWER_LIST.map((t) => {
              const lv1 = t.levels[0];
              return `
                <button
                  type="button"
                  class="tower-slot"
                  style="--tower-accent: ${t.accentColor}"
                  data-action="select-tower"
                  data-tower-id="${t.id}"
                  data-testid="tower-slot-${t.id}"
                >
                  <span class="slot-hotkey mono">${t.hotkey}</span>
                  <span class="slot-discount hidden mono" data-role="discount"></span>
                  <span class="slot-icon">${TOWER_ICONS[t.id]}</span>
                  <span class="slot-name">${escapeHtml(TOWER_SHORT_NAMES[t.id] ?? t.name)}</span>
                  <span class="slot-costs mono">
                    <span class="cost-scrap" data-role="scrap">${lv1.scrapCost}</span>
                    <span class="cost-crystal ${lv1.crystalCost <= 0 ? 'hidden' : ''}" data-role="crystal-wrap">
                      <span class="cost-sep">·</span><em data-role="crystal">${lv1.crystalCost}</em>
                    </span>
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- BOTTOM-RIGHT: Selected Tower Inspector & Wave-1 Onboarding Card -->
        <div class="hud-bottom-right">
          <div class="tac-panel inspector-panel hidden interactive" id="tower-inspector">
            <div class="insp-head">
              <div>
                <div class="insp-title-row">
                  <span class="insp-title" id="insp-title">脉冲哨戒炮</span>
                  <span class="insp-overclock hidden mono" id="insp-overclock">超频中</span>
                  <span class="insp-power-badge hidden mono" id="insp-power-badge"></span>
                </div>
                <div class="insp-meta-row">
                  <span class="insp-callsign mono" id="insp-callsign">SENTINEL-I</span>
                  <span class="insp-pips" id="insp-pips"></span>
                </div>
              </div>
              <button type="button" class="icon-close-btn sm" data-action="close-inspector" data-testid="btn-close-inspector" aria-label="关闭面板">✕</button>
            </div>

            <div class="insp-hp">
              <div class="bar-label-row">
                <span class="bar-tag">结构耐久</span>
                <span class="bar-num mono" id="insp-hp-text">180 / 180</span>
              </div>
              <div class="bar-track bar-hp-track">
                <div class="bar-fill bar-hp-fill" id="insp-hp-bar"></div>
              </div>
            </div>

            <div class="insp-stats mono">
              <span>击杀 <strong id="insp-kills">0</strong></span>
              <span>总伤 <strong id="insp-damage">0</strong></span>
            </div>

            <div class="insp-synergy-row hidden" id="insp-synergy-row" data-testid="insp-synergy-row">
              <div class="insp-synergy-tags" id="insp-synergy-tags"></div>
              <span class="insp-synergy-triggers hidden mono" id="insp-synergy-triggers"></span>
            </div>

            <div class="insp-priority-row hidden" id="insp-priority-wrap">
              <span class="insp-priority-label">索敌</span>
              <div class="priority-segmented" role="group" aria-label="炮塔索敌优先级">
                ${(['nearest', 'strongest', 'weakest', 'air_first'] as const)
                  .map(
                    (p) => `
                  <button
                    type="button"
                    class="priority-btn"
                    data-action="set-tower-priority"
                    data-priority="${p}"
                    data-testid="priority-${p}"
                  >${TOWER_PRIORITY_LABELS[p]}</button>
                `
                  )
                  .join('')}
              </div>
            </div>

            <div class="insp-next-note" id="insp-next-note"></div>

            <div class="insp-actions">
              <button type="button" class="btn btn-cyan btn-sm insp-action-btn" id="btn-upgrade-tower" data-action="upgrade-tower" data-testid="btn-upgrade-tower">
                <span id="insp-upgrade-label">升级炮塔</span>
                <kbd>U</kbd>
              </button>
              <button type="button" class="btn btn-amber-outline btn-sm insp-action-btn hidden" id="btn-upgrade-same-type" data-action="upgrade-all-same-type" data-testid="btn-upgrade-same-type">
                <span id="insp-upgrade-same-label">同类全升</span>
              </button>
              <button type="button" class="btn btn-emerald-outline btn-sm insp-action-btn" id="btn-repair-tower" data-action="repair-tower" data-testid="btn-repair-tower" title="修复该塔 (H)">
                <span id="insp-repair-label">维修</span>
                <kbd>H</kbd>
              </button>
              <button type="button" class="btn btn-danger-outline btn-sm insp-action-btn" id="btn-sell-tower" data-action="sell-tower" data-testid="btn-sell-tower">
                <span id="insp-sell-label">拆除回收</span>
                <kbd>X</kbd>
              </button>
            </div>
          </div>

          <div class="tac-panel tutorial-card hidden interactive" id="tutorial-card" data-testid="tutorial-card">
            <div class="tutorial-head">
              <div class="tutorial-title-wrap">
                <span class="mono text-cyan">新兵引导</span>
                <span class="tutorial-progress-pill mono" id="tutorial-progress" data-testid="tutorial-progress">0/4 · +50废料</span>
              </div>
              <div class="tutorial-head-actions">
                <button type="button" class="tutorial-guide-btn" data-action="open-guide" data-testid="btn-tutorial-guide" title="查看完整图文玩法说明">玩法</button>
                <button type="button" class="icon-close-btn sm" data-action="dismiss-tutorial" data-testid="btn-dismiss-tutorial" aria-label="跳过引导">✕</button>
              </div>
            </div>
            <ul class="tutorial-list tutorial-steps" id="tutorial-steps" data-testid="tutorial-steps">
              <li data-step="moved"><span class="step-dot">○</span><span><kbd>WASD</kbd> 走位靠近矿堆自动采矿</span></li>
              <li data-step="builtTower"><span class="step-dot">○</span><span>蓝圈内按 <kbd>1-8</kbd> 造塔或 <kbd>B</kbd> 一键布阵</span></li>
              <li data-step="usedSkill"><span class="step-dot">○</span><span>按 <kbd>Space</kbd> 冲刺或 <kbd>Q/E</kbd> 放技能</span></li>
              <li data-step="startedWave"><span class="step-dot">○</span><span>按 <kbd>G</kbd> 提前开怪守住信标（10波通关）</span></li>
            </ul>
          </div>
        </div>

        <!-- V7 LIVE TACTICAL TELEMETRY / DPS ANALYTICS DRAWER (Docked Right, Non-Pausing) -->
        <aside class="tac-panel hud-telemetry-drawer hidden interactive" id="hud-telemetry-drawer" data-testid="hud-telemetry-drawer" aria-label="实时战报">
          <div class="telemetry-head">
            <div class="telemetry-title-group">
              <span class="telemetry-kicker mono">实时战报 · DPS 统计</span>
            </div>
            <button type="button" class="icon-close-btn sm" data-action="close-telemetry" data-testid="btn-close-telemetry" aria-label="关闭实时战报">✕</button>
          </div>
          <div class="telemetry-body" id="hud-telemetry-body"></div>
        </aside>

        <!-- V9.0 BOSS ARRIVAL CINEMATIC CUTSCENE OVERLAY (Camera Pans to Boss) -->
        <div class="boss-intro-overlay hidden" id="boss-intro-overlay" data-testid="boss-intro-overlay" aria-live="assertive">
          <div class="boss-letterbox boss-letterbox-top">
            <span class="boss-letterbox-tag mono">PRIORITY ALERT // OMEGA HOSTILE DETECTED</span>
          </div>
          <div class="boss-intro-card interactive" data-action="skip-boss-intro" data-testid="boss-intro-card" title="点击或按 Space 跳过过场">
            <div class="boss-intro-meta-row">
              <span class="boss-intro-badge mono"><span class="boss-skull-icon">${UI_ICONS.skull}</span><span>领主降临 // BOSS</span></span>
              <span class="boss-intro-dir mono" id="boss-intro-dir">📍 东南方向 · 62m</span>
            </div>
            <div class="boss-intro-title-row">
              <strong class="boss-intro-name" id="boss-intro-name">裂隙巨兽</strong>
              <span class="boss-intro-callsign mono" id="boss-intro-callsign">RIFT BEHEMOTH</span>
            </div>
            <p class="boss-intro-tip" id="boss-intro-tip"></p>
            <div class="boss-intro-foot">
              <div class="boss-intro-progress-track">
                <div class="boss-intro-progress-fill" id="boss-intro-bar"></div>
              </div>
              <span class="boss-intro-skip mono">按 Space / 点击跳过</span>
            </div>
          </div>
          <div class="boss-letterbox boss-letterbox-bottom"></div>
        </div>

        <!-- V9.0 PERSISTENT OFF-SCREEN BOSS DIRECTIONAL LOCATOR -->
        <div class="boss-locator hidden" id="boss-locator" data-testid="boss-locator" aria-live="polite">
          <span class="boss-locator-arrow" id="boss-locator-arrow">➤</span>
          <span class="boss-locator-text mono" id="boss-locator-text">☠ 领主 54m</span>
        </div>

        <!-- V12.1 OFF-SCREEN GOLDEN LOOT SCARAB EDGE LOCATOR -->
        <div class="golden-loot-locator hidden" id="golden-loot-locator" data-testid="golden-loot-locator" aria-live="polite">
          <span class="golden-loot-locator-arrow" id="golden-loot-locator-arrow">➤</span>
          <span class="golden-loot-locator-text mono" id="golden-loot-locator-text">💰 黄金宝藏虫 42m · 15s</span>
        </div>

        <!-- V15.3 DIRECTIONAL CRIMSON HURT ARC (Pure GPU transform/opacity) -->
        <div class="hurt-arc-indicator hidden" id="hurt-arc-indicator" data-testid="hurt-arc-indicator" aria-hidden="true">
          <svg viewBox="0 0 280 280" width="280" height="280" fill="none">
            <path d="M 244 82 A 118 118 0 0 1 244 198" stroke="#ef4444" stroke-width="6" stroke-linecap="round" />
            <path d="M 237 94 A 108 108 0 0 1 237 186" stroke="#fca5a5" stroke-width="2" stroke-linecap="round" opacity="0.72" />
          </svg>
        </div>

        <!-- V7 CINEMA / PHOTO MODE HINT PILL -->
        <button
          type="button"
          class="cinema-hint hidden interactive mono"
          id="cinema-hint"
          data-action="exit-cinema-mode"
          data-testid="cinema-hint"
          title="点击或按 H 恢复战术界面"
        >
          电影模式 · 按 [H] 恢复界面
        </button>

        <!-- V7 RESPONSIVE TOUCH / MOBILE VIRTUAL CONTROLS (Strict display:none on desktop) -->
        <div class="touch-controls" id="touch-controls" data-testid="touch-controls" aria-label="触控操作覆层">
          <div class="touch-stick-zone interactive" id="touch-stick-zone" data-testid="touch-stick" role="application" aria-label="虚拟摇杆移动">
            <div class="touch-stick-ring"></div>
            <div class="touch-stick-knob" id="touch-stick-knob"></div>
          </div>

          <div class="touch-action-pad interactive" aria-label="触控技能按钮">
            <button type="button" class="touch-btn touch-btn-dash" data-action="skill-dash" data-testid="touch-btn-dash" aria-label="相位冲刺">
              <span>冲刺</span>
            </button>
            <button type="button" class="touch-btn touch-btn-q" data-action="skill-orbital" data-testid="touch-btn-q" aria-label="Q 技能">
              <span class="mono">Q</span>
            </button>
            <button type="button" class="touch-btn touch-btn-e" data-action="skill-overclock" data-testid="touch-btn-e" aria-label="E 技能">
              <span class="mono">E</span>
            </button>
            <button type="button" class="touch-btn touch-btn-r" id="touch-btn-superweapon" data-action="trigger-superweapon" data-testid="touch-btn-r" aria-label="R 天基裁决">
              <span class="mono">R</span>
            </button>
          </div>
        </div>
      </section>

      <!-- 3. TITLE DRAWER MODAL (Armory / Hangar / Codex / Settings) -->
      <div class="modal-backdrop hidden interactive" id="modal-title-drawer" role="dialog" aria-modal="true">
        <div class="modal-shell modal-lg" id="title-drawer-panel"></div>
      </div>

      <!-- 3b. IN-RUN ARMORY MODAL (Toggle via KeyI or HUD button) -->
      <div class="modal-backdrop hidden interactive" id="modal-armory-inrun" role="dialog" aria-modal="true" aria-label="机甲装备库">
        <div class="modal-shell modal-armory-inrun" id="armory-inrun-panel"></div>
      </div>

      <!-- 4. ROGUELIKE 3-CARD DRAFT MODAL -->
      <div class="modal-backdrop hidden interactive" id="modal-draft" role="dialog" aria-modal="true" aria-label="升级强化三选一">
        <div class="draft-shell modal-panel">
          <div class="draft-header">
            <div class="draft-kicker mono" id="draft-kicker">升级强化</div>
            <h2 class="draft-title" id="draft-title">升级强化 · 三选一</h2>
            <p class="draft-sub" id="draft-sub">选 1 张卡变强 · 凑齐同色 2 张或 4 张解锁大招特效！</p>
            <div class="draft-jackpot-banner hidden" id="draft-jackpot-banner" data-testid="draft-jackpot-banner"></div>
          </div>
          <div class="draft-cards-grid" id="draft-cards-grid"></div>
          <div class="draft-footer">
            <button type="button" class="btn btn-amber-outline" id="btn-reroll" data-action="reroll-draft" data-testid="btn-reroll">
              <span>换一批卡</span>
              <span class="mono reroll-count" id="draft-reroll-count">(1)</span>
              <kbd>R</kbd>
            </button>
            <span class="draft-key-hint mono">按键盘 [1] [2] [3] 快速选卡</span>
          </div>
        </div>
      </div>

      <!-- 5. PAUSE & SETTINGS MODAL -->
      <div class="modal-backdrop hidden interactive" id="modal-pause" role="dialog" aria-modal="true" aria-label="暂停与设置">
        <div class="modal-shell modal-md">
          <div class="modal-header">
            <div>
              <div class="modal-kicker mono">战术暂停</div>
              <h2 class="modal-title">暂停与设置</h2>
            </div>
            <button type="button" class="icon-close-btn" data-action="resume-game" aria-label="继续游戏">✕</button>
          </div>
          <div class="modal-body pause-body">
            <div id="pause-settings-host"></div>
            <div class="pause-divider"></div>
            <div id="pause-build-host"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-primary" data-action="resume-game" data-testid="btn-resume">继续作战 (ESC)</button>
            <button type="button" class="btn btn-ghost" data-action="restart-run" data-testid="btn-restart-pause">重新开始本局</button>
            <button type="button" class="btn btn-danger-outline" data-action="return-title" data-testid="btn-return-title-pause">返回主菜单</button>
          </div>
        </div>
      </div>

      <!-- 6. VICTORY / DEFEAT RUN SUMMARY MODAL -->
      <div class="modal-backdrop hidden interactive" id="modal-summary" role="dialog" aria-modal="true" aria-label="战役结算">
        <div class="modal-shell modal-lg summary-shell" id="summary-panel"></div>
      </div>

      <!-- 7. V9.1 PLAIN-CHINESE BEGINNER PLAYBOOK MODAL -->
      <div class="modal-backdrop hidden interactive" id="modal-guide" data-testid="modal-guide" role="dialog" aria-modal="true" aria-label="新手玩法指南">
        <div class="modal-shell modal-lg guide-shell">
          <div class="modal-header">
            <div>
              <div class="modal-kicker mono">新手速成手册</div>
              <h2 class="modal-title">30 秒看懂《最后信标：地球余烬》全部玩法</h2>
            </div>
            <button type="button" class="icon-close-btn" data-action="close-guide" data-testid="btn-close-guide-x" aria-label="关闭指南">✕</button>
          </div>
          <div class="modal-body guide-grid">
            <article class="guide-card guide-card-gold" data-testid="guide-card">
              <div class="guide-card-head">
                <span class="guide-step-num mono">01</span>
                <h3>昼夜循环 · 怎么算赢</h3>
              </div>
              <ul class="guide-card-list">
                <li><strong>白天整备</strong>：去地图四角采废料/晶核、占中继塔，回基地造防线；按 <kbd>G</kbd> 可提前开怪多赚废料。</li>
                <li><strong>夜晚守城</strong>：怪物从四面进攻，全力保住中央<strong>方舟信标</strong>！</li>
                <li><strong>领主通关</strong>：第 4 / 7 / 10 波刷出巨型领主 BOSS（出场有镜头定位 + 边缘红箭头追踪），<strong>撑过第 10 波即通关</strong>，可继续无尽模式！</li>
              </ul>
            </article>
            <article class="guide-card guide-card-cyan" data-testid="guide-card">
              <div class="guide-card-head">
                <span class="guide-step-num mono">02</span>
                <h3>机甲战斗 · 自动开火</h3>
              </div>
              <ul class="guide-card-list">
                <li><strong>走位即输出</strong>：<kbd>WASD</kbd> 移动，默认开启<strong>自动瞄准射击</strong>，靠近矿堆也能自动采矿、靠近战利品自动吸附。</li>
                <li><strong>武器切换</strong>：<kbd>Z</kbd> 脉冲步枪（均衡）、<kbd>C</kbd> 霰弹枪（近战击退）、<kbd>V</kbd> 挖矿激光（拆矿/破甲）。</li>
                <li><strong>机甲技能</strong>：<kbd>Space</kbd> 冲刺躲红圈、<kbd>Q</kbd> 进攻大招、<kbd>E</kbd> 护盾/增幅塔、<kbd>R</kbd> 满能释放<strong>天基裂解激光</strong>清屏！</li>
              </ul>
            </article>
            <article class="guide-card guide-card-emerald" data-testid="guide-card">
              <div class="guide-card-head">
                <span class="guide-step-num mono">03</span>
                <h3>造塔布阵 · 电力超载</h3>
              </div>
              <ul class="guide-card-list">
                <li><strong>一键布阵</strong>：在基地蓝圈内按 <kbd>1-8</kbd> 选塔点空地建造，懒人直接按 <kbd>B</kbd> 一键部署标准防线！</li>
                <li><strong>电力超载</strong>：多造<strong>6号太阳能塔</strong>保持电量盈余，全基地炮塔触发 <strong>+15% 超载射速</strong>，还能每波产钱！</li>
                <li><strong>炮塔管理</strong>：点击已造炮塔可升级（<kbd>U</kbd>）、维修、切索敌目标或拆除（<kbd>X</kbd>），按 <kbd>F</kbd> 一键全图修塔。</li>
              </ul>
            </article>
            <article class="guide-card guide-card-purple" data-testid="guide-card">
              <div class="guide-card-head">
                <span class="guide-step-num mono">04</span>
                <h3>探索发育 · 羁绊与装备</h3>
              </div>
              <ul class="guide-card-list">
                <li><strong>三选一与羁绊</strong>：打怪升级挑强化卡，凑齐同系 <strong>2 / 4 件</strong>激活逆天觉醒（如冰冻连环爆、雷霆天罚）。</li>
                <li><strong>野外秘境</strong>：地图四角有发光废料/晶矿、<strong>中继塔/防卫要塞</strong>（站圈占领白嫖电力与炮火）及<strong>秘境宝箱</strong>（清守卫拿高稀有强化）。</li>
                <li><strong>装备与机库</strong>：波次掉装备后按 <kbd>I</kbd> 打开装备库可<strong>一键穿戴最强配装</strong>；战后「时空碎片」可在主界面<strong>时空机库</strong>永久变强！</li>
              </ul>
            </article>
          </div>
          <div class="modal-footer guide-footer">
            <span class="guide-tip-note mono">小贴士：随时点击右上角 [?] 可重新查看本手册</span>
            <button type="button" class="btn btn-primary" data-action="close-guide" data-testid="btn-close-guide">明白了，开始作战！</button>
          </div>
        </div>
      </div>
    `;

    this.cacheRefs();
    const minimapCanvas = this.root.querySelector<HTMLCanvasElement>('#minimap-canvas');
    if (minimapCanvas) {
      this.minimap = new MinimapRenderer(minimapCanvas);
    }
  }

  private cacheRefs(): void {
    const q = <T extends HTMLElement>(sel: string): T => {
      const el = this.root.querySelector<T>(sel);
      if (!el) throw new Error(`UIController: missing required element "${sel}"`);
      return el;
    };

    this.screenTitle = q('#screen-title');
    this.titleShellEl = q('#screen-title .title-shell');
    this.titleVignetteEl = q('#screen-title .title-vignette');
    this.screenHud = q('#screen-hud');
    this.titleDrawerBackdrop = q('#modal-title-drawer');
    this.titleDrawerPanel = q('#title-drawer-panel');
    this.modalInRunArmory = q('#modal-armory-inrun');
    this.inRunArmoryPanel = q('#armory-inrun-panel');
    this.modalDraft = q('#modal-draft');
    this.modalPause = q('#modal-pause');
    this.modalGuide = q('#modal-guide');
    this.modalSummary = q('#modal-summary');
    this.summaryPanel = q('#summary-panel');

    this.titleChronoVal = q('#title-chrono-val');
    this.hangarAffordBadgeEl = q('#hangar-afford-badge');
    this.titleWinStreakEl = q('#title-win-streak');
    this.titleBountiesEl = q('#title-bounties');
    this.titleBountiesDoneEl = q('#title-bounties-done');
    this.titleBountiesGridEl = q('#title-bounties-grid');
    this.titleArmoryCountVal = q('#title-armory-count');
    this.titleTrialsBtn = q('#btn-title-trials');
    this.titleTrialsMultVal = q('#title-trials-mult');
    this.titleGuideBadgeEl = q('#title-guide-badge');
    this.titleRecordVal = q('#title-record-val');
    this.titlePreviewCallsignEl = q('#title-preview-callsign');
    this.titlePreviewNameEl = q('#title-preview-name');
    this.titleMechBriefEl = q('#title-mech-brief');
    for (const m of MECH_LIST) {
      this.titleMechButtons.set(m.id, q(`[data-testid="mech-card-${m.id}"]`));
    }
    for (const tier of [0, 1, 2, 3] as const) {
      this.armoryEvoButtons.set(tier, q(`[data-testid="armory-evo-${tier}"]`));
    }
    for (const d of DIFFICULTY_LIST) {
      this.difficultyButtons.set(d.id, q(`[data-difficulty="${d.id}"]`));
    }

    // Top-Left
    this.hudMechIconEl = q('#hud-mech-icon');
    this.hudMechCallsignEl = q('#hud-mech-callsign');
    this.hudMechNameEl = q('#hud-mech-name');
    this.hudEvoBadgeEl = q('#hud-evo-badge');
    this.playerHpBar = q('#hud-hp-bar');
    this.playerHpText = q('#hud-hp-text');
    this.playerHpRow = q('#hud-hp-row');
    this.playerShieldBar = q('#hud-shield-bar');
    this.playerShieldText = q('#hud-shield-text');
    this.playerLevelBadge = q('#hud-level');
    this.playerXpBar = q('#hud-xp-bar');
    this.playerXpText = q('#hud-xp-text');
    this.phoenixBadge = q('#hud-phoenix');
    this.biomeBadge = q('#hud-biome');
    this.biomeNameEl = q('#hud-biome-name');
    this.biomeGuardiansEl = q('#hud-biome-guardians');
    this.biomeHazardEl = q('#hud-biome-hazard');
    this.hudSynergiesEl = q('#hud-synergies');
    this.hudGearSetsEl = q('#hud-gear-sets');
    this.hudTrialBadgesEl = q('#hud-trial-badges');
    this.hudMutatorPillEl = q('#hud-mutator-pill');
    this.hudVaultEventPillEl = q('#hud-vault-event-pill');

    // Top-Center
    this.waveNumberEl = q('#hud-wave-number');
    this.waveTitleEl = q('#hud-wave-title');
    this.phaseTagEl = q('#hud-phase-tag');
    this.waveProgressBar = q('#hud-wave-bar');
    this.waveStatusText = q('#hud-wave-status');
    this.spawnDirEl = q('#hud-spawn-dir');
    this.launchWaveBtn = q('#btn-launch-wave');
    this.launchWaveBonusEl = q('#hud-launch-bonus');
    this.wavePreviewEl = q('#hud-wave-preview');
    this.comboBadgeEl = q('#hud-combo-badge');
    this.comboCountEl = q('#hud-combo-count');
    this.comboTierEl = q('#hud-combo-tier');
    this.comboBarFillEl = q('#hud-combo-bar');
    this.feverVignetteEl = q('#fever-vignette');
    this.feverPillEl = q('#hud-fever-pill');
    this.feverTimerEl = q('#hud-fever-timer');
    this.feverBarFillEl = q('#hud-fever-bar');
    this.goldenLootPillEl = q('#golden-loot-pill');
    this.goldenLootMetaEl = q('#golden-loot-meta');
    this.goldenLootHpBarEl = q('#golden-loot-hp-bar');
    this.bossBarWrap = q('#hud-boss-wrap');
    this.bossNameEl = q('#hud-boss-name');
    this.bossCallsignEl = q('#hud-boss-callsign');
    this.bossSkillEl = q('#hud-boss-skill');
    this.bossHpBar = q('#hud-boss-bar');
    this.bossHpText = q('#hud-boss-hp');

    // Top-Right
    this.resScrapEl = q('#hud-scrap');
    this.resCrystalEl = q('#hud-crystal');
    this.resScoreEl = q('#hud-score');
    this.fpsBadgeEl = q('#hud-fps');
    this.beaconCardEl = q('#hud-beacon-card');
    this.beaconHpBar = q('#hud-beacon-bar');
    this.beaconHpText = q('#hud-beacon-hp');
    this.repairAllBtn = q('#btn-repair-all');
    this.repairAllTextEl = q('#hud-repair-all-text');
    this.repairBeaconBtn = q('#btn-repair-beacon');
    this.repairBeaconCostEl = q('#hud-beacon-repair-cost');
    this.telemetryBtn = q('#btn-hud-telemetry');
    this.muteBtn = q('#btn-mute');
    this.powerStatusEl = q('#hud-power-status');
    this.powerMwEl = q('#hud-power-mw');
    this.powerStateEl = q('#hud-power-state');
    this.arkFillEl = q('#hud-ark-fill');
    this.arkPctEl = q('#hud-ark-pct');
    this.dronesCountEl = q('#hud-drones-count');

    // Bottom-Center
    this.relayCaptureBarEl = q('#relay-capture-bar');
    this.relayCaptureTextEl = q('#relay-capture-text');
    this.relayCaptureFillEl = q('#relay-capture-fill');
    this.modeBannerEl = q('#hud-mode-banner');
    this.towerTooltipEl = q('#hud-tower-tooltip');
    for (const w of WEAPON_MODE_LIST) {
      this.weaponButtons.set(w.id, q<HTMLButtonElement>(`[data-weapon-id="${w.id}"]`));
    }
    this.skillDashBtn = q('#btn-skill-dash');
    this.skillDashFill = q('#skill-dash-fill');
    this.skillDashCd = q('#skill-dash-cd');
    this.skillOrbitalBtn = q('#btn-skill-orbital');
    this.skillOrbitalNameEl = q('#skill-orbital-name');
    this.skillOrbitalFill = q('#skill-orbital-fill');
    this.skillOrbitalCd = q('#skill-orbital-cd');
    this.skillOverclockBtn = q('#btn-skill-overclock');
    this.skillOverclockNameEl = q('#skill-overclock-name');
    this.skillOverclockFill = q('#skill-overclock-fill');
    this.skillOverclockCd = q('#skill-overclock-cd');
    this.skillSuperweaponBtn = q('#btn-skill-superweapon');
    this.skillSuperweaponFill = q('#skill-superweapon-fill');
    this.skillSuperweaponState = q('#skill-superweapon-state');
    this.skillAutoAimBtn = q('#btn-skill-autoaim');
    this.skillAutoAimState = q('#skill-autoaim-state');

    // V7 Telemetry Drawer, Cinema Hint & Touch Controls
    this.telemetryDrawerEl = q('#hud-telemetry-drawer');
    this.telemetryBodyEl = q('#hud-telemetry-body');
    this.cinemaHintEl = q('#cinema-hint');
    this.touchStickZone = q('#touch-stick-zone');
    this.touchStickKnob = q('#touch-stick-knob');
    this.touchSuperweaponBtn = q('#touch-btn-superweapon');

    for (const t of TOWER_LIST) {
      const btn = q<HTMLButtonElement>(`[data-tower-id="${t.id}"]`);
      this.towerSlots.set(t.id, {
        button: btn,
        scrapVal: btn.querySelector<HTMLElement>('[data-role="scrap"]')!,
        crystalWrap: btn.querySelector<HTMLElement>('[data-role="crystal-wrap"]')!,
        crystalVal: btn.querySelector<HTMLElement>('[data-role="crystal"]')!,
        discountBadge: btn.querySelector<HTMLElement>('[data-role="discount"]')!,
      });
    }

    // Bottom-Right
    this.inspectorEl = q('#tower-inspector');
    this.inspTitleEl = q('#insp-title');
    this.inspCallsignEl = q('#insp-callsign');
    this.inspPipsEl = q('#insp-pips');
    this.inspOverclockBadge = q('#insp-overclock');
    this.inspPowerBadge = q('#insp-power-badge');
    this.inspHpBar = q('#insp-hp-bar');
    this.inspHpText = q('#insp-hp-text');
    this.inspKillsEl = q('#insp-kills');
    this.inspDamageEl = q('#insp-damage');
    this.inspSynergyRowEl = q('#insp-synergy-row');
    this.inspSynergyTagsEl = q('#insp-synergy-tags');
    this.inspSynergyTriggersEl = q('#insp-synergy-triggers');
    this.inspPriorityWrap = q('#insp-priority-wrap');
    for (const p of ['nearest', 'strongest', 'weakest', 'air_first'] as const) {
      this.priorityButtons.set(p, q<HTMLButtonElement>(`[data-priority="${p}"]`));
    }
    this.inspNextNoteEl = q('#insp-next-note');
    this.inspUpgradeBtn = q('#btn-upgrade-tower');
    this.inspUpgradeLabelEl = q('#insp-upgrade-label');
    this.inspUpgradeSameBtn = q('#btn-upgrade-same-type');
    this.inspUpgradeSameLabelEl = q('#insp-upgrade-same-label');
    this.inspRepairBtn = q('#btn-repair-tower');
    this.inspRepairLabelEl = q('#insp-repair-label');
    this.inspSellLabelEl = q('#insp-sell-label');
    this.tutorialCardEl = q('#tutorial-card');
    this.tutorialProgressEl = q('#tutorial-progress');
    this.tutorialStepsEl = q('#tutorial-steps');

    // Toasts & Banners
    this.commsToastEl = q('#comms-toast');
    this.commsAvatarEl = q('#comms-avatar');
    this.commsSpeakerEl = q('#comms-speaker');
    this.commsSubEl = q('#comms-sub');
    this.commsTextEl = q('#comms-text');
    this.logToastEl = q('#log-toast');
    this.logToastCodeEl = q('#log-toast-code');
    this.logToastTitleEl = q('#log-toast-title');
    this.logToastRewardsEl = q('#log-toast-rewards');
    this.achToastEl = q('#achievement-toast');
    this.achToastGlyphEl = q('#ach-toast-glyph');
    this.achToastKickerEl = q('#ach-toast-kicker');
    this.achToastTitleEl = q('#ach-toast-title');
    this.achToastRewardEl = q('#ach-toast-reward');
    this.gearDropToastEl = q('#gear-drop-toast');
    this.gearDropIconEl = q('#gear-drop-icon');
    this.gearDropKickerEl = q('#gear-drop-kicker');
    this.gearDropRarityEl = q('#gear-drop-rarity');
    this.gearDropNameEl = q('#gear-drop-name');
    this.gearDropDescEl = q('#gear-drop-desc');
    this.bountyToastEl = q('#bounty-toast');
    this.bountyToastTextEl = q('#bounty-toast-text');
    this.centerBannerEl = q('#center-banner');
    this.centerBannerTitleEl = q('#center-banner-title');
    this.centerBannerSubEl = q('#center-banner-sub');
    this.waveGradeBannerEl = q('#wave-grade-banner');
    this.bossIntroOverlayEl = q('#boss-intro-overlay');
    this.bossIntroDirEl = q('#boss-intro-dir');
    this.bossIntroNameEl = q('#boss-intro-name');
    this.bossIntroCallsignEl = q('#boss-intro-callsign');
    this.bossIntroTipEl = q('#boss-intro-tip');
    this.bossIntroBarEl = q('#boss-intro-bar');
    this.bossLocatorEl = q('#boss-locator');
    this.bossLocatorArrowEl = q('#boss-locator-arrow');
    this.bossLocatorTextEl = q('#boss-locator-text');
    this.goldenLootLocatorEl = q('#golden-loot-locator');
    this.goldenLootLocatorArrowEl = q('#golden-loot-locator-arrow');
    this.goldenLootLocatorTextEl = q('#golden-loot-locator-text');
    this.waveLaneLayerEl = q('#wave-lane-intel-layer');
    this.poiLocatorLayerEl = q('#poi-locator-layer');
    this.buildPreviewHintEl = q('#build-preview-hint');
    this.bphPowerEl = q('#bph-power');
    this.bphTagsEl = q('#bph-tags');
    this.hurtArcEl = q('#hurt-arc-indicator');
    this.floatingLayerEl = q('#floating-layer');

    // Pre-allocate pooled tactical overlay DOM nodes (zero per-frame allocations)
    for (let i = 0; i < 8; i++) {
      const el = document.createElement('div');
      el.className = 'lane-intel-badge hidden';
      const arrow = document.createElement('span');
      arrow.className = 'lane-intel-arrow';
      arrow.textContent = '➤';
      const dir = document.createElement('span');
      dir.className = 'lane-intel-dir';
      const chipsWrap = document.createElement('span');
      chipsWrap.className = 'lane-intel-chips';
      const chips: HTMLSpanElement[] = [];
      for (let c = 0; c < 4; c++) {
        const chip = document.createElement('span');
        chip.className = 'lane-intel-chip mono hidden';
        chipsWrap.appendChild(chip);
        chips.push(chip);
      }
      el.appendChild(arrow);
      el.appendChild(dir);
      el.appendChild(chipsWrap);
      this.waveLaneLayerEl.appendChild(el);
      this.laneBadgePool.push({ el, arrow, dir, chips, lastKey: '' });
    }

    for (let i = 0; i < 4; i++) {
      const el = document.createElement('div');
      el.className = 'poi-locator-pill hidden';
      const arrow = document.createElement('span');
      arrow.className = 'poi-locator-arrow';
      arrow.textContent = '➤';
      const dot = document.createElement('span');
      dot.className = 'poi-locator-dot';
      const label = document.createElement('span');
      label.className = 'poi-locator-label mono';
      el.appendChild(arrow);
      el.appendChild(dot);
      el.appendChild(label);
      this.poiLocatorLayerEl.appendChild(el);
      this.poiLocatorPool.push({ el, arrow, dot, label, lastKey: '' });
    }

    for (let i = 0; i < 4; i++) {
      const tag = document.createElement('span');
      tag.className = 'bph-tag mono hidden';
      this.bphTagsEl.appendChild(tag);
      this.bphTagSpans.push(tag);
    }

    // Draft
    this.draftKickerEl = q('#draft-kicker');
    this.draftTitleEl = q('#draft-title');
    this.draftSubEl = q('#draft-sub');
    this.draftJackpotBannerEl = q('#draft-jackpot-banner');
    this.draftCardsEl = q('#draft-cards-grid');
    this.rerollBtn = q('#btn-reroll');
    this.rerollCountEl = q('#draft-reroll-count');

    // Pause
    this.pauseSettingsHost = q('#pause-settings-host');
    this.pauseBuildHost = q('#pause-build-host');
  }

  // --------------------------------------------------------------------------
  // Event Binding & Pointer Isolation
  // --------------------------------------------------------------------------

  private bindEvents(): void {
    this.root.addEventListener('click', this.onRootClickBound);
    this.root.addEventListener('input', this.onRootInputBound);
    this.root.addEventListener('pointerdown', this.onRootPointerDownBound);
    window.addEventListener('pointerup', this.onRootPointerUpBound);
    window.addEventListener('keydown', this.onKeyDownBound, true);

    // Prevent mouse wheel on modals from zooming the 3D camera underneath
    this.root.addEventListener(
      'wheel',
      (e) => {
        const target = e.target as HTMLElement | null;
        if (target && target.closest('.interactive, .modal-backdrop')) {
          e.stopPropagation();
        }
      },
      { passive: true }
    );

    // Hover tooltips on the 6 tower hotbar slots
    for (const [towerId, refs] of this.towerSlots.entries()) {
      refs.button.addEventListener('mouseenter', () => {
        this.hoveredTowerId = towerId;
        this.updateTowerTooltip();
      });
      refs.button.addEventListener('mouseleave', () => {
        if (this.hoveredTowerId === towerId) {
          this.hoveredTowerId = null;
          this.updateTowerTooltip();
        }
      });
      refs.button.addEventListener('focus', () => {
        this.hoveredTowerId = towerId;
        this.updateTowerTooltip();
      });
      refs.button.addEventListener('blur', () => {
        if (this.hoveredTowerId === towerId) {
          this.hoveredTowerId = null;
          this.updateTowerTooltip();
        }
      });
    }

    // Hover / focus post-upgrade golden range preview ring
    this.inspUpgradeBtn.addEventListener('mouseenter', () => {
      this.controller.setUpgradeRangePreview(true);
    });
    this.inspUpgradeBtn.addEventListener('mouseleave', () => {
      this.controller.setUpgradeRangePreview(false);
    });
    this.inspUpgradeBtn.addEventListener('focus', () => {
      this.controller.setUpgradeRangePreview(true);
    });
    this.inspUpgradeBtn.addEventListener('blur', () => {
      this.controller.setUpgradeRangePreview(false);
    });
    this.inspUpgradeSameBtn.addEventListener('mouseenter', () => {
      this.controller.setUpgradeRangePreview(true);
    });
    this.inspUpgradeSameBtn.addEventListener('mouseleave', () => {
      this.controller.setUpgradeRangePreview(false);
    });
    this.inspUpgradeSameBtn.addEventListener('focus', () => {
      this.controller.setUpgradeRangePreview(true);
    });
    this.inspUpgradeSameBtn.addEventListener('blur', () => {
      this.controller.setUpgradeRangePreview(false);
    });

    // Virtual Thumbstick Pointer Controls (Touch / Mobile)
    const updateStickFromEvent = (e: PointerEvent): void => {
      const rect = this.touchStickZone.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.38;
      const rawX = e.clientX - cx;
      const rawY = e.clientY - cy;
      const dist = Math.hypot(rawX, rawY);
      const scale = dist > maxR && dist > 0 ? maxR / dist : 1;
      const clampedX = rawX * scale;
      const clampedY = rawY * scale;

      this.touchStickKnob.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;

      const normX = maxR > 0 ? clampedX / maxR : 0;
      const normZ = maxR > 0 ? clampedY / maxR : 0;
      const mag = Math.hypot(normX, normZ);
      if (mag < 0.08) {
        this.controller.setTouchMoveVector(0, 0);
      } else {
        this.controller.setTouchMoveVector(
          Math.max(-1, Math.min(1, normX)),
          Math.max(-1, Math.min(1, normZ))
        );
      }
    };

    this.touchStickZone.addEventListener('pointerdown', (e: PointerEvent) => {
      if (this.touchStickPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this.touchStickPointerId = e.pointerId;
      try {
        this.touchStickZone.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or non-capturable pointer events
      }
      this.touchStickZone.classList.add('is-active');
      updateStickFromEvent(e);
    });

    this.touchStickZone.addEventListener('pointermove', (e: PointerEvent) => {
      if (e.pointerId !== this.touchStickPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      updateStickFromEvent(e);
    });

    const releaseStick = (e: PointerEvent): void => {
      if (e.pointerId !== this.touchStickPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.resetTouchStick();
    };

    this.touchStickZone.addEventListener('pointerup', releaseStick);
    this.touchStickZone.addEventListener('pointercancel', releaseStick);
    this.touchStickZone.addEventListener('lostpointercapture', () => {
      if (this.touchStickPointerId !== null) {
        this.resetTouchStick();
      }
    });
  }

  private resetTouchStick(): void {
    const wasActive = this.touchStickPointerId !== null;
    this.touchStickPointerId = null;
    if (this.touchStickZone) {
      this.touchStickZone.classList.remove('is-active');
    }
    if (this.touchStickKnob) {
      this.touchStickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    }
    if (wasActive) {
      this.controller.setTouchMoveVector(0, 0);
    }
  }

  private handleRootPointerDown(e: PointerEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    if (target.matches('input[type="range"]')) {
      this.isDraggingSlider = true;
    }

    // Never let clicks on interactive HUD panels or modals leak through to the 3D canvas
    if (target.closest('.interactive, .modal-backdrop, button')) {
      e.stopPropagation();
    }
  }

  private handleRootClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // Close title drawer when clicking dimmed backdrop directly (non-armory modal drawers)
    if (target === this.titleDrawerBackdrop && this.titleDrawer !== null && this.titleDrawer !== 'armory') {
      e.stopPropagation();
      this.titleDrawer = null;
      this.saveCodeFeedback = null;
      this.saveCodeValue = '';
      this.syncTitleDrawer();
      return;
    }

    // Close beginner playbook modal when clicking dimmed backdrop directly
    if (target === this.modalGuide && this.guideOpen) {
      e.stopPropagation();
      this.closeGuideModal();
      return;
    }

    // Close in-run armory modal when clicking dimmed backdrop directly
    if (target === this.modalInRunArmory && this.inRunArmoryOpen) {
      e.stopPropagation();
      this.inRunArmoryOpen = false;
      this.syncInRunArmoryModal();
      return;
    }

    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (!actionEl) {
      if (target.closest('.interactive, .modal-backdrop')) {
        e.stopPropagation();
      }
      return;
    }

    e.stopPropagation();
    const action = actionEl.dataset.action;

    switch (action) {
      case 'select-difficulty': {
        const diff = actionEl.dataset.difficulty as DifficultyId | undefined;
        if (diff) {
          this.selectedDifficulty = diff;
          this.syncDifficultySelection();
        }
        break;
      }

      case 'deploy':
        this.titleDrawer = null;
        this.syncTitleDrawer();
        this.controller.startRun(this.selectedDifficulty);
        break;

      case 'open-drawer': {
        const drawer = actionEl.dataset.drawer as TitleDrawer | undefined;
        if (drawer !== this.titleDrawer) {
          this.saveCodeFeedback = null;
          this.saveCodeValue = '';
        }
        this.titleDrawer = drawer ?? null;
        this.syncTitleDrawer();
        break;
      }

      case 'close-title-modal':
        this.titleDrawer = null;
        this.saveCodeFeedback = null;
        this.saveCodeValue = '';
        this.syncTitleDrawer();
        break;

      case 'toggle-mutator': {
        const mutId = actionEl.dataset.mutatorId as MutatorId | undefined;
        if (mutId) {
          this.controller.toggleMutator(mutId);
        }
        break;
      }

      case 'clear-mutators':
        this.controller.clearMutators();
        break;

      case 'skip-boss-intro':
        this.controller.skipBossIntro();
        break;

      case 'start-daily-trial':
        this.titleDrawer = null;
        this.saveCodeFeedback = null;
        this.saveCodeValue = '';
        this.syncTitleDrawer();
        this.controller.startDailyTrial();
        break;

      case 'apply-preset': {
        const slot = Number(actionEl.dataset.slot);
        if (slot === 0 || slot === 1 || slot === 2) {
          this.controller.applyLoadoutPreset(slot);
        }
        break;
      }

      case 'save-preset': {
        const slot = Number(actionEl.dataset.slot);
        if (slot === 0 || slot === 1 || slot === 2) {
          this.controller.saveLoadoutPreset(slot);
        }
        break;
      }

      case 'auto-equip-best':
        this.controller.autoEquipBestGear();
        break;

      case 'export-save': {
        const code = this.controller.exportSaveCode();
        this.saveCodeValue = code;
        this.saveCodeFeedback = { text: '✓ 存档码已生成并准备就绪', tone: 'success' };
        const inputEl = this.root.querySelector<HTMLTextAreaElement>('#input-save-code');
        if (inputEl) {
          inputEl.value = code;
          inputEl.focus();
          inputEl.select();
        }
        const fbEl = this.root.querySelector<HTMLElement>('#save-code-feedback');
        if (fbEl) {
          fbEl.textContent = this.saveCodeFeedback.text;
          fbEl.className = 'save-code-feedback mono is-success';
        }
        try {
          void navigator.clipboard?.writeText(code)?.catch(() => {});
        } catch {
          // Clipboard API unavailable in headless / non-HTTPS context
        }
        break;
      }

      case 'import-save': {
        const inputEl = this.root.querySelector<HTMLTextAreaElement>('#input-save-code');
        const val = (inputEl ? inputEl.value : this.saveCodeValue).trim();
        this.saveCodeValue = val;
        const result = this.controller.importSaveCode(val);
        if (result.ok) {
          this.saveCodeFeedback = { text: '✓ 存档恢复成功！', tone: 'success' };
        } else {
          this.saveCodeFeedback = {
            text: `✕ ${result.reason ?? '存档码无效或已损坏'}`,
            tone: 'error',
          };
        }
        const fbEl = this.root.querySelector<HTMLElement>('#save-code-feedback');
        if (fbEl) {
          fbEl.textContent = this.saveCodeFeedback.text;
          fbEl.className = `save-code-feedback mono ${this.saveCodeFeedback.tone === 'success' ? 'is-success' : 'is-error'}`;
        }
        break;
      }

      case 'deploy-blueprint':
        this.controller.deployQuickBlueprint();
        break;

      case 'select-mech': {
        const mechId = actionEl.dataset.mechId as MechId | undefined;
        if (mechId) {
          this.controller.selectMech(mechId);
        }
        break;
      }

      case 'armory-filter': {
        const filter = actionEl.dataset.filter as ArmoryFilter | undefined;
        if (filter && filter !== this.armoryFilter) {
          this.armoryFilter = filter;
          this.syncTitleDrawer();
          this.syncInRunArmoryModal();
        }
        break;
      }

      case 'equip-gear': {
        const gearId = actionEl.dataset.gearId as GearId | undefined;
        if (gearId) {
          this.controller.equipGear(gearId);
        }
        break;
      }

      case 'unequip-slot': {
        const slot = actionEl.dataset.slot as GearSlot | undefined;
        if (slot) {
          this.controller.unequipGearSlot(slot);
        }
        break;
      }

      case 'forge-gear': {
        const gearId = actionEl.dataset.gearId as GearId | undefined;
        if (gearId) {
          this.controller.upgradeEquipment(gearId);
        }
        break;
      }

      case 'armory-evo-tier': {
        const tier = Number(actionEl.dataset.tier);
        if (tier === 0 || tier === 1 || tier === 2 || tier === 3) {
          this.controller.setArmoryPreviewEvoTier(tier);
        }
        break;
      }

      case 'armory-rotate': {
        const dir = Number(actionEl.dataset.dir);
        if (dir === -1 || dir === 1) {
          this.controller.rotateArmoryPreview(dir * 0.65);
        }
        break;
      }

      case 'toggle-inrun-armory': {
        if (this.lastSnapshot?.screen === 'playing') {
          this.inRunArmoryOpen = !this.inRunArmoryOpen;
          this.syncInRunArmoryModal();
        }
        break;
      }

      case 'close-inrun-armory':
        this.inRunArmoryOpen = false;
        this.syncInRunArmoryModal();
        break;

      case 'equip-toast-gear':
        this.controller.equipToastGear();
        break;

      case 'codex-tab': {
        const tab = actionEl.dataset.tab as CodexTab | undefined;
        if (tab && tab !== this.codexTab) {
          this.codexTab = tab;
          this.syncTitleDrawer();
        }
        break;
      }

      case 'buy-meta': {
        const metaId = actionEl.dataset.metaId as MetaUpgradeId | undefined;
        if (metaId) {
          this.controller.purchaseMetaUpgrade(metaId);
        }
        break;
      }

      case 'refund-meta':
        this.controller.refundAllMetaUpgrades();
        break;

      case 'toggle-mute': {
        const cur = this.lastSnapshot?.profile.audio.muted ?? false;
        this.controller.setAudioSettings({ muted: !cur });
        break;
      }

      case 'set-quality': {
        const q = actionEl.dataset.quality as GraphicsQuality | undefined;
        if (q) {
          this.controller.setGraphicsQuality(q);
        }
        break;
      }

      case 'launch-wave':
        this.controller.launchWaveEarly();
        break;

      case 'toggle-pause':
        this.controller.togglePause();
        break;

      case 'resume-game':
        this.controller.setPaused(false);
        break;

      case 'repair-beacon':
        this.controller.repairBeacon();
        break;

      case 'repair-all-towers':
        this.controller.repairAllTowers();
        break;

      case 'skill-dash':
        this.controller.triggerDashAction();
        break;

      case 'skill-orbital':
        this.controller.triggerOrbitalStrikeMode();
        break;

      case 'skill-overclock':
        this.controller.triggerOverclockPulse();
        break;

      case 'trigger-superweapon':
        this.controller.triggerSuperweapon();
        break;

      case 'toggle-telemetry':
        if (this.lastSnapshot?.screen === 'playing') {
          this.telemetryOpen = !this.telemetryOpen;
          this.syncTelemetryDrawer();
        }
        break;

      case 'close-telemetry':
        this.telemetryOpen = false;
        this.syncTelemetryDrawer();
        break;

      case 'exit-cinema-mode':
        this.cinemaMode = false;
        this.syncCinemaMode();
        break;

      case 'toggle-autoaim':
        this.controller.toggleAutoAim();
        break;

      case 'set-weapon': {
        const mode = actionEl.dataset.weaponId as WeaponModeId | undefined;
        if (mode) {
          this.controller.setWeaponMode(mode);
        }
        break;
      }

      case 'set-tower-priority': {
        const priority = actionEl.dataset.priority as TowerTargetPriority | undefined;
        if (priority) {
          this.controller.setSelectedTowerPriority(priority);
        }
        break;
      }

      case 'zoom-in':
        this.controller.adjustCameraZoom(-2.5);
        break;

      case 'zoom-out':
        this.controller.adjustCameraZoom(2.5);
        break;

      case 'select-tower': {
        const towerId = actionEl.dataset.towerId as TowerId | undefined;
        if (towerId) {
          const isSame = this.lastSnapshot?.buildModeTowerId === towerId;
          this.controller.selectBuildTower(isSame ? null : towerId);
        }
        break;
      }

      case 'upgrade-tower':
        this.controller.upgradeSelectedTower();
        break;

      case 'upgrade-all-same-type':
        this.controller.upgradeAllSameTypeTowers();
        break;

      case 'repair-tower':
        this.controller.repairSelectedTower();
        break;

      case 'sell-tower':
        this.controller.sellSelectedTower();
        break;

      case 'close-inspector':
        this.controller.cancelBuildOrSelection();
        break;

      case 'dismiss-tutorial':
        this.controller.dismissTutorial();
        break;

      case 'open-guide':
        this.openGuideModal();
        break;

      case 'close-guide':
        this.closeGuideModal();
        break;

      case 'dismiss-transmission':
        this.controller.dismissTransmission();
        break;

      case 'pick-draft': {
        const idx = Number(actionEl.dataset.draftIndex);
        if (Number.isInteger(idx) && idx >= 0) {
          this.controller.pickDraftCard(idx);
        }
        break;
      }

      case 'reroll-draft':
        this.controller.rerollDraft();
        break;

      case 'continue-endless':
        this.controller.continueEndless();
        break;

      case 'restart-run':
        this.controller.restartRun();
        break;

      case 'return-title':
        this.titleDrawer = null;
        this.controller.returnToTitle();
        break;

      case 'goto-hangar':
        this.titleDrawer = 'hangar';
        this.controller.returnToTitle();
        this.syncTitleDrawer();
        break;

      case 'copy-run-report': {
        const snap = this.lastSnapshot;
        if (!snap) break;
        const text = this.modalsMod?.formatRunShareReport(snap);
        if (!text) break;
        this.copyTextSilently(text);
        if (this.copyReportResetTimer !== null) {
          window.clearTimeout(this.copyReportResetTimer);
          this.copyReportResetTimer = null;
        }
        actionEl.textContent = '已复制战报 ✓';
        actionEl.classList.add('is-copied');
        this.copyReportResetTimer = window.setTimeout(() => {
          this.copyReportResetTimer = null;
          if (!this.disposed && actionEl.isConnected) {
            actionEl.textContent = '复制战报';
            actionEl.classList.remove('is-copied');
          }
        }, 2800);
        break;
      }
    }
  }

  private copyTextSilently(text: string): void {
    const fallbackCopy = (): void => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // Silent fallback when clipboard API and execCommand are unavailable
      }
    };

    try {
      const clip = navigator.clipboard;
      if (clip && typeof clip.writeText === 'function') {
        void clip.writeText(text).catch(() => {
          fallbackCopy();
        });
        return;
      }
    } catch {
      // Clipboard API unavailable in headless / non-HTTPS context
    }
    fallbackCopy();
  }

  private handleRootInput(e: Event): void {
    const rawTarget = e.target as HTMLElement | null;
    if (!rawTarget) return;
    if (rawTarget instanceof HTMLTextAreaElement && rawTarget.id === 'input-save-code') {
      this.saveCodeValue = rawTarget.value;
      return;
    }
    const target = rawTarget as HTMLInputElement;
    if (target.type !== 'range') return;
    const key = target.dataset.audioSlider as
      | 'masterVolume'
      | 'sfxVolume'
      | 'musicVolume'
      | undefined;
    if (!key) return;

    const pct = Math.max(0, Math.min(100, Number(target.value)));
    const valSpan = target.parentElement?.querySelector<HTMLElement>('.slider-val');
    if (valSpan) {
      valSpan.textContent = `${pct}%`;
    }
    this.controller.setAudioSettings({ [key]: pct / 100 });
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    const snap = this.lastSnapshot;
    if (!snap) return;

    if (this.guideOpen && (e.key === 'Escape' || e.code === 'Escape')) {
      e.preventDefault();
      e.stopPropagation();
      this.closeGuideModal();
      return;
    }

    if (snap.screen === 'title' && this.titleDrawer !== null && (e.key === 'Escape' || e.code === 'Escape')) {
      e.preventDefault();
      e.stopPropagation();
      this.titleDrawer = null;
      this.saveCodeFeedback = null;
      this.saveCodeValue = '';
      this.syncTitleDrawer();
      return;
    }

    if (snap.screen === 'playing') {
      if (e.code === 'KeyI' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        this.inRunArmoryOpen = !this.inRunArmoryOpen;
        this.syncInRunArmoryModal();
        return;
      }

      if (
        e.code === 'KeyT' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !this.inRunArmoryOpen &&
        !this.cinemaMode
      ) {
        e.preventDefault();
        e.stopPropagation();
        this.telemetryOpen = !this.telemetryOpen;
        this.syncTelemetryDrawer();
        return;
      }

      if (
        e.code === 'KeyH' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (this.cinemaMode || (!this.inRunArmoryOpen && !this.telemetryOpen && !snap.selectedTower))
      ) {
        e.preventDefault();
        e.stopPropagation();
        this.cinemaMode = !this.cinemaMode;
        this.syncCinemaMode();
        return;
      }

      if ((e.key === 'Escape' || e.code === 'Escape') && this.inRunArmoryOpen) {
        e.preventDefault();
        e.stopPropagation();
        this.inRunArmoryOpen = false;
        this.syncInRunArmoryModal();
        return;
      }
    }

    if (
      (snap.screen === 'victory' || snap.screen === 'defeat') &&
      e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.repeat &&
      (e.code === 'KeyR' || e.key === 'R' || e.key === 'r')
    ) {
      e.preventDefault();
      e.stopPropagation();
      this.controller.restartRun();
      return;
    }

    if (snap.screen === 'draft' && snap.draft) {
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        const alreadyPicked = Boolean(snap.draft.pickedIndices?.includes(idx));
        if (idx < snap.draft.choices.length && !alreadyPicked) {
          e.preventDefault();
          this.controller.pickDraftCard(idx);
        }
      } else if (
        (e.key === 'r' || e.key === 'R') &&
        snap.draft.rerollsRemaining > 0 &&
        (snap.draft.pickedIndices?.length ?? 0) === 0
      ) {
        e.preventDefault();
        this.controller.rerollDraft();
      }
    }
  }

  // --------------------------------------------------------------------------
  // Core Render Dispatcher (Targeted In-Place Updates)
  // --------------------------------------------------------------------------

  private render(snapshot: GameStateSnapshot): void {
    this.lastSnapshot = snapshot;

    // 1. Toggle top-level screen shells only on screen change
    if (snapshot.screen !== this.lastScreen) {
      const isTitle = snapshot.screen === 'title';
      const isDraft = snapshot.screen === 'draft';
      const isPaused = snapshot.screen === 'paused';
      const isEnd = snapshot.screen === 'victory' || snapshot.screen === 'defeat';

      this.screenTitle.classList.toggle('hidden', !isTitle);
      this.screenHud.classList.toggle('hidden', isTitle);
      this.modalDraft.classList.toggle('hidden', !isDraft);
      this.modalPause.classList.toggle('hidden', !isPaused || this.guideOpen);
      this.modalSummary.classList.toggle('hidden', !isEnd);

      if (!isTitle && this.titleDrawer !== null) {
        this.titleDrawer = null;
        this.syncTitleDrawer();
      } else if (!isTitle) {
        this.setArmoryPreviewState(false);
        this.applyTitleArmoryVisibility(false);
      }
      if (snapshot.screen !== 'playing' && this.inRunArmoryOpen) {
        this.inRunArmoryOpen = false;
        this.syncInRunArmoryModal();
      }
      if (snapshot.screen !== 'playing') {
        if (this.cinemaMode) {
          this.cinemaMode = false;
          this.syncCinemaMode();
        }
        this.resetTouchStick();
      }
      if (isTitle && this.telemetryOpen) {
        this.telemetryOpen = false;
        this.syncTelemetryDrawer();
      }
      if (!isDraft && this.lastDraftKey !== '') {
        this.lastDraftKey = '';
        this.draftCardsEl.innerHTML = '';
        this.modalDraft.classList.remove('is-jackpot');
        this.draftJackpotBannerEl.classList.add('hidden');
      }
      if (!isEnd && this.lastSummaryKey !== '') {
        this.lastSummaryKey = '';
        this.summaryPanel.innerHTML = '';
      }
      if (isTitle) {
        this.clearFloatingNodes();
        this.hideTacticalOverlays();
        this.lastWaveGradeKey = '';
        this.lastBountyToastKey = '';
        this.waveGradeBannerEl.classList.add('hidden');
        this.feverVignetteEl.classList.add('hidden');
        this.feverPillEl.classList.add('hidden');
        this.goldenLootPillEl.classList.add('hidden');
        this.goldenLootLocatorEl.classList.add('hidden');
        this.bountyToastEl.classList.add('hidden');
        this.comboBadgeEl.classList.remove('is-fever');
      }

      this.lastScreen = snapshot.screen;
    }

    // 2. Render active screen(s)
    if (snapshot.screen === 'title') {
      this.renderTitle(snapshot);
      this.syncTitleDrawer();
      return;
    }

    this.renderHud(snapshot);
    this.syncInRunArmoryModal();

    if (snapshot.screen === 'draft') {
      this.renderDraftModal(snapshot);
    } else if (snapshot.screen === 'paused') {
      this.renderPauseModal(snapshot);
    } else if (snapshot.screen === 'victory' || snapshot.screen === 'defeat') {
      this.renderSummaryModal(snapshot);
    }
  }

  // --------------------------------------------------------------------------
  // Title Screen & Title Drawers
  // --------------------------------------------------------------------------

  private renderTitle(snapshot: GameStateSnapshot): void {
    const p = snapshot.profile;
    const medalCount = p.unlockedAchievementIds?.length ?? 0;
    const equippedCount = countEquippedGear(p);
    const activeMechId: MechId = p.selectedMechId in MECHS ? p.selectedMechId : 'echo7';
    const activeMech = MECHS[activeMechId];

    this.titleChronoVal.textContent = formatNum(p.chronoShards);
    this.titleArmoryCountVal.textContent = `${equippedCount}/4`;

    // V12.1 Hangar affordability badge
    let affordableMetaCount = 0;
    for (const cfg of META_UPGRADE_LIST) {
      const lv = p.metaLevels?.[cfg.id] ?? 0;
      if (lv < cfg.maxLevel && p.chronoShards >= (cfg.costs[lv] ?? Infinity)) {
        affordableMetaCount++;
      }
    }
    this.hangarAffordBadgeEl.classList.toggle('hidden', affordableMetaCount <= 0);
    if (affordableMetaCount > 0) {
      this.hangarAffordBadgeEl.textContent = `可升×${affordableMetaCount}`;
    }

    // V12.1 Win streak badge
    const winStreak = p.winStreak ?? 0;
    const bestWinStreak = p.bestWinStreak ?? 0;
    this.titleWinStreakEl.classList.toggle('hidden', winStreak < 1);
    if (winStreak >= 1) {
      this.titleWinStreakEl.textContent = `🔥 ${winStreak} 连胜`;
      this.titleWinStreakEl.title =
        bestWinStreak > winStreak ? `历史最高 ${bestWinStreak} 连胜` : `当前连胜 ${winStreak} 场`;
    }

    // V12.1 Compact 3-Slot Field Bounties strip (diffed)
    const bounties = (p.activeBounties ?? []).slice(0, 3);
    const bountiesCompleted = p.bountiesCompleted ?? 0;
    const bountiesKey = `${bountiesCompleted}|${bounties.map((b) => `${b.id}:${b.progress}/${b.target}:${b.rewardChrono}`).join(',')}`;
    if (bountiesKey !== this.lastTitleBountiesKey) {
      this.lastTitleBountiesKey = bountiesKey;
      this.titleBountiesEl.classList.toggle('hidden', bounties.length === 0);
      this.titleBountiesDoneEl.textContent =
        bountiesCompleted > 0 ? `累计已完成 ${bountiesCompleted}` : '';
      if (bounties.length > 0) {
        this.titleBountiesGridEl.innerHTML = bounties
          .map((b) => {
            const cur = Math.min(b.target, Math.max(0, Math.floor(b.progress)));
            const pct = b.target > 0 ? Math.max(0, Math.min(100, Math.round((cur / b.target) * 100))) : 0;
            const isDone = cur >= b.target;
            return `
              <div class="bounty-chip ${isDone ? 'is-complete' : ''}" data-testid="bounty-chip-${escapeHtml(b.kind)}" title="${escapeHtml(b.title)}（进度 ${cur}/${b.target}，奖励 +${b.rewardChrono} 时空碎片）">
                <div class="bounty-chip-top">
                  <span class="bounty-chip-title">${escapeHtml(b.title)}</span>
                  <span class="bounty-chip-reward mono">+${b.rewardChrono} 碎片</span>
                </div>
                <div class="bounty-chip-prog-row">
                  <div class="bounty-chip-track">
                    <div class="bounty-chip-fill" style="width: ${pct}%"></div>
                  </div>
                  <span class="bounty-chip-num mono">${cur}/${b.target}</span>
                </div>
              </div>
            `;
          })
          .join('');
      } else {
        this.titleBountiesGridEl.innerHTML = '';
      }
    }

    const selectedMutators = p.selectedMutators ?? [];
    const hasMutators = selectedMutators.length > 0;
    this.titleTrialsBtn.classList.toggle('has-mutators', hasMutators);
    this.titleGuideBadgeEl.classList.toggle('hidden', p.tutorialDismissed || p.runsPlayed > 0);
    this.titleTrialsMultVal.classList.toggle('hidden', !hasMutators);
    if (hasMutators) {
      const mult = computeMutatorChronoMult(selectedMutators);
      this.titleTrialsMultVal.textContent = `×${mult.toFixed(2)}`;
    }

    this.titleRecordVal.textContent = `最高纪录：WAVE ${p.bestWave} · 胜场 ${p.victories}/${p.runsPlayed} · 档案 ${p.unlockedLogIds.length}/${FIELD_LOGS.length} · 勋章 ${medalCount}/${ACHIEVEMENT_LIST.length}`;

    this.titlePreviewCallsignEl.textContent = activeMech.callsign;
    this.titlePreviewCallsignEl.style.color = activeMech.accentColor;
    this.titlePreviewNameEl.textContent = activeMech.name;

    if (this.lastTitleMechBriefId !== activeMechId) {
      this.lastTitleMechBriefId = activeMechId;
      this.titleMechBriefEl.style.setProperty('--mech-accent', activeMech.accentColor);
      this.titleMechBriefEl.innerHTML = `
        <span class="mech-brief-id mono">${escapeHtml(activeMech.callsign)}</span>
        <span class="mech-brief-skill"><kbd>Q</kbd><span>${escapeHtml(activeMech.qSkillName)}</span></span>
        <span class="mech-brief-skill"><kbd>E</kbd><span>${escapeHtml(activeMech.eSkillName)}</span></span>
        <span class="mech-brief-passive">${escapeHtml(activeMech.passiveName)}</span>
      `;
    }

    for (const [id, btn] of this.titleMechButtons.entries()) {
      const active = id === activeMechId;
      btn.classList.toggle('selected', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    for (const [tier, btn] of this.armoryEvoButtons.entries()) {
      const active = tier === snapshot.armoryPreviewEvoTier;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    this.syncDifficultySelection();
  }

  private syncDifficultySelection(): void {
    for (const [id, btn] of this.difficultyButtons.entries()) {
      const active = id === this.selectedDifficulty;
      btn.classList.toggle('selected', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  private setArmoryPreviewState(active: boolean): void {
    if (this.armoryPreviewActive === active) return;
    this.armoryPreviewActive = active;
    this.controller.setArmoryPreview(active);
  }

  private applyTitleArmoryVisibility(active: boolean): void {
    this.screenTitle.classList.toggle('armory-preview-active', active);
    if (active) {
      // Instant frame-0 hide so the left Title Command Column never ghosts behind the 3D Armory showcase
      this.titleShellEl.style.transition = 'none';
      this.titleShellEl.style.opacity = '0';
      this.titleShellEl.style.visibility = 'hidden';
      this.titleShellEl.style.pointerEvents = 'none';
      this.titleShellEl.setAttribute('aria-hidden', 'true');
      this.titleVignetteEl.style.transition = 'none';
      this.titleVignetteEl.style.opacity = '0.08';
    } else {
      this.titleShellEl.style.transition = '';
      this.titleShellEl.style.opacity = '';
      this.titleShellEl.style.visibility = '';
      this.titleShellEl.style.pointerEvents = '';
      this.titleShellEl.setAttribute('aria-hidden', 'false');
      this.titleVignetteEl.style.transition = '';
      this.titleVignetteEl.style.opacity = '';
    }
  }

  private syncTitleDrawer(): void {
    const snap = this.lastSnapshot;
    const isVisible = snap?.screen === 'title' && this.titleDrawer !== null;
    const isTitleArmory = isVisible && this.titleDrawer === 'armory';

    this.applyTitleArmoryVisibility(isTitleArmory);
    this.setArmoryPreviewState(isTitleArmory);
    this.titleDrawerBackdrop.classList.toggle('hidden', !isVisible);
    this.titleDrawerBackdrop.classList.toggle('armory-side-mode', isTitleArmory);
    this.titleDrawerPanel.classList.toggle('armory-side-shell', isTitleArmory);
    this.titleDrawerPanel.classList.toggle('modal-lg', !isTitleArmory);

    if (!isVisible || !snap) {
      if (this.lastTitleDrawerKey !== '') {
        this.lastTitleDrawerKey = '';
        this.titleDrawerPanel.innerHTML = '';
      }
      return;
    }

    const p = snap.profile;
    const key =
      this.titleDrawer === 'armory'
        ? `armory|${p.selectedMechId}|${p.chronoShards}|${snap.armoryPreviewEvoTier}|${this.armoryFilter}|${(p.ownedEquipmentIds ?? []).join(',')}|${JSON.stringify(p.equippedGear ?? {})}|${JSON.stringify(p.equipmentRanks ?? {})}|${JSON.stringify(p.loadoutPresets ?? [])}`
        : this.titleDrawer === 'trials'
          ? `trials|${(p.selectedMutators ?? []).join(',')}|${(p.completedDailyDates ?? []).join(',')}|${p.chronoShards}`
          : this.titleDrawer === 'hangar'
            ? `hangar|${p.chronoShards}|${JSON.stringify(p.metaLevels)}`
            : this.titleDrawer === 'codex'
              ? `codex|${this.codexTab}|${p.unlockedLogIds.join(',')}|${(p.unlockedAchievementIds ?? []).join(',')}|${p.highScores.length}|${p.runsPlayed}`
              : `settings|${p.graphicsQuality}|${p.audio.muted}|${Math.round(p.audio.masterVolume * 100)}|${Math.round(p.audio.sfxVolume * 100)}|${Math.round(p.audio.musicVolume * 100)}`;

    if (key === this.lastTitleDrawerKey) return;
    // Don't rebuild settings DOM while the user is actively dragging a range slider
    if (this.titleDrawer === 'settings' && this.isDraggingSlider && this.lastTitleDrawerKey.startsWith('settings|')) {
      return;
    }

    const sameDrawerType = this.lastTitleDrawerKey.startsWith(`${this.titleDrawer}|`);
    const prevScrollTop = sameDrawerType
      ? (this.titleDrawerPanel.querySelector<HTMLElement>('.modal-body')?.scrollTop ?? 0)
      : 0;

    const modals = this.modalsMod;
    if (!modals) {
      this.titleDrawerPanel.innerHTML =
        '<div class="modal-body" style="padding:36px;text-align:center;color:#94a3b8;">正在展开面板...</div>';
      void this.ensureModalsLoaded();
      return;
    }

    this.lastTitleDrawerKey = key;

    if (this.titleDrawer === 'armory') {
      this.titleDrawerPanel.innerHTML = modals.renderArmoryModalContent(p, {
        mode: 'title',
        activeFilter: this.armoryFilter,
        previewEvolutionTier: snap.armoryPreviewEvoTier,
        activeGearSets: snap.activeGearSets,
      });
    } else if (this.titleDrawer === 'trials') {
      this.titleDrawerPanel.innerHTML = modals.renderTrialsModal(snap);
    } else if (this.titleDrawer === 'hangar') {
      this.titleDrawerPanel.innerHTML = modals.renderHangarModalContent(p);
    } else if (this.titleDrawer === 'codex') {
      this.titleDrawerPanel.innerHTML = modals.renderCodexModalContent(p, this.codexTab);
    } else if (this.titleDrawer === 'settings') {
      this.titleDrawerPanel.innerHTML = modals.renderTitleSettingsModalContent(p, {
        value: this.saveCodeValue,
        feedback: this.saveCodeFeedback,
      });
    }

    if (sameDrawerType && prevScrollTop > 0) {
      const body = this.titleDrawerPanel.querySelector<HTMLElement>('.modal-body');
      if (body) body.scrollTop = prevScrollTop;
    }
  }

  private syncInRunArmoryModal(): void {
    const snap = this.lastSnapshot;
    const isVisible = snap?.screen === 'playing' && this.inRunArmoryOpen;
    this.modalInRunArmory.classList.toggle('hidden', !isVisible);

    if (!isVisible || !snap) {
      if (this.lastInRunArmoryKey !== '') {
        this.lastInRunArmoryKey = '';
        this.inRunArmoryPanel.innerHTML = '';
      }
      return;
    }

    const p = snap.profile;
    const key = `inrun|${p.selectedMechId}|${p.chronoShards}|${snap.evolutionTier}|${snap.level}|${this.armoryFilter}|${(p.ownedEquipmentIds ?? []).join(',')}|${JSON.stringify(p.equippedGear ?? {})}|${JSON.stringify(p.equipmentRanks ?? {})}|${JSON.stringify(p.loadoutPresets ?? [])}`;
    if (key === this.lastInRunArmoryKey) return;

    const prevScrollTop =
      this.lastInRunArmoryKey !== ''
        ? (this.inRunArmoryPanel.querySelector<HTMLElement>('.modal-body')?.scrollTop ?? 0)
        : 0;

    const modals = this.modalsMod;
    if (!modals) {
      this.inRunArmoryPanel.innerHTML =
        '<div class="modal-body" style="padding:36px;text-align:center;color:#94a3b8;">正在展开装备库...</div>';
      void this.ensureModalsLoaded();
      return;
    }

    this.lastInRunArmoryKey = key;
    this.inRunArmoryPanel.innerHTML = modals.renderArmoryModalContent(p, {
      mode: 'inrun',
      activeFilter: this.armoryFilter,
      currentEvolutionTier: snap.evolutionTier,
      currentLevel: snap.level,
      activeGearSets: snap.activeGearSets,
    });

    if (prevScrollTop > 0) {
      const body = this.inRunArmoryPanel.querySelector<HTMLElement>('.modal-body');
      if (body) body.scrollTop = prevScrollTop;
    }
  }

  // --------------------------------------------------------------------------
  // In-Game Tactical HUD
  // --------------------------------------------------------------------------

  private computeTowerDiscount(snapshot: GameStateSnapshot): number {
    let discount = 0;
    for (const owned of snapshot.ownedUpgrades) {
      const cfg = UPGRADES[owned.id];
      if (!cfg) continue;
      for (const eff of cfg.effects) {
        if (eff.stat === 'tower_cost_discount') {
          discount += eff.value * owned.stacks;
        }
      }
    }
    return Math.max(0, Math.min(0.45, discount));
  }

  private getDiscountedCost(baseScrap: number, baseCrystal: number, discount: number): { scrap: number; crystal: number } {
    const factor = 1 - discount;
    return {
      scrap: baseScrap > 0 ? Math.max(1, Math.round(baseScrap * factor)) : 0,
      crystal: baseCrystal > 0 ? Math.max(1, Math.round(baseCrystal * factor)) : 0,
    };
  }

  private renderHud(snapshot: GameStateSnapshot): void {
    // 1. Top-Left: Survivor Status (Dynamic Active Mech + Evolution Tier Badge)
    const activeMechId: MechId = snapshot.selectedMechId in MECHS ? snapshot.selectedMechId : 'echo7';
    const activeMech = MECHS[activeMechId];
    const hudMechKey = `${activeMechId}|${snapshot.evolutionTier}`;
    if (hudMechKey !== this.lastHudMechKey) {
      this.lastHudMechKey = hudMechKey;
      this.hudMechIconEl.innerHTML = MECH_ICONS[activeMechId];
      this.hudMechIconEl.style.color = activeMech.accentColor;
      this.hudMechCallsignEl.textContent = activeMech.callsign;
      this.hudMechCallsignEl.className = `survivor-callsign mono mech-${activeMechId}`;
      this.hudMechCallsignEl.style.color = activeMech.accentColor;
      this.hudMechNameEl.textContent = MECH_SHORT_NAMES[activeMechId];

      const evoTier = snapshot.evolutionTier;
      const showEvo = evoTier >= 1;
      this.hudEvoBadgeEl.classList.toggle('hidden', !showEvo);
      this.hudEvoBadgeEl.classList.remove('tier-1', 'tier-2', 'tier-3');
      if (showEvo) {
        this.hudEvoBadgeEl.classList.add(`tier-${evoTier}`);
        this.hudEvoBadgeEl.textContent = EVOLUTION_TIER_BADGES[evoTier];
        const stage = activeMech.evolutions[evoTier];
        this.hudEvoBadgeEl.title = `${stage.title}：${stage.skillEvolutionNote}`;
      }

      // Sync concise 3-4 char Q / E skill labels & full descriptions in tooltips
      const shortSkillLabel: Record<string, string> = {
        天降轰炸: '天降轰炸',
        全塔超频维修: '全塔超频',
        震地大锤: '震地大锤',
        护盾大罩子: '护盾罩',
        追踪飞刀雨: '飞刀雨',
        极速狂飙: '极速狂飙',
        穿透大激光: '穿甲激光',
        金色增幅塔: '增幅塔',
        天基轨道打击: '轨道打击',
        脉冲超频: '脉冲超频',
        震地磁暴重锤: '震地重锤',
        铁壁能量穹顶: '铁壁穹顶',
        光子刃风暴: '光子风暴',
        量子超频幻影: '量子幻影',
        星穹轨道光矛: '恒星光矛',
        戴森聚变矩阵: '戴森矩阵',
      };
      this.skillOrbitalNameEl.textContent = shortSkillLabel[activeMech.qSkillName] ?? activeMech.qSkillName;
      this.skillOrbitalBtn.title = `${activeMech.qSkillName} (Q)：${activeMech.qSkillDesc}`;
      this.skillOverclockNameEl.textContent = shortSkillLabel[activeMech.eSkillName] ?? activeMech.eSkillName;
      this.skillOverclockBtn.title = `${activeMech.eSkillName} (E)：${activeMech.eSkillDesc}`;
    }

    const hpPct = snapshot.playerMaxHp > 0 ? Math.max(0, Math.min(100, (snapshot.playerHp / snapshot.playerMaxHp) * 100)) : 0;
    this.playerHpBar.style.width = `${hpPct.toFixed(1)}%`;
    this.playerHpText.textContent = `${Math.ceil(snapshot.playerHp)} / ${Math.round(snapshot.playerMaxHp)}`;
    this.playerHpRow.classList.toggle('is-danger', hpPct > 0 && hpPct < 32);

    const shdPct = snapshot.playerMaxShield > 0 ? Math.max(0, Math.min(100, (snapshot.playerShield / snapshot.playerMaxShield) * 100)) : 0;
    this.playerShieldBar.style.width = `${shdPct.toFixed(1)}%`;
    this.playerShieldText.textContent = `${Math.ceil(snapshot.playerShield)} / ${Math.round(snapshot.playerMaxShield)}`;

    const xpPct = snapshot.xpToNext > 0 ? Math.max(0, Math.min(100, (snapshot.xp / snapshot.xpToNext) * 100)) : 0;
    this.playerLevelBadge.textContent = `LV.${snapshot.level}`;
    this.playerXpBar.style.width = `${xpPct.toFixed(1)}%`;
    this.playerXpText.textContent = `${Math.floor(snapshot.xp)} / ${Math.round(snapshot.xpToNext)}`;

    this.phoenixBadge.classList.toggle('hidden', !snapshot.phoenixAvailable);

    if (snapshot.inOutpostSafeZone) {
      this.biomeBadge.style.setProperty('--biome-accent', '#38bdf8');
      this.biomeNameEl.textContent = '曙光前哨';
      this.biomeHazardEl.textContent = '安全防区';
      this.biomeGuardiansEl.classList.add('hidden');
    } else {
      const biome = BIOMES[snapshot.currentBiome];
      this.biomeBadge.style.setProperty('--biome-accent', biome.accentColor);
      this.biomeNameEl.textContent = biome.name;
      this.biomeHazardEl.textContent = BIOME_HAZARD_TEXT[snapshot.currentBiome];
      const showGuardians = snapshot.guardiansRemaining > 0;
      this.biomeGuardiansEl.classList.toggle('hidden', !showGuardians);
      if (showGuardians) {
        this.biomeGuardiansEl.textContent = `废土守卫 ${snapshot.guardiansRemaining}`;
      }
    }

    // Active Synergies (diffed)
    const synKey = snapshot.synergies.map((s) => `${s.id}:${s.count}:${s.activeTier}`).join('|');
    if (synKey !== this.lastSynergyKey) {
      this.lastSynergyKey = synKey;
      const visibleSyns = snapshot.synergies.filter((s) => s.count > 0);
      this.hudSynergiesEl.innerHTML = visibleSyns
        .map((s) => {
          const cfg = SYNERGY_BONUSES[s.id];
          const tierClass = s.activeTier === 4 ? 'tier-4' : s.activeTier === 2 ? 'tier-2' : 'tier-0';
          return `
            <div class="hud-syn-pill interactive ${tierClass}" style="--syn-color: ${cfg.accentColor}" title="${escapeHtml(getSynergyTooltip(s.id, s.count))}">
              <span class="syn-glyph">${cfg.iconGlyph}</span>
              <span class="syn-name">${escapeHtml(cfg.name)}</span>
              <span class="syn-count mono">${s.count >= 4 ? `★${s.count}` : `${s.count}/4`}</span>
            </div>
          `;
        })
        .join('');
    }

    // Active Equipment Set Resonance pills (2/4 or 4/4 only, diffed)
    const activeSets = (snapshot.activeGearSets ?? []).filter((s) => s.activeTier >= 2);
    const gearSetKey = activeSets.map((s) => `${s.id}:${s.count}:${s.activeTier}`).join('|');
    if (gearSetKey !== this.lastGearSetKey) {
      this.lastGearSetKey = gearSetKey;
      this.hudGearSetsEl.classList.toggle('hidden', activeSets.length === 0);
      this.hudGearSetsEl.innerHTML = activeSets
        .map((s) => {
          const cfg = GEAR_SETS[s.id];
          return `
            <div
              class="hud-set-pill interactive tier-${s.activeTier}"
              style="--set-color: ${cfg.accentColor}"
              data-testid="hud-gear-set-${s.id}"
              title="${escapeHtml(getGearSetTooltip(s.id, s.count))}"
            >
              <span class="hud-set-kicker mono">套装</span>
              <span class="hud-set-name">${escapeHtml(cfg.name)}</span>
              <span class="hud-set-count mono">${s.count}/4</span>
            </div>
          `;
        })
        .join('');
    }

    // Active Mutator Multiplier & Ancient Vault Event Badges (HUD Top-Left, diffed)
    const activeMutators = snapshot.activeMutators ?? [];
    const vaultEvent = snapshot.activeVaultEvent ?? null;
    const mutMult = snapshot.mutatorChronoMult ?? 1;
    const trialBadgesKey = `${activeMutators.join(',')}|${mutMult.toFixed(2)}|${snapshot.isDailyTrial ? 1 : 0}|${vaultEvent ? `${vaultEvent.id}:${vaultEvent.wardensRemaining}` : ''}`;
    if (trialBadgesKey !== this.lastTrialBadgesKey) {
      this.lastTrialBadgesKey = trialBadgesKey;
      const showMutator = activeMutators.length > 0;
      const showVault = vaultEvent !== null;
      this.hudTrialBadgesEl.classList.toggle('hidden', !showMutator && !showVault);

      this.hudMutatorPillEl.classList.toggle('hidden', !showMutator);
      if (showMutator) {
        const mutNames = activeMutators
          .map((id) => TACTICAL_MUTATORS[id]?.name ?? id)
          .join(' · ');
        this.hudMutatorPillEl.classList.toggle('is-daily', Boolean(snapshot.isDailyTrial));
        this.hudMutatorPillEl.textContent = `契约 ×${mutMult.toFixed(2)}`;
        this.hudMutatorPillEl.title = `${snapshot.isDailyTrial ? '今日星穹试炼 · ' : '激活战术契约：'}${mutNames}（时空碎片与积分 ×${mutMult.toFixed(2)}）`;
      }

      this.hudVaultEventPillEl.classList.toggle('hidden', !showVault);
      if (vaultEvent) {
        this.hudVaultEventPillEl.textContent = `秘境守卫剩余 ${vaultEvent.wardensRemaining}`;
        this.hudVaultEventPillEl.title = `${vaultEvent.name}：击溃全部秘境守卫开启密室宝藏`;
      }
    }

    // 2. Top-Center: Wave & Phase Banner
    this.waveNumberEl.textContent = snapshot.isEndless
      ? `ENDLESS · WAVE ${snapshot.waveNumber}`
      : `WAVE ${snapshot.waveNumber} / 10`;
    this.waveTitleEl.textContent = snapshot.waveTitle;

    const isNight = snapshot.phase === 'night';
    this.phaseTagEl.textContent = isNight ? '怪潮来袭' : '准备阶段';
    this.phaseTagEl.classList.toggle('is-night', isNight);
    this.phaseTagEl.classList.toggle('is-day', !isNight);

    if (!isNight) {
      const pct = snapshot.prepTimeTotal > 0 ? Math.max(0, Math.min(100, (snapshot.prepTimeRemaining / snapshot.prepTimeTotal) * 100)) : 0;
      this.waveProgressBar.style.width = `${pct.toFixed(1)}%`;
      this.waveProgressBar.classList.remove('is-night');
      this.waveStatusText.textContent = `准备倒计时 ${Math.max(0, snapshot.prepTimeRemaining).toFixed(1)}s`;
      this.launchWaveBtn.classList.remove('hidden');
      this.launchWaveBtn.classList.toggle('is-urgent', snapshot.prepTimeRemaining <= 10);
      const earlyScrap = Math.round(snapshot.earlyLaunchScrapBonus);
      const earlyCrystal = Math.round(snapshot.earlyLaunchCrystalBonus ?? 0);
      this.launchWaveBonusEl.textContent =
        (snapshot.earlyLaunchCrystalBonus ?? 0) > 0 && earlyCrystal > 0
          ? `+${earlyScrap}废 +${earlyCrystal}晶`
          : `+${earlyScrap}废料`;
      this.wavePreviewEl.classList.remove('hidden');
      this.wavePreviewEl.textContent = snapshot.waveEnemyPreview;
      this.wavePreviewEl.classList.toggle('is-boss', snapshot.waveEnemyPreview.includes('BOSS'));
    } else {
      const pct = snapshot.enemiesTotalInWave > 0 ? Math.max(0, Math.min(100, (snapshot.enemiesRemaining / snapshot.enemiesTotalInWave) * 100)) : 0;
      this.waveProgressBar.style.width = `${pct.toFixed(1)}%`;
      this.waveProgressBar.classList.add('is-night');
      this.waveStatusText.textContent = `剩余怪物 ${snapshot.enemiesRemaining} / ${snapshot.enemiesTotalInWave}`;
      this.launchWaveBtn.classList.add('hidden');
      this.launchWaveBtn.classList.remove('is-urgent');
      this.wavePreviewEl.classList.add('hidden');
    }

    const dirKey = snapshot.spawnDirections.join(',');
    if (dirKey !== this.lastSpawnDirKey) {
      this.lastSpawnDirKey = dirKey;
      const dirs = snapshot.spawnDirections.map((d) => DIRECTION_LABELS[d]).join('·');
      this.spawnDirEl.textContent = dirs ? `来袭：${dirs}` : '';
    }

    // Kill-Streak Combo Counter Badge (hidden when comboCount < 3)
    const fever = snapshot.fever;
    const isFeverActive = snapshot.screen === 'playing' && Boolean(fever?.active);
    const showCombo = snapshot.comboCount >= 3;
    this.comboBadgeEl.classList.toggle('hidden', !showCombo);
    this.comboBadgeEl.classList.toggle('is-fever', isFeverActive);
    if (showCombo) {
      this.comboCountEl.textContent = `${snapshot.comboCount}× COMBO`;
      const tier = snapshot.comboTierLabel;
      this.comboTierEl.classList.toggle('hidden', !tier);
      if (tier) {
        this.comboTierEl.textContent = tier;
      }
      this.comboBadgeEl.classList.toggle('is-tier', Boolean(tier));
      this.comboBadgeEl.classList.toggle('is-crimson', snapshot.comboCount >= 10);
      const comboPct = Math.max(0, Math.min(100, snapshot.comboTimerRatio * 100));
      this.comboBarFillEl.style.width = `${comboPct.toFixed(1)}%`;
    }

    // V12.0 FEVER OVERDRIVE Screen-Edge Vignette & Energy Pill
    this.feverVignetteEl.classList.toggle('hidden', !isFeverActive);
    this.feverPillEl.classList.toggle('hidden', !isFeverActive);
    if (isFeverActive && fever) {
      this.feverTimerEl.textContent = `${Math.max(0, fever.remainingSec).toFixed(1)}s`;
      const feverPct =
        fever.durationSec > 0
          ? Math.max(0, Math.min(100, (fever.remainingSec / fever.durationSec) * 100))
          : Math.max(0, Math.min(100, fever.meterRatio * 100));
      this.feverBarFillEl.style.width = `${feverPct.toFixed(1)}%`;
    }

    // V12.1 Golden Loot Scarab Tactical Alert Bar
    const gl = snapshot.screen === 'playing' ? snapshot.activeGoldenLoot : null;
    this.goldenLootPillEl.classList.toggle('hidden', !gl);
    if (gl) {
      const glHpPct = gl.maxHp > 0 ? Math.max(0, Math.min(100, (gl.hp / gl.maxHp) * 100)) : 0;
      this.goldenLootMetaEl.textContent = `${gl.directionLabel} ${Math.round(gl.distanceMeters)}m · 剩余 ${Math.max(0, gl.remainingSec).toFixed(1)}s`;
      this.goldenLootHpBarEl.style.width = `${glHpPct.toFixed(1)}%`;
    }

    // Boss Health Bar
    const boss = snapshot.activeBoss;
    this.bossBarWrap.classList.toggle('hidden', !boss);
    if (boss) {
      const bPct = boss.maxHp > 0 ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;
      this.bossNameEl.textContent = boss.name;
      this.bossCallsignEl.textContent = boss.callsign;
      this.bossHpBar.style.width = `${bPct.toFixed(1)}%`;
      this.bossHpText.textContent = `${formatNum(Math.ceil(boss.hp))} / ${formatNum(Math.round(boss.maxHp))}`;
      this.bossSkillEl.classList.toggle('hidden', !boss.activeSkillName);
      if (boss.activeSkillName) {
        this.bossSkillEl.textContent = `⚠ 蓄力：${boss.activeSkillName}`;
      }
    }

    // 3. Top-Right: Resources & Beacon
    this.resScrapEl.textContent = formatNum(Math.floor(snapshot.scrap));
    this.resCrystalEl.textContent = formatNum(Math.floor(snapshot.crystal));
    this.resScoreEl.textContent = formatNum(snapshot.stats.score);
    this.fpsBadgeEl.textContent = `${Math.round(snapshot.fps)} FPS`;

    const bHpPct = snapshot.beaconMaxHp > 0 ? Math.max(0, Math.min(100, (snapshot.beaconHp / snapshot.beaconMaxHp) * 100)) : 0;
    this.beaconHpBar.style.width = `${bHpPct.toFixed(1)}%`;
    this.beaconHpText.textContent = `${Math.ceil(snapshot.beaconHp)} / ${Math.round(snapshot.beaconMaxHp)}`;
    this.beaconCardEl.classList.toggle('is-warn', bHpPct < 50 && bHpPct >= 25);
    this.beaconCardEl.classList.toggle('is-critical', bHpPct < 25);

    const canRepairBeacon = snapshot.beaconHp < snapshot.beaconMaxHp - 0.5 && snapshot.scrap >= snapshot.beaconRepairCost;
    this.repairBeaconBtn.disabled = !canRepairBeacon;
    this.repairBeaconCostEl.textContent = `-${snapshot.beaconRepairCost}`;

    const hasDamagedTowers = snapshot.damagedTowerCount > 0;
    this.repairAllBtn.classList.toggle('hidden', !hasDamagedTowers);
    if (hasDamagedTowers) {
      this.repairAllBtn.disabled = snapshot.scrap < snapshot.repairAllTowersCost;
      this.repairAllTextEl.textContent = `修塔×${snapshot.damagedTowerCount} -${snapshot.repairAllTowersCost}`;
    }

    const isMuted = snapshot.profile.audio.muted;
    this.muteBtn.innerHTML = isMuted ? UI_ICONS.soundOff : UI_ICONS.soundOn;
    this.muteBtn.classList.toggle('is-muted', isMuted);

    // Dyson Power Grid & Orbital Ark Megastructure Strip
    const producedMw = Math.round(snapshot.powerProducedMw);
    const consumedMw = Math.round(snapshot.powerConsumedMw);
    this.powerMwEl.textContent = `${producedMw}/${consumedMw} MW`;

    const isLowPower = !snapshot.powerOverdrive && snapshot.powerEfficiency < 0.99;
    this.powerStatusEl.classList.toggle('is-overdrive', snapshot.powerOverdrive);
    this.powerStatusEl.classList.toggle('is-low', isLowPower);
    this.powerStateEl.classList.toggle('is-overdrive', snapshot.powerOverdrive);
    this.powerStateEl.classList.toggle('is-low', isLowPower);
    this.powerStateEl.classList.toggle('is-normal', !snapshot.powerOverdrive && !isLowPower);
    if (snapshot.powerOverdrive) {
      this.powerStateEl.textContent = '超载 +15%';
    } else if (isLowPower) {
      this.powerStateEl.textContent = `电力不足 ${Math.round(snapshot.powerEfficiency * 100)}%`;
    } else {
      this.powerStateEl.textContent = '正常';
    }

    const arkPct = Math.max(0, Math.min(100, Math.round(snapshot.arkMegastructurePct)));
    this.arkFillEl.style.width = `${arkPct}%`;
    this.arkPctEl.textContent = `${arkPct}%`;

    this.dronesCountEl.textContent = `无人机 ${snapshot.activeDronesCount}`;
    this.dronesCountEl.classList.toggle('is-active', snapshot.activeDronesCount > 0);

    // 4. Bottom-Left: Live Minimap
    this.minimap?.render(snapshot);

    // 5. Bottom-Center: Relay Capture Bar, Weapons, Skills & 8-Tower Hotbar
    const relay = snapshot.capturingRelay;
    if (relay) {
      const pct = Math.max(0, Math.min(100, Math.round(relay.progress <= 1 ? relay.progress * 100 : relay.progress)));
      this.relayCaptureTextEl.textContent = `正在同步能源中继站：${relay.name} — ${pct}%`;
      this.relayCaptureFillEl.style.width = `${pct}%`;
      this.relayCaptureBarEl.setAttribute('aria-valuenow', String(pct));
      this.relayCaptureBarEl.classList.remove('hidden');
    } else {
      this.relayCaptureBarEl.classList.add('hidden');
    }

    for (const [modeId, btn] of this.weaponButtons.entries()) {
      const active = modeId === snapshot.weaponMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    this.updateSkillCooldown(this.skillDashFill, this.skillDashCd, snapshot.dashCooldownRemaining, snapshot.dashCooldownMax);
    this.skillDashBtn.classList.toggle('is-ready', snapshot.dashCooldownRemaining <= 0.05);
    this.updateSkillCooldown(this.skillOrbitalFill, this.skillOrbitalCd, snapshot.orbitalCooldownRemaining, snapshot.orbitalCooldownMax);
    this.skillOrbitalBtn.classList.toggle('is-aiming', snapshot.orbitalAiming);
    this.skillOrbitalBtn.classList.toggle('is-ready', snapshot.orbitalCooldownRemaining <= 0.05);

    this.updateSkillCooldown(this.skillOverclockFill, this.skillOverclockCd, snapshot.overclockCooldownRemaining, snapshot.overclockCooldownMax);
    this.skillOverclockBtn.classList.toggle('is-ready', snapshot.overclockCooldownRemaining <= 0.05);

    // Orbital Ark Superweapon Chip ([R] 天基裁决)
    const swCharge = Math.max(0, Math.min(100, snapshot.superweaponCharge ?? 0));
    const swReady = Boolean(snapshot.superweaponReady);
    const swActive = Boolean(snapshot.superweaponActive);
    const swLocking = Boolean(snapshot.superweaponLocking);
    const swLockProg = Math.max(0, Math.min(1, snapshot.superweaponLockProgress ?? 0));
    this.skillSuperweaponFill.style.width = `${swActive || swReady ? 100 : swLocking ? Math.round(swLockProg * 100) : swCharge.toFixed(1)}%`;
    this.skillSuperweaponBtn.classList.toggle('is-ready', swReady && !swActive && !swLocking);
    this.skillSuperweaponBtn.classList.toggle('is-locking', swLocking && !swActive);
    this.skillSuperweaponBtn.classList.toggle('is-firing', swActive);
    this.skillSuperweaponState.classList.toggle('ready', swReady || swActive || swLocking);
    this.skillSuperweaponState.textContent = swActive
      ? '释放'
      : swLocking
        ? '轨道锁定中...'
        : swReady
          ? '就绪'
          : `${Math.floor(swCharge)}%`;
    this.touchSuperweaponBtn.classList.toggle('is-ready', swReady || swActive || swLocking);
    this.touchSuperweaponBtn.classList.toggle('is-locking', swLocking && !swActive);

    this.skillAutoAimBtn.classList.toggle('is-active', snapshot.autoAimEnabled);
    this.skillAutoAimState.textContent = snapshot.autoAimEnabled ? '开' : '关';

    // Mode context banner (Build mode or Orbital Strike aiming)
    if (snapshot.orbitalAiming) {
      this.modeBannerEl.classList.remove('hidden');
      this.modeBannerEl.className = 'mode-banner mode-orbital mono';
      this.modeBannerEl.textContent = `${activeMech.qSkillName}瞄准中：左键锁定打击坐标 · 右键 / ESC 取消`;
    } else if (snapshot.buildModeTowerId) {
      const cfg = TOWERS[snapshot.buildModeTowerId];
      this.modeBannerEl.classList.remove('hidden');
      this.modeBannerEl.className = 'mode-banner mode-build mono';
      this.modeBannerEl.textContent = `建造模式 [${cfg.name}]：在信标高台左键放置 · 右键 / ESC 取消`;
    } else {
      this.modeBannerEl.classList.add('hidden');
    }

    // 6 Tower Slots
    const discount = this.computeTowerDiscount(snapshot);
    const discountPct = Math.round(discount * 100);
    for (const tower of TOWER_LIST) {
      const refs = this.towerSlots.get(tower.id);
      if (!refs) continue;
      const lv1 = tower.levels[0];
      const cost = this.getDiscountedCost(lv1.scrapCost, lv1.crystalCost, discount);
      const affordable = snapshot.scrap >= cost.scrap && snapshot.crystal >= cost.crystal;
      const selected = snapshot.buildModeTowerId === tower.id;

      refs.scrapVal.textContent = String(cost.scrap);
      refs.crystalWrap.classList.toggle('hidden', cost.crystal <= 0);
      refs.crystalVal.textContent = String(cost.crystal);
      refs.discountBadge.classList.toggle('hidden', discountPct <= 0);
      if (discountPct > 0) {
        refs.discountBadge.textContent = `-${discountPct}%`;
      }

      refs.button.classList.toggle('selected', selected);
      refs.button.classList.toggle('unaffordable', !affordable);
      refs.button.setAttribute('aria-pressed', String(selected));
    }

    // 6. Bottom-Right: Selected Tower Inspector & Onboarding Card
    this.renderTowerInspector(snapshot.selectedTower, snapshot.scrap, snapshot.crystal);

    const showTutorial =
      snapshot.waveNumber <= 2 &&
      !snapshot.profile.tutorialDismissed &&
      !snapshot.selectedTower;
    this.tutorialCardEl.classList.toggle('hidden', !showTutorial);
    if (showTutorial && snapshot.onboarding) {
      const ob = snapshot.onboarding;
      const obKey = `${ob.moved ? 1 : 0}${ob.builtTower ? 1 : 0}${ob.usedSkill ? 1 : 0}${ob.startedWave ? 1 : 0}`;
      if (obKey !== this.lastOnboardingKey) {
        this.lastOnboardingKey = obKey;
        this.tutorialProgressEl.textContent = `${ob.completedCount}/4 · +50废料`;
        const stepStates: Record<string, boolean> = {
          moved: ob.moved,
          builtTower: ob.builtTower,
          usedSkill: ob.usedSkill,
          startedWave: ob.startedWave,
        };
        const items = this.tutorialStepsEl.querySelectorAll<HTMLLIElement>('li[data-step]');
        items.forEach((li) => {
          const key = li.dataset.step ?? '';
          const done = Boolean(stepStates[key]);
          li.classList.toggle('is-done', done);
          const dot = li.querySelector<HTMLElement>('.step-dot');
          if (dot) dot.textContent = done ? '✓' : '○';
        });
      }
    }

    // 7. Narrative Toasts & Center Banner
    this.renderToastsAndBanner(snapshot);

    // 8. Floating Damage & Pickup Numbers
    this.renderFloatingTexts(snapshot);

    // 8b. V15 Pooled Tactical Overlays (Wave Lanes, Build Preview Chip, POI Compasses, Hurt Arc)
    this.renderWaveLaneIntel(snapshot);
    this.renderBuildPreviewHint(snapshot);
    this.renderPoiLocators(snapshot);
    this.renderHurtArc(snapshot);

    // 9. Live Tactical Telemetry Drawer (Smart-diffed only when open)
    this.syncTelemetryDrawer();
  }

  private openGuideModal(): void {
    if (this.guideOpen) return;
    this.guideOpen = true;
    const snap = this.lastSnapshot;
    if (snap?.screen === 'playing') {
      this.guidePausedRun = true;
      this.controller.setPaused(true);
    } else {
      this.guidePausedRun = false;
    }
    this.modalPause.classList.add('hidden');
    this.modalGuide.classList.remove('hidden');
  }

  private closeGuideModal(): void {
    if (!this.guideOpen) return;
    this.guideOpen = false;
    this.modalGuide.classList.add('hidden');
    if (this.guidePausedRun) {
      this.guidePausedRun = false;
      this.controller.setPaused(false);
    } else if (this.lastSnapshot?.screen === 'paused') {
      this.modalPause.classList.remove('hidden');
    }
  }

  private syncCinemaMode(): void {
    const active = this.cinemaMode && this.lastSnapshot?.screen === 'playing';
    this.screenHud.classList.toggle('hud-cinema-hidden', active);
    this.cinemaHintEl.classList.toggle('hidden', !active);
  }

  private syncTelemetryDrawer(): void {
    const snap = this.lastSnapshot;
    const isVisible = snap?.screen === 'playing' && this.telemetryOpen;
    this.telemetryDrawerEl.classList.toggle('hidden', !isVisible);
    this.telemetryBtn.classList.toggle('is-active', isVisible);
    this.telemetryBtn.setAttribute('aria-pressed', String(isVisible));

    if (!isVisible || !snap) {
      return;
    }

    const tel = snap.telemetry;
    const towersSig = (tel?.topTowers ?? [])
      .slice(0, 5)
      .map((t) => `${t.uid}:${t.level}:${t.kills}:${Math.round(t.totalDamage)}`)
      .join(',');
    const key = [
      Math.round(tel?.totalDps ?? 0),
      Math.round(tel?.playerDps ?? 0),
      Math.round(tel?.towerDps ?? 0),
      Math.round(tel?.playerAttack ?? 0),
      (tel?.playerFireRate ?? 0).toFixed(1),
      Math.round((tel?.playerCritChance ?? 0) * 100),
      (tel?.playerMoveSpeed ?? 0).toFixed(1),
      tel?.elitesKilled ?? 0,
      snap.capturedBastionCount ?? 0,
      towersSig,
    ].join('|');

    if (key === this.lastTelemetryKey) return;
    const modals = this.modalsMod;
    if (!modals) {
      void this.ensureModalsLoaded();
      return;
    }
    this.lastTelemetryKey = key;
    this.telemetryBodyEl.innerHTML = modals.renderTelemetryDrawerBody(snap);
  }

  private updateSkillCooldown(fillEl: HTMLElement, textEl: HTMLElement, rem: number, max: number): void {
    const ready = rem <= 0.05;
    if (ready) {
      fillEl.style.height = '0%';
      textEl.textContent = '';
      textEl.classList.add('ready', 'is-ready-hide');
    } else {
      const pct = max > 0 ? Math.min(100, (rem / max) * 100) : 0;
      fillEl.style.height = `${pct.toFixed(1)}%`;
      textEl.textContent = `${rem.toFixed(1)}s`;
      textEl.classList.remove('ready', 'is-ready-hide');
    }
  }

  private updateTowerTooltip(): void {
    if (!this.hoveredTowerId || !this.lastSnapshot) {
      this.towerTooltipEl.classList.add('hidden');
      return;
    }

    const cfg: TowerConfig = TOWERS[this.hoveredTowerId];
    const lv1 = cfg.levels[0];
    const discount = this.computeTowerDiscount(this.lastSnapshot);
    const cost = this.getDiscountedCost(lv1.scrapCost, lv1.crystalCost, discount);

    const statBits: string[] = [];
    if (lv1.dps > 0) statBits.push(`DPS ${lv1.dps.toFixed(1)}`);
    statBits.push(`射程 ${lv1.range}m`);
    statBits.push(`耐久 ${lv1.maxHp}`);
    if (lv1.splashRadius) statBits.push(`溅射 ${lv1.splashRadius}m`);
    if (lv1.chainCount) statBits.push(`连锁 ${lv1.chainCount}`);
    if (lv1.slowFactor) statBits.push(`减速 ${Math.round(lv1.slowFactor * 100)}%`);
    if (lv1.pierceCount) statBits.push(`贯穿 ${lv1.pierceCount}`);
    if (lv1.armorIgnore) statBits.push(`破甲 ${Math.round(lv1.armorIgnore * 100)}%`);
    if (lv1.droneCount) statBits.push(`无人机 ×${lv1.droneCount}`);
    if (lv1.droneRepairPerSec) statBits.push(`抢修 ${lv1.droneRepairPerSec}/s`);
    if (lv1.waveScrapIncome) statBits.push(`每波 +${lv1.waveScrapIncome}废料`);

    const powerBadgeHtml =
      lv1.powerMw > 0
        ? `<span class="tt-power is-gen mono">+${lv1.powerMw} MW 发电</span>`
        : lv1.powerMw < 0
          ? `<span class="tt-power is-draw mono">${lv1.powerMw} MW 耗电</span>`
          : `<span class="tt-power is-neutral mono">0 MW 零耗电</span>`;

    const synergyHint = TOWER_SYNERGY_HINTS[this.hoveredTowerId];
    const synergyHtml = synergyHint
      ? `<div class="tt-synergy is-${synergyHint.tone}"><span class="tt-synergy-pip" aria-hidden="true"></span><span>${highlightCopyNumbers(synergyHint.text)}</span></div>`
      : '';

    this.towerTooltipEl.innerHTML = `
      <div class="tt-head">
        <span class="tt-name" style="color: ${cfg.accentColor}">${escapeHtml(cfg.name)}</span>
        <span class="tt-role">${TOWER_ROLE_LABELS[cfg.role]}</span>
        ${powerBadgeHtml}
        <span class="tt-cost mono">${cost.scrap}废料${cost.crystal > 0 ? ` + ${cost.crystal}晶核` : ''}</span>
      </div>
      <div class="tt-desc">${highlightCopyNumbers(cfg.description)}</div>
      <div class="tt-stats mono">${statBits.join(' · ')}</div>
      <div class="tt-note">${highlightCopyNumbers(lv1.tierNote)}</div>
      ${synergyHtml}
    `;
    this.towerTooltipEl.classList.remove('hidden');
  }

  private renderTowerInspector(
    selected: SelectedTowerSnapshot | null,
    scrap: number,
    crystal: number
  ): void {
    this.inspectorEl.classList.toggle('hidden', !selected);
    if (!selected) {
      this.lastInspectorMetaKey = '';
      this.lastInspectorSynergyKey = '';
      return;
    }

    const cfg = TOWERS[selected.towerId];
    const metaKey = `${selected.uid}:${selected.towerId}:${selected.level}`;
    if (metaKey !== this.lastInspectorMetaKey) {
      this.lastInspectorMetaKey = metaKey;
      this.inspectorEl.style.setProperty('--tower-accent', cfg.accentColor);
      this.inspTitleEl.textContent = cfg.name;
      this.inspCallsignEl.textContent = `${cfg.callsign} · LV.${selected.level}`;

      let pips = '';
      for (let i = 1; i <= 3; i++) {
        pips += `<span class="rank-pip ${i <= selected.level ? 'filled' : ''}"></span>`;
      }
      this.inspPipsEl.innerHTML = pips;

      if (selected.level === 1 || selected.level === 2) {
        const curLv = cfg.levels[selected.level - 1];
        const nextLv = cfg.levels[selected.level];
        const deltas: string[] = [];
        if (nextLv.dps > curLv.dps) deltas.push(`DPS ${curLv.dps.toFixed(0)}→${nextLv.dps.toFixed(0)}`);
        if (nextLv.range > curLv.range) deltas.push(`射程 ${curLv.range}→${nextLv.range}m`);
        deltas.push(`耐久 ${curLv.maxHp}→${nextLv.maxHp}`);
        this.inspNextNoteEl.innerHTML = `
          <div class="insp-next-head mono">下级强化 LV.${selected.level + 1} · ${deltas.join(' · ')}</div>
          <div class="insp-next-desc">${highlightCopyNumbers(nextLv.tierNote)}</div>
        `;
      } else {
        this.inspNextNoteEl.innerHTML = `
          <div class="insp-next-head mono text-amber">已达满级 MAX TIER</div>
          <div class="insp-next-desc">${highlightCopyNumbers(cfg.levels[2].tierNote)}</div>
        `;
      }
    }

    this.inspOverclockBadge.classList.toggle('hidden', !selected.overclocked);

    // Compact Power Badge inside Inspector
    if (selected.powerMw > 0) {
      this.inspPowerBadge.classList.remove('hidden', 'is-powered', 'is-unpowered');
      this.inspPowerBadge.classList.add('is-gen');
      this.inspPowerBadge.textContent = `发电 +${selected.powerMw}MW`;
    } else if (selected.powerMw < 0) {
      this.inspPowerBadge.classList.remove('hidden', 'is-gen');
      this.inspPowerBadge.classList.toggle('is-powered', selected.isPowered);
      this.inspPowerBadge.classList.toggle('is-unpowered', !selected.isPowered);
      this.inspPowerBadge.textContent = selected.isPowered
        ? `已供电 ${selected.powerMw}MW`
        : '低电降频';
    } else {
      this.inspPowerBadge.classList.add('hidden');
    }

    // Target Priority Segmented Selector (Combat towers only: all except alloy_wall & solar_collector)
    const isCombatTower = selected.towerId !== 'alloy_wall' && selected.towerId !== 'solar_collector';
    this.inspPriorityWrap.classList.toggle('hidden', !isCombatTower);
    if (isCombatTower) {
      for (const [p, btn] of this.priorityButtons.entries()) {
        const active = p === selected.targetPriority;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      }
    }

    const hpPct = selected.maxHp > 0 ? Math.max(0, Math.min(100, (selected.hp / selected.maxHp) * 100)) : 0;
    this.inspHpBar.style.width = `${hpPct.toFixed(1)}%`;
    this.inspHpText.textContent = `${Math.ceil(selected.hp)} / ${Math.round(selected.maxHp)}`;
    this.inspKillsEl.textContent = formatNum(selected.kills);
    this.inspDamageEl.textContent = formatNum(selected.totalDamage);

    // Compact synergy tags & trigger counter inside inspector
    const synTags = selected.synergyTags ?? [];
    const synTriggers = Math.round(selected.synergyTriggers ?? 0);
    const synKey = `${synTags.map((t) => `${t.kind}:${t.label}:${t.color}`).join(',')}|${synTriggers}`;
    if (synKey !== this.lastInspectorSynergyKey) {
      this.lastInspectorSynergyKey = synKey;
      const hasSyn = synTags.length > 0 || synTriggers > 0;
      this.inspSynergyRowEl.classList.toggle('hidden', !hasSyn);
      if (hasSyn) {
        this.inspSynergyTagsEl.innerHTML = synTags
          .map(
            (t) =>
              `<span class="insp-syn-pill" style="--syn-accent: ${escapeHtml(t.color)}"><i class="insp-syn-dot"></i>${escapeHtml(t.label)}</span>`
          )
          .join('');
        this.inspSynergyTriggersEl.classList.toggle('hidden', synTriggers <= 0);
        if (synTriggers > 0) {
          this.inspSynergyTriggersEl.textContent = `协同触发 ×${formatNum(synTriggers)}`;
        }
      }
    }

    // Action button states (mutated in-place on label spans so clicks & hotkey kbd badges never drop!)
    if (selected.level >= 3) {
      this.inspUpgradeBtn.disabled = true;
      this.inspUpgradeLabelEl.textContent = '已满级 MAX';
    } else {
      const canAffordUpgrade =
        selected.canUpgrade &&
        scrap >= selected.upgradeScrapCost &&
        crystal >= selected.upgradeCrystalCost;
      this.inspUpgradeBtn.disabled = !canAffordUpgrade;
      this.inspUpgradeLabelEl.textContent =
        selected.upgradeCrystalCost > 0
          ? `升级 (${selected.upgradeScrapCost}废/${selected.upgradeCrystalCost}晶)`
          : `升级 (${selected.upgradeScrapCost}废料)`;
    }

    const sameTotal = selected.sameTypeUpgradeCount ?? 0;
    const sameAffordable = selected.sameTypeAffordableCount ?? 0;
    const sameScrap = selected.sameTypeUpgradeScrapCost ?? 0;
    const sameCrystal = selected.sameTypeUpgradeCrystalCost ?? 0;
    const showBatchUpgrade = sameTotal >= 2 && selected.canUpgrade;
    this.inspUpgradeSameBtn.classList.toggle('hidden', !showBatchUpgrade);
    if (showBatchUpgrade) {
      this.inspUpgradeSameBtn.disabled = sameAffordable < 1;
      if (sameAffordable >= sameTotal) {
        this.inspUpgradeSameLabelEl.textContent =
          sameCrystal > 0
            ? `同类全升 ×${sameTotal} (${sameScrap}废/${sameCrystal}晶)`
            : `同类全升 ×${sameTotal} (${sameScrap}废)`;
      } else {
        this.inspUpgradeSameLabelEl.textContent = `同类全升 ×${sameAffordable}/${sameTotal}`;
      }
    }

    const needsRepair = selected.hp < selected.maxHp - 0.5 && selected.repairScrapCost > 0;
    this.inspRepairBtn.disabled = !needsRepair || scrap < selected.repairScrapCost;
    this.inspRepairLabelEl.textContent = needsRepair ? `维修 (${selected.repairScrapCost})` : '完好';

    const sellRefundLabel =
      selected.sellCrystalRefund > 0
        ? `拆除 (+${selected.sellScrapRefund}/${selected.sellCrystalRefund}晶)`
        : `拆除 (+${selected.sellScrapRefund})`;
    this.inspSellLabelEl.textContent = sellRefundLabel;
  }

  private renderToastsAndBanner(snapshot: GameStateSnapshot): void {
    // A.R.I.A. Radio Transmission Toast
    const tx = snapshot.activeTransmission;
    if (!tx) {
      if (this.lastTransmissionId !== '') {
        this.lastTransmissionId = '';
        this.commsToastEl.classList.add('hidden');
      }
    } else if (tx.id !== this.lastTransmissionId) {
      this.lastTransmissionId = tx.id;
      this.commsAvatarEl.innerHTML = renderCommsPortraitSvg(tx.speaker);
      const displaySpeaker =
        tx.speaker === 'ECHO-7'
          ? tx.speakerTitle.includes('泰坦十号')
            ? 'TITAN-X'
            : tx.speakerTitle.includes('女武神九号')
              ? 'VALKYRIE-9'
              : tx.speakerTitle.includes('曜阳零号')
                ? 'SOLARIS-0'
                : 'ECHO-7'
          : tx.speaker;
      this.commsSpeakerEl.textContent = displaySpeaker;
      this.commsSubEl.textContent = tx.speakerTitle;
      this.commsTextEl.textContent = tx.text;
      this.commsToastEl.classList.toggle('is-urgent', tx.priority === 'urgent');
      this.commsToastEl.classList.toggle('speaker-echo', tx.speaker === 'ECHO-7');
      this.commsToastEl.classList.toggle('speaker-cmd', tx.speaker === 'ORBITAL-CMD');
      this.commsToastEl.classList.remove('hidden');
    }

    // Field Log Discovered Toast
    const log = snapshot.discoveredLogToast;
    if (!log) {
      if (this.lastLogToastId !== '') {
        this.lastLogToastId = '';
        this.logToastEl.classList.add('hidden');
      }
    } else if (log.id !== this.lastLogToastId) {
      this.lastLogToastId = log.id;
      this.logToastCodeEl.textContent = `${log.code} · 档案解码`;
      this.logToastTitleEl.textContent = `《${log.title}》`;
      this.logToastRewardsEl.textContent = `+${log.rewardScrap}废料 · +${log.rewardCrystal}晶核 · +${log.rewardChronoShards}时空碎片`;
      this.logToastEl.classList.remove('hidden');
    }

    // Achievement Medal Unlocked Toast
    const ach = snapshot.activeAchievementToast;
    if (!ach) {
      if (this.lastAchievementToastId !== '') {
        this.lastAchievementToastId = '';
        this.achToastEl.classList.add('hidden');
      }
    } else if (ach.id !== this.lastAchievementToastId) {
      this.lastAchievementToastId = ach.id;
      this.achToastEl.style.setProperty('--ach-accent', ach.accentColor);
      this.achToastGlyphEl.textContent = ach.iconGlyph;
      this.achToastKickerEl.textContent = `战地勋章解锁 · ${ach.callsign}`;
      this.achToastTitleEl.textContent = `《${ach.name}》`;
      this.achToastRewardEl.textContent = `奖励 +${ach.rewardChronoShards} 时空碎片`;
      this.achToastEl.classList.remove('hidden');
    }

    // Gear Drop Celebratory Toast (Top-Right, clickable 1-click equip)
    const drop = snapshot.activeGearDropToast;
    if (!drop) {
      if (this.lastGearDropToastId !== '') {
        this.lastGearDropToastId = '';
        this.gearDropToastEl.classList.add('hidden');
      }
    } else if (drop.id !== this.lastGearDropToastId) {
      this.lastGearDropToastId = drop.id;
      this.gearDropToastEl.classList.remove('rarity-common', 'rarity-rare', 'rarity-epic', 'rarity-legendary');
      this.gearDropToastEl.classList.add(`rarity-${drop.rarity}`);
      this.gearDropToastEl.style.setProperty('--gear-accent', drop.accentColor);
      this.gearDropIconEl.innerHTML = GEAR_SLOT_ICONS[drop.slot];
      this.gearDropKickerEl.textContent = `掉落新装备 · ${PLAIN_SLOT_LABELS[drop.slot]}`;
      this.gearDropRarityEl.className = `gear-rarity-pill rarity-${drop.rarity}`;
      this.gearDropRarityEl.textContent = RARITY_LABELS[drop.rarity];
      this.gearDropNameEl.textContent = drop.name;
      this.gearDropDescEl.innerHTML = highlightCopyNumbers(drop.description);
      this.gearDropToastEl.classList.remove('hidden');
    }

    // V12.1 Live In-Run Bounty Completion Toast (Top-Right stack, non-blocking)
    const bt = snapshot.screen === 'playing' ? snapshot.activeBountyToast : null;
    const btKey = bt ? `${bt.title}|${bt.rewardChrono}` : '';
    if (btKey !== this.lastBountyToastKey) {
      this.lastBountyToastKey = btKey;
      if (!bt) {
        this.bountyToastEl.classList.add('hidden');
      } else {
        this.bountyToastTextEl.textContent = `🎯 悬赏完成 · ${bt.title} (+${bt.rewardChrono} 时空碎片)`;
        this.bountyToastEl.classList.remove('hidden');
      }
    }

    // V9.0 Boss Arrival Cinematic Overlay & Persistent Off-Screen Boss Locator
    const intro = snapshot.screen === 'playing' ? snapshot.bossIntro : null;
    if (!intro) {
      this.bossIntroOverlayEl.classList.add('hidden');
    } else {
      this.bossIntroOverlayEl.style.setProperty('--boss-accent', intro.accentColor || '#ef4444');
      this.bossIntroDirEl.textContent = `📍 ${intro.directionLabel} · ${intro.distanceMeters}m`;
      this.bossIntroNameEl.textContent = intro.name;
      this.bossIntroCallsignEl.textContent = intro.callsign;
      this.bossIntroTipEl.textContent = intro.tip;
      this.bossIntroBarEl.style.width = `${Math.round(intro.progress * 100)}%`;
      this.bossIntroOverlayEl.classList.remove('hidden');
    }

    const loc = snapshot.screen === 'playing' && !intro ? snapshot.bossLocator : null;
    if (!loc || !loc.offscreen) {
      this.bossLocatorEl.classList.add('hidden');
    } else {
      this.bossLocatorEl.style.setProperty('--boss-accent', loc.accentColor || '#ef4444');
      this.bossLocatorEl.style.left = `${(loc.screenX * 100).toFixed(1)}%`;
      this.bossLocatorEl.style.top = `${(loc.screenY * 100).toFixed(1)}%`;
      this.bossLocatorArrowEl.style.transform = `rotate(${loc.angleDeg.toFixed(1)}deg)`;
      this.bossLocatorTextEl.textContent = `☠ ${loc.name} · ${loc.directionLabel} ${loc.distanceMeters}m`;
      this.bossLocatorEl.classList.remove('hidden');
    }

    // V12.1 Off-Screen Golden Loot Scarab Edge Locator
    const glLoc = snapshot.screen === 'playing' && !intro ? snapshot.activeGoldenLoot : null;
    if (!glLoc || !glLoc.offscreen) {
      this.goldenLootLocatorEl.classList.add('hidden');
    } else {
      const clampedX = Math.max(0.08, Math.min(0.92, glLoc.screenX));
      const clampedY = Math.max(0.24, Math.min(0.80, glLoc.screenY));
      this.goldenLootLocatorEl.style.left = `${(clampedX * 100).toFixed(1)}%`;
      this.goldenLootLocatorEl.style.top = `${(clampedY * 100).toFixed(1)}%`;
      this.goldenLootLocatorArrowEl.style.transform = `rotate(${glLoc.angleDeg.toFixed(1)}deg)`;
      this.goldenLootLocatorTextEl.textContent = `💰 黄金宝藏虫 ${Math.round(glLoc.distanceMeters)}m · ${Math.max(0, glLoc.remainingSec).toFixed(0)}s`;
      this.goldenLootLocatorEl.classList.remove('hidden');
    }

    // Center Wave / Boss Alert Banner (hidden when modals, Boss Intro, or Wave Grade card cover center)
    const showBanner =
      snapshot.screen === 'playing' &&
      !intro &&
      !snapshot.activeWaveGrade &&
      Boolean(snapshot.bannerText);
    const topCenterOffsetPx =
      (snapshot.fever?.active ? 44 : 0) +
      (snapshot.activeGoldenLoot ? 68 : 0) +
      (snapshot.comboCount >= 3 ? 34 : 0);
    this.centerBannerEl.style.marginTop = topCenterOffsetPx > 0 ? `${topCenterOffsetPx}px` : '';
    this.waveGradeBannerEl.style.marginTop =
      snapshot.activeGoldenLoot ? '68px' : snapshot.fever?.active ? '44px' : '';
    const bKey = showBanner ? `${snapshot.bannerText}|${snapshot.bannerSubtext ?? ''}|${snapshot.bannerAccent}` : '';
    if (bKey !== this.lastBannerKey) {
      this.lastBannerKey = bKey;
      if (!showBanner) {
        this.centerBannerEl.classList.add('hidden');
      } else {
        this.centerBannerEl.style.setProperty('--banner-accent', snapshot.bannerAccent || '#38bdf8');
        this.centerBannerTitleEl.textContent = snapshot.bannerText ?? '';
        this.centerBannerSubEl.textContent = snapshot.bannerSubtext ?? '';
        this.centerBannerEl.classList.remove('hidden');
      }
    }

    // V12.0 Wave Clear S / A / B Grade Celebration Card (Smart-diffed, hidden during modals)
    const wg = snapshot.screen === 'playing' ? snapshot.activeWaveGrade : null;
    const wgContribSig = wg?.topContributors
      ? wg.topContributors.slice(0, 4).map((c) => `${c.source}:${Math.round(c.pct)}`).join(',')
      : '';
    const wgKey = wg
      ? `${wg.waveNumber}|${wg.grade}|${wg.bonusScrap}|${wg.vacuumedPickups}|${wgContribSig}`
      : '';
    if (wgKey !== this.lastWaveGradeKey) {
      this.lastWaveGradeKey = wgKey;
      if (!wg) {
        this.waveGradeBannerEl.classList.add('hidden');
      } else {
        this.waveGradeBannerEl.classList.remove('grade-S', 'grade-A', 'grade-B');
        this.waveGradeBannerEl.classList.add(`grade-${wg.grade}`);
        const fallbackTitle =
          wg.grade === 'S'
            ? '★ 完美零伤守波！'
            : wg.grade === 'A'
              ? '稳健防线 · 优秀守波！'
              : '防线守住 · 波次击退！';
        const titleText = wg.title || fallbackTitle;
        const chips: string[] = [];
        if (wg.bonusScrap > 0) {
          chips.push(
            `<span class="wave-grade-chip is-scrap mono">+${Math.round(wg.bonusScrap)} 废料</span>`
          );
        }
        if (wg.bonusChrono > 0) {
          chips.push(
            `<span class="wave-grade-chip is-chrono mono">+${Math.round(wg.bonusChrono)} 时空碎片</span>`
          );
        }
        if (wg.vacuumedPickups > 0) {
          chips.push(
            `<span class="wave-grade-chip is-vacuum mono">🧲 全场吸取 ${wg.vacuumedPickups} 颗战利品</span>`
          );
        }
        const topContrib = (wg.topContributors ?? []).slice(0, 4);
        const contribHtml =
          topContrib.length > 0
            ? `
              <div class="wg-contrib" data-testid="wave-grade-contrib">
                <div class="wg-contrib-bar">
                  ${topContrib
                    .map(
                      (c) =>
                        `<span style="width: ${Math.max(2, Math.round(c.pct))}%; background: ${escapeHtml(c.color)}"></span>`
                    )
                    .join('')}
                </div>
                <div class="wg-contrib-pills">
                  ${topContrib
                    .map(
                      (c) =>
                        `<span class="wg-contrib-pill mono"><i style="background: ${escapeHtml(c.color)}"></i>${escapeHtml(c.label)} ${Math.round(c.pct)}%</span>`
                    )
                    .join('')}
                </div>
              </div>
            `
            : '';
        this.waveGradeBannerEl.innerHTML = `
          <div class="wave-grade-stamp-wrap">
            <span class="wave-grade-stamp mono" data-testid="wave-grade-rank">${escapeHtml(wg.grade)}</span>
          </div>
          <div class="wave-grade-body">
            <div class="wave-grade-kicker mono">WAVE ${wg.waveNumber} CLEAR // 守波评级</div>
            <div class="wave-grade-title">${escapeHtml(titleText)}</div>
            ${chips.length > 0 ? `<div class="wave-grade-rewards">${chips.join('')}</div>` : ''}
            ${contribHtml}
          </div>
        `;
        this.waveGradeBannerEl.classList.remove('hidden');
      }
    }
  }

  private clampOverlayEdge(rawX: number, rawY: number, vw: number, vh: number, padX: number): { x: number; y: number } {
    const topMin = vh <= 760 ? 132 : 148;
    const botMin = vh <= 760 ? 156 : 178;
    let x = Math.max(padX, Math.min(vw - padX, rawX));
    let y = Math.max(topMin, Math.min(vh - botMin, rawY));

    // Avoid top-left survivor panel, top-right resource panel, minimap radar & inspector/onboarding
    if (x < 292 && y < 248) y = Math.min(vh - botMin, 248);
    if (x > vw - 468 && y < 236) y = Math.min(vh - botMin, 236);
    if (x < 218 && y > vh - 242) y = Math.max(topMin, vh - 242);
    if (x > vw - 302 && y > vh - 248) y = Math.max(topMin, vh - 248);
    return { x, y };
  }

  private hideTacticalOverlays(): void {
    for (let i = 0; i < this.laneBadgePool.length; i++) {
      this.laneBadgePool[i].el.classList.add('hidden');
    }
    for (let i = 0; i < this.poiLocatorPool.length; i++) {
      this.poiLocatorPool[i].el.classList.add('hidden');
    }
    if (this.buildPreviewHintEl) {
      this.buildPreviewHintEl.classList.add('hidden');
    }
    if (this.hurtArcEl) {
      this.hurtArcEl.classList.add('hidden');
    }
  }

  private renderHurtArc(snapshot: GameStateSnapshot): void {
    const arc = snapshot.screen === 'playing' ? snapshot.hurtArc : null;
    if (!arc || arc.intensity <= 0.02) {
      this.hurtArcEl.classList.add('hidden');
      return;
    }
    this.hurtArcEl.style.transform = `translate3d(-50%, -50%, 0) rotate(${arc.angleDeg.toFixed(1)}deg)`;
    this.hurtArcEl.style.opacity = (arc.intensity * 0.88).toFixed(3);
    this.hurtArcEl.classList.remove('hidden');
  }

  private renderWaveLaneIntel(snapshot: GameStateSnapshot): void {
    const show =
      snapshot.screen === 'playing' &&
      snapshot.phase === 'day' &&
      !snapshot.bannerText &&
      !snapshot.bossIntro &&
      !snapshot.activeWaveGrade;
    const lanes = show ? (snapshot.waveLaneIntel ?? []) : [];
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;

    for (let i = 0; i < this.laneBadgePool.length; i++) {
      const slot = this.laneBadgePool[i];
      const lane = lanes[i];
      if (!lane) {
        slot.el.classList.add('hidden');
        continue;
      }

      const pos = this.clampOverlayEdge(lane.screenX * vw, lane.screenY * vh, vw, vh, 98);
      slot.el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      slot.arrow.style.transform = `rotate(${lane.angleDeg.toFixed(1)}deg)`;

      const sortedEnemies = lane.enemies
        .slice()
        .sort((a, b) => Number(b.isBoss) - Number(a.isBoss))
        .slice(0, 3);
      const chipSig = sortedEnemies
        .map((e) => `${e.isBoss ? 'B' : ''}${e.label}×${e.count}`)
        .join('|');
      const key = `${lane.direction}|${lane.hasBoss ? 1 : 0}|${chipSig}`;
      if (key !== slot.lastKey) {
        slot.lastKey = key;
        slot.el.classList.toggle('has-boss', lane.hasBoss);
        slot.dir.textContent = lane.directionLabel;

        for (let c = 0; c < slot.chips.length; c++) {
          const chipEl = slot.chips[c];
          const entry = sortedEnemies[c];
          if (!entry) {
            chipEl.classList.add('hidden');
            continue;
          }
          chipEl.classList.remove('hidden');
          chipEl.classList.toggle('is-boss', entry.isBoss);
          chipEl.textContent = entry.isBoss
            ? `BOSS`
            : `${entry.label}×${entry.count}`;
        }
      }

      slot.el.classList.remove('hidden');
    }
  }

  private renderBuildPreviewHint(snapshot: GameStateSnapshot): void {
    const hint = snapshot.screen === 'playing' ? snapshot.buildPreviewHint : null;
    if (!hint || !hint.visible) {
      this.buildPreviewHintEl.classList.add('hidden');
      return;
    }

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const botLimit = vh <= 760 ? vh - 144 : vh - 168;
    const px = Math.max(92, Math.min(vw - 92, hint.screenX * vw));
    const py = Math.max(76, Math.min(botLimit, hint.screenY * vh - 24));
    this.buildPreviewHintEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;

    const tags = (hint.synergyTags ?? []).slice(0, 4);
    const key = `${hint.towerId}|${hint.valid ? 1 : 0}|${hint.isPowered ? 1 : 0}|${hint.powerLabel}|${tags.join(',')}`;
    if (key !== this.lastBuildHintKey) {
      this.lastBuildHintKey = key;
      const isOverdrive = hint.powerLabel.includes('超载');
      const isGen = hint.powerLabel.includes('发电') || hint.powerLabel.includes('+');
      this.bphPowerEl.textContent = hint.powerLabel;
      this.bphPowerEl.className = 'bph-power mono';
      if (!hint.valid) {
        this.bphPowerEl.classList.add('is-unpowered');
      } else if (isOverdrive) {
        this.bphPowerEl.classList.add('is-overdrive');
      } else if (isGen || hint.isPowered) {
        this.bphPowerEl.classList.add('is-powered');
      } else {
        this.bphPowerEl.classList.add('is-unpowered');
      }

      this.bphTagsEl.classList.toggle('hidden', tags.length === 0);
      for (let i = 0; i < this.bphTagSpans.length; i++) {
        const span = this.bphTagSpans[i];
        const text = tags[i];
        if (!text) {
          span.classList.add('hidden');
          continue;
        }
        span.className = 'bph-tag mono';
        if (text.includes('脆裂')) span.classList.add('is-brittle');
        else if (text.includes('热能')) span.classList.add('is-thermal');
        else if (text.includes('日耀')) span.classList.add('is-solar');
        span.textContent = text;
      }
    }

    this.buildPreviewHintEl.classList.remove('hidden');
  }

  private renderPoiLocators(snapshot: GameStateSnapshot): void {
    const show = snapshot.screen === 'playing' && !snapshot.bossIntro;
    const pois = show ? (snapshot.poiLocators ?? []) : [];
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;

    for (let i = 0; i < this.poiLocatorPool.length; i++) {
      const slot = this.poiLocatorPool[i];
      const poi = pois[i];
      if (!poi) {
        slot.el.classList.add('hidden');
        continue;
      }

      const pos = this.clampOverlayEdge(poi.screenX * vw, poi.screenY * vh, vw, vh, 86);
      slot.el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      slot.arrow.style.transform = `rotate(${poi.angleDeg.toFixed(1)}deg)`;

      const dist = Math.round(poi.distanceMeters);
      const displayName = poi.kind === 'beacon_return' ? poi.name || '回防信标' : poi.name;
      const key = `${poi.id}|${poi.kind}|${displayName}|${dist}|${poi.accentColor}|${poi.urgent ? 1 : 0}`;
      if (key !== slot.lastKey) {
        slot.lastKey = key;
        slot.el.className = `poi-locator-pill kind-${poi.kind}${poi.urgent ? ' is-urgent' : ''}`;
        slot.el.style.setProperty('--poi-accent', poi.accentColor || (poi.kind === 'vault' ? '#c084fc' : '#f59e0b'));
        slot.label.textContent = `${displayName} · ${dist}m`;
      }

      slot.el.classList.remove('hidden');
    }
  }

  private renderFloatingTexts(snapshot: GameStateSnapshot): void {
    const activeIds = new Set<number>();

    for (let i = 0; i < snapshot.floatingTexts.length; i++) {
      const ft = snapshot.floatingTexts[i];
      if (!ft.visible) continue;
      activeIds.add(ft.id);

      let node = this.floatingNodes.get(ft.id);
      const isJuicy =
        ft.scale >= 1.25 ||
        ft.text.includes('!') ||
        ft.text.includes('！') ||
        ft.text.includes('连杀') ||
        ft.text.includes('狂热') ||
        ft.text.includes('完美');
      if (!node) {
        node = document.createElement('div');
        node.className = isJuicy ? 'float-text mono is-juicy' : 'float-text mono';
        node.textContent = ft.text;
        node.style.color = ft.color;
        this.floatingLayerEl.appendChild(node);
        this.floatingNodes.set(ft.id, node);
      }

      const progress = ft.duration > 0 ? Math.min(1, ft.age / ft.duration) : 0;
      const opacity = progress < 0.65 ? 1 : Math.max(0, 1 - (progress - 0.65) / 0.35);
      let popMult = 1;
      if (isJuicy) {
        if (progress < 0.13) {
          popMult = 0.62 + (progress / 0.13) * 0.66;
        } else if (progress < 0.28) {
          popMult = 1.28 - ((progress - 0.13) / 0.15) * 0.28;
        }
      } else if (progress < 0.15) {
        popMult = 0.85 + (progress / 0.15) * 0.22;
      }
      const scale = ft.scale * popMult;
      const vh = window.innerHeight || 720;
      const isToastText = /[\u4e00-\u9fa5]/.test(ft.text) || isJuicy;
      const maxY = isToastText ? Math.max(96, vh - (vh <= 760 ? 150 : 172)) : vh;
      const clampedY = Math.min(ft.screenY, maxY);

      node.style.transform = `translate3d(${ft.screenX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
      node.style.opacity = opacity.toFixed(2);
    }

    for (const [id, node] of this.floatingNodes.entries()) {
      if (!activeIds.has(id)) {
        node.remove();
        this.floatingNodes.delete(id);
      }
    }
  }

  private clearFloatingNodes(): void {
    for (const node of this.floatingNodes.values()) {
      node.remove();
    }
    this.floatingNodes.clear();
  }

  // --------------------------------------------------------------------------
  // Modals: Draft, Pause, Summary
  // --------------------------------------------------------------------------

  private renderDraftModal(snapshot: GameStateSnapshot): void {
    const draft = snapshot.draft;
    if (!draft) return;

    const pickedIndices = draft.pickedIndices ?? [];
    const draftKey = [
      draft.source,
      draft.rerollsRemaining,
      draft.isJackpot ? 1 : 0,
      draft.picksRemaining ?? 1,
      draft.picksTotal ?? 1,
      draft.pityGuaranteed ? 1 : 0,
      pickedIndices.join(','),
      draft.choices.map((c) => c.id).join(','),
      snapshot.ownedUpgrades.map((u) => `${u.id}:${u.stacks}`).join(','),
    ].join('|');
    if (draftKey === this.lastDraftKey) return;
    this.lastDraftKey = draftKey;

    const isJackpot = Boolean(draft.isJackpot);
    const picksTotal = draft.picksTotal ?? (isJackpot ? 2 : 1);
    const picksRemaining = draft.picksRemaining ?? 1;

    this.modalDraft.classList.toggle('is-jackpot', isJackpot);

    if (isJackpot) {
      this.draftJackpotBannerEl.classList.remove('hidden', 'is-pity');
      this.draftJackpotBannerEl.classList.add('is-jackpot');
      this.draftJackpotBannerEl.textContent = `✨ 欧皇时刻 · 本轮 3 选 ${picksTotal}！（剩余可选 ${picksRemaining} 项）`;
    } else if (draft.pityGuaranteed) {
      this.draftJackpotBannerEl.classList.remove('hidden', 'is-jackpot');
      this.draftJackpotBannerEl.classList.add('is-pity');
      this.draftJackpotBannerEl.textContent = '🌟 保底触发 · 必出史诗/传说强卡！';
    } else {
      this.draftJackpotBannerEl.classList.add('hidden');
      this.draftJackpotBannerEl.classList.remove('is-jackpot', 'is-pity');
    }

    const kickerMap: Record<typeof draft.source, string> = {
      level_up: '等级提升',
      relic: '遗物宝箱 · 高稀有度',
      starting_bonus: '开局先遣强化',
      golden_loot: '黄金宝藏虫爆装',
    };

    const titleMap: Record<typeof draft.source, string> = {
      level_up: isJackpot ? '欧皇升级 · 彩金三选二' : '升级强化 · 三选一',
      relic: isJackpot ? '欧皇遗物 · 彩金三选二' : '遗物强化 · 三选一',
      starting_bonus: isJackpot ? '欧皇开局 · 彩金三选二' : '开局强化 · 三选一',
      golden_loot: '黄金宝藏 · 欧皇三选二',
    };

    this.draftKickerEl.textContent = kickerMap[draft.source] ?? '等级提升';
    this.draftTitleEl.textContent = titleMap[draft.source] ?? '升级强化 · 三选一';
    this.draftSubEl.textContent = isJackpot
      ? `彩金降临！本轮可连选 ${picksTotal} 张强化卡 · 凑齐同色 2 张或 4 张解锁大招特效！`
      : '选 1 张卡变强 · 凑齐同色 2 张或 4 张解锁大招特效！';
    const modals = this.modalsMod;
    if (!modals) {
      this.lastDraftKey = '';
      void this.ensureModalsLoaded();
      return;
    }
    this.draftCardsEl.innerHTML = modals.renderDraftCardsHtml(draft, snapshot.ownedUpgrades, snapshot.synergies);
    this.rerollCountEl.textContent = `(${draft.rerollsRemaining})`;
    this.rerollBtn.disabled = draft.rerollsRemaining <= 0 || pickedIndices.length > 0;
  }

  private renderPauseModal(snapshot: GameStateSnapshot): void {
    const modals = this.modalsMod;
    if (!modals) {
      void this.ensureModalsLoaded();
      return;
    }
    const p = snapshot.profile;
    const settingsKey = `${p.graphicsQuality}|${p.audio.muted}|${Math.round(p.audio.masterVolume * 100)}|${Math.round(p.audio.sfxVolume * 100)}|${Math.round(p.audio.musicVolume * 100)}`;
    if (settingsKey !== this.lastPauseSettingsKey && !this.isDraggingSlider) {
      this.lastPauseSettingsKey = settingsKey;
      this.pauseSettingsHost.innerHTML = modals.renderSettingsControls(p);
    }

    const buildKey = `${snapshot.ownedUpgrades.map((u) => `${u.id}:${u.stacks}`).join(',')}|${snapshot.synergies.map((s) => `${s.id}:${s.count}:${s.activeTier}`).join(',')}`;
    if (buildKey !== this.lastPauseBuildKey) {
      this.lastPauseBuildKey = buildKey;
      this.pauseBuildHost.innerHTML = modals.renderBuildSummaryHtml(snapshot.ownedUpgrades, snapshot.synergies);
    }
  }

  private renderSummaryModal(snapshot: GameStateSnapshot): void {
    const metaLevelsSig = JSON.stringify(snapshot.profile.metaLevels ?? {});
    const dmgSourceSig = snapshot.stats.damageBySource
      ? Object.entries(snapshot.stats.damageBySource)
          .map(([k, v]) => `${k}:${Math.round(v?.damage ?? 0)}:${v?.kills ?? 0}`)
          .join(',')
      : '';
    const key = `${snapshot.screen}|${snapshot.waveNumber}|${snapshot.stats.score}|${snapshot.stats.chronoShardsEarned}|${snapshot.profile.chronoShards}|${metaLevelsSig}|${dmgSourceSig}|${snapshot.stats.synergyTriggers ?? 0}|${snapshot.stats.earlyLaunchCount ?? 0}|${snapshot.stats.vaultsOpened ?? 0}|${snapshot.stats.perfectWaves ?? 0}`;
    if (key === this.lastSummaryKey) return;
    const modals = this.modalsMod;
    if (!modals) {
      void this.ensureModalsLoaded();
      return;
    }
    const prevScrollTop =
      this.lastSummaryKey.startsWith(`${snapshot.screen}|`)
        ? (this.summaryPanel.querySelector<HTMLElement>('.summary-body')?.scrollTop ?? 0)
        : 0;
    this.lastSummaryKey = key;
    this.summaryPanel.innerHTML = modals.renderSummaryModalContent(snapshot);
    if (prevScrollTop > 0) {
      const body = this.summaryPanel.querySelector<HTMLElement>('.summary-body');
      if (body) body.scrollTop = prevScrollTop;
    }
  }
}
