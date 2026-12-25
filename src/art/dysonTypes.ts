// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// V4 Dyson Megastructure, SkyDome, Power Grid, Drone & Weather Contracts
// ============================================================================

import type * as THREE from 'three';

export type WeatherState = 'clear' | 'dust_wind' | 'ion_storm' | 'crimson_eclipse';

export interface OrbitalArkRingRig {
  group: THREE.Group;
  update(time: number, dt: number, progressPct: number, nightFactor: number): void;
  dispose(): void;
}

export interface CosmicSkyDomeRig {
  mesh: THREE.Mesh;
  update(time: number, nightFactor: number, isBoss: boolean, weatherState: WeatherState): void;
  dispose(): void;
}

export interface WorldRelayRig {
  group: THREE.Group;
  update(time: number, dt: number, captureProgress: number, captured: boolean): void;
  getBeamAnchor(): THREE.Vector3;
  aimTurret?(yaw: number): void;
  triggerFireRecoil?(): void;
}

export type WorldVaultState = 'sealed' | 'awakened' | 'opened';

export interface WorldVaultRig {
  group: THREE.Group;
  update(time: number, dt: number, state: WorldVaultState, activationProgress: number): void;
  dispose(): void;
}

export interface AutonomousDroneRig {
  group: THREE.Group;
  update(time: number, dt: number, working: boolean): void;
}

export interface PowerLinkEndpoint {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  isRelay?: boolean;
  tintHex?: string;
}

export interface SynergyLinkEndpoint {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  kind: 'solar' | 'brittle' | 'thermal' | 'power_preview' | 'unpowered_preview';
}

export interface IPowerGridVisuals {
  group: THREE.Group;
  rebuildLinks(links: readonly PowerLinkEndpoint[]): void;
  update(time: number, dt: number, efficiency: number, overdrive: boolean): void;
  dispose(): void;
}

export interface IOrbitalRocketSystem {
  group: THREE.Group;
  launchFrom(x: number, y: number, z: number, colorHex?: string): void;
  update(dt: number): void;
  dispose(): void;
}

export interface IWastelandWeatherSystem {
  group: THREE.Group;
  update(dt: number, time: number, weatherState: WeatherState, centerX: number, centerZ: number): void;
  dispose(): void;
}
