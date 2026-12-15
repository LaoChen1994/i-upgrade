// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Rebuilt AAA-Indie 3D Visual Asset Library Facade
// ============================================================================

export type {
  ArkBeaconRig,
  SurvivorRig,
  TowerVisualRig,
  EnemyVisualRig,
  ResourceNodeRig,
  BuildPreviewRig,
} from './rigTypes';

export { createArkBeaconMesh, createSurvivorMesh } from './charactersAndBeacon';
export { createTowerMesh } from './towers';
export { createEnemyMesh } from './enemies';
export {
  createResourceNodeMesh,
  createPickupMesh,
  createBuildPreview,
  createRangeRingMesh,
} from './props';
