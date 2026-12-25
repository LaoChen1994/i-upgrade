// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Internal Runtime Entity Contracts & QA Debug Hook Types
// ============================================================================

import type * as THREE from 'three';
import type {
  BossSpecialAttack,
  EliteAffixId,
  EnemyId,
  FieldLogEntry,
  SpawnDirection,
  TowerId,
  TowerTargetPriority,
  WeaponModeId,
  WorldRelayConfig,
  WorldVaultConfig,
} from '../data';
import type {
  EnemyVisualRig,
  ResourceNodeRig,
  TowerVisualRig,
} from '../art';
import type {
  AutonomousDroneRig,
  WorldRelayRig,
  WorldVaultRig,
  WorldVaultState,
} from '../art/dysonTypes';
import type { GameStateSnapshot } from './types';

export interface TowerEntity {
  uid: number;
  towerId: TowerId;
  level: 1 | 2 | 3;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  investedScrap: number;
  investedCrystal: number;
  aimYaw: number;
  fireCooldown: number;
  recoil: number;
  hitFlash: number;
  overclockTimer: number;
  auraFireRateBonus: number;
  lastDamagedTime: number;
  combatIncomeTimer: number;
  kills: number;
  totalDamage: number;
  pulseCount: number;
  targetPriority: TowerTargetPriority;
  isPowered: boolean;
  synergyTriggers: number;
  spawnAnimTimer?: number;
  rig: TowerVisualRig;
}

export interface BossActiveSkill {
  skill: BossSpecialAttack;
  timer: number;
  phase: 'windup' | 'active';
  targetX: number;
  targetZ: number;
  barrageSpots: Array<{ x: number; z: number }>;
  beamStartAngle: number;
  beamTickAccum: number;
  chargeDirX: number;
  chargeDirZ: number;
  chargeHitUids: Set<number>;
  chargeHitPlayer: boolean;
}

export interface EnemyEntity {
  uid: number;
  enemyId: EnemyId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  armor: number;
  speed: number;
  damage: number;
  attackTimer: number;
  hitFlash: number;
  // Status effects
  chillTimer: number;
  chillStrength: number;
  brittleTimer: number;
  freezeTimer: number;
  stunTimer: number;
  burnTimer: number;
  burnDps: number;
  burnStacks: number;
  tempArmorShred: number;
  tempArmorShredTimer: number;
  // Archetype timers
  blinkTimer: number;
  spawnTimer: number;
  spawnedCount: number;
  // Guardian state (Living Wasteland)
  isGuardian?: boolean;
  guardianHomeX?: number;
  guardianHomeZ?: number;
  guardianAggro?: boolean;
  // Elite variant state (V7)
  eliteAffix?: EliteAffixId;
  eliteHaloMesh?: THREE.Mesh;
  // Ancient Star-Vault Warden tag (V8)
  vaultId?: string;
  // V12.1 Golden Loot Scarab / Drone timed treasure hunt
  isGoldenLoot?: boolean;
  goldenEscapeTimer?: number;
  goldenEscapeDuration?: number;
  goldenWaypoints?: Array<{ x: number; z: number }>;
  goldenWaypointIdx?: number;
  // Boss state
  phase2Triggered?: boolean;
  skillCooldowns: Record<string, number>;
  activeSkill: BossActiveSkill | null;
  rig: EnemyVisualRig;
}

export interface ProjectileEntity {
  uid: number;
  owner: 'player' | 'tower' | 'enemy';
  sourceTowerUid?: number;
  kind: 'bullet' | 'mortar' | 'acid' | 'void_orb';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  flightTime: number;
  flightDuration: number;
  damage: number;
  isCrit: boolean;
  splashRadius: number;
  pierceRemaining: number;
  hitEnemyIds: Set<number>;
  applyChill: boolean;
  applyBurnDps: number;
  applyBurnDuration: number;
  applyArmorShred: number;
  armorIgnore?: number;
  knockback?: number;
  triggerChainChance: number;
  triggerSkyBolt: boolean;
  age: number;
  maxAge: number;
  mesh: THREE.Object3D;
}

export interface ResourceNodeEntity {
  uid: number;
  kind: 'scrap' | 'crystal' | 'relic' | 'field_log';
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  scrapAmount: number;
  crystalAmount: number;
  fieldLog?: FieldLogEntry;
  rig: ResourceNodeRig;
}

export interface PickupEntity {
  uid: number;
  kind: 'scrap' | 'crystal' | 'xp' | 'heal';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  amount: number;
  age: number;
  magnetized: boolean;
  mesh: THREE.Group;
}

export interface PendingOrbitalStrike {
  x: number;
  z: number;
  radius: number;
  damage: number;
  timer: number;
  vortexPull: boolean;
  spawnClusters: boolean;
  echoCluster?: boolean;
  echoSingularity?: boolean;
}

export interface PendingTitanAftershock {
  x: number;
  z: number;
  radius: number;
  damage: number;
  burnDps: number;
  timer: number;
}

export interface NapalmZone {
  x: number;
  z: number;
  radius: number;
  dps: number;
  timer: number;
  tickAccum: number;
  pullStrength?: number;
  accentColor?: string;
  mesh: THREE.Mesh;
}

export interface ActiveSpawnGroup {
  enemyId: EnemyId;
  remaining: number;
  delay: number;
  interval: number;
  timer: number;
  direction: SpawnDirection;
  eliteScale: number;
}

export interface WorldRelayEntity {
  config: WorldRelayConfig;
  x: number;
  z: number;
  captureProgress: number;
  captured: boolean;
  fireCooldown: number;
  rig: WorldRelayRig;
}

export interface WorldVaultEntity {
  config: WorldVaultConfig;
  rig: WorldVaultRig;
  state: WorldVaultState;
  activationProgress: number;
  wardenUids: number[];
}

export interface AutonomousDroneEntity {
  uid: number;
  role: 'builder' | 'interceptor';
  ownerTowerUid: number | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  orbitAngle: number;
  fireCooldown: number;
  weldTimer: number;
  weldTargetX: number;
  weldTargetY: number;
  weldTargetZ: number;
  weldBeamAccum: number;
  working: boolean;
  rig: AutonomousDroneRig;
}

export interface PendingRocketSalvo {
  timer: number;
  x: number;
  y: number;
  z: number;
  color: string;
}

export interface GameDebugHook {
  getSnapshot(): GameStateSnapshot;
  getCameraInfo(): {
    position: { x: number; y: number; z: number };
    zoomHeight: number;
    playerPos: { x: number; z: number };
  };
  getEntityCounts(): {
    towers: number;
    enemies: number;
    projectiles: number;
    resourceNodes: number;
    pickups: number;
    floatingTexts: number;
  };
  grantResources(scrap: number, crystal: number): void;
  grantXp(amount: number): void;
  placeTowerAt(towerId: TowerId, x: number, z: number): boolean;
  launchWaveNow(): void;
  killAllEnemies(): void;
  spawnBoss(enemyId: 'rift_behemoth' | 'overlord_leviathan' | 'void_sovereign'): void;
  grantChronoShards?(amount: number): void;
  damageBeacon(amount: number): void;
  movePlayerTo(x: number, z: number): void;
  captureRelay(relayId: string): boolean;
  setWeaponMode(mode: WeaponModeId): void;
  projectToScreen?(x: number, y: number, z: number): { sx: number; sy: number; visible: boolean };
  grantAllGear?(): void;
  setPlayerLevel?(level: number): void;
  triggerGearDrop?(waveNumber: number): void;
  triggerVictoryTest?(): void;
  chargeSuperweapon?(): void;
  spawnElite?(affix?: EliteAffixId): void;
  awakenVault?(vaultId?: string): boolean;
  testWave10ChainKill?(): { enemiesAfter: number; screen: string };
  triggerFeverTest?(): void;
  spawnGoldenLootTest?(): void;
  triggerJackpotDraftTest?(): void;
  getRenderStats?(): {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    isSoftwareGpu: boolean;
  };
}

declare global {
  interface Window {
    __GAME_DEBUG__?: GameDebugHook;
  }
}
