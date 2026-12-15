// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Engine <-> UI Decoupled Controller Interface
// ============================================================================

import type { DifficultyId, MetaUpgradeId, TowerId } from '../data';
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
  repairSelectedTower(): boolean;
  sellSelectedTower(): boolean;
  repairBeacon(): boolean;

  // Wave & Combat actions
  launchWaveEarly(): void;
  toggleAutoAim(): void;
  triggerOrbitalStrikeMode(): void;
  triggerOverclockPulse(): void;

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

  dispose(): void;
}
