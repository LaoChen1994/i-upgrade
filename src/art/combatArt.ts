// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Lazy-Loaded Combat 3D Art Chunk (Enemies, Props, Relays, Vaults, Drones, Weather)
// Excluded from Initial Title Bundle; Preloaded on Idle after First Frame.
// ============================================================================

export { createEnemyMesh } from './enemies';
export { createResourceNodeMesh, createPickupMesh, createBuildPreview } from './props';
export {
  createWorldRelayMesh,
  createAutonomousDroneMesh,
  WastelandWeatherSystem,
  createWorldVaultMesh,
} from './dysonCombat';
