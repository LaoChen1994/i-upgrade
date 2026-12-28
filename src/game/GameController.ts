// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Engine <-> UI Decoupled Controller Interface
// ============================================================================

import type {
  DifficultyId,
  GearId,
  GearSlot,
  MechId,
  MetaUpgradeId,
  MutatorId,
  TowerId,
  TowerTargetPriority,
  WeaponModeId,
} from '../data';
import type { AudioSettings, GameStateSnapshot, GraphicsQuality } from './types';

export type SnapshotListener = (snapshot: GameStateSnapshot) => void;

export interface IGameController {
  subscribe(listener: SnapshotListener): () => void;
  getSnapshot(): GameStateSnapshot;

  // Run lifecycle
  startRun(difficulty: DifficultyId): void;
  continueEndless(): void;
  restartRun(): void;
  returnToTitle(): void;
  togglePause(): void;
  setPaused(paused: boolean): void;

  // Building & Tower management
  selectBuildTower(towerId: TowerId | null): void;
  cancelBuildOrSelection(): void;
  upgradeSelectedTower(): boolean;
  upgradeAllSameTypeTowers(): number;
  setUpgradeRangePreview(active: boolean): void;
  repairSelectedTower(): boolean;
  repairAllTowers(): boolean;
  sellSelectedTower(): boolean;
  setSelectedTowerPriority(priority: TowerTargetPriority): void;
  repairBeacon(): boolean;

  // Wave & Combat actions
  launchWaveEarly(): void;
  toggleAutoAim(): void;
  setWeaponMode(mode: WeaponModeId): void;
  cycleWeaponMode(): void;
  triggerDashAction(): void;
  triggerOrbitalStrikeMode(): void;
  triggerOverclockPulse(): void;
  triggerSuperweapon(): boolean;
  skipBossIntro(): void;
  setTouchMoveVector(dx: number, dz: number): void;
  adjustCameraZoom(delta: number): void;

  // Roguelike Draft
  pickDraftCard(index: number): boolean;
  rerollDraft(): boolean;

  // Narrative & Meta & Settings
  dismissTransmission(): void;
  purchaseMetaUpgrade(id: MetaUpgradeId): boolean;
  refundAllMetaUpgrades(): void;
  setGraphicsQuality(q: GraphicsQuality): void;
  setAudioSettings(partial: Partial<AudioSettings>): void;
  dismissTutorial(): void;

  // Mechs & Equipment Armory (V5 & V6)
  selectMech(id: MechId): void;
  equipGear(id: GearId): void;
  unequipGearSlot(slot: GearSlot): void;
  upgradeEquipment(id: GearId): boolean;
  setArmoryPreview(active: boolean): void;
  setArmoryPreviewEvoTier(tier: 0 | 1 | 2 | 3): void;
  rotateArmoryPreview(deltaYaw: number): void;
  equipToastGear(): void;

  // V8: Tactical Mutators, Daily Trial, Loadout Presets, Quick Blueprint & Save Backup
  toggleMutator(id: MutatorId): void;
  clearMutators(): void;
  startDailyTrial(): void;
  saveLoadoutPreset(slot: 0 | 1 | 2): void;
  applyLoadoutPreset(slot: 0 | 1 | 2): boolean;
  autoEquipBestGear(): number;
  deployQuickBlueprint(): number;
  exportSaveCode(): string;
  importSaveCode(code: string): { ok: boolean; reason?: string };

  dispose(): void;
}
