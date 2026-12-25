// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Live Tactical Radar Minimap Canvas Renderer (Zero Per-Frame DOM Allocation)
// ============================================================================

import { GAME_CONSTANTS, WORLD_RELAYS, WORLD_VAULTS, type SpawnDirection } from '../data';
import type { GameStateSnapshot } from '../game/types';

const DIRECTION_ANGLES: Record<SpawnDirection, number> = {
  north: -Math.PI / 2,
  south: Math.PI / 2,
  east: 0,
  west: Math.PI,
  northeast: -Math.PI / 4,
  northwest: (-3 * Math.PI) / 4,
  southeast: Math.PI / 4,
  southwest: (3 * Math.PI) / 4,
};

export class MinimapRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private cssSize = 156;
  private dpr = 1;
  private sweepAngle = 0;
  private lastDrawMs = 0;
  private lastPlayerX: number | null = null;
  private lastPlayerZ: number | null = null;
  private playerHeading = -Math.PI / 2;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.syncResolution();
  }

  public syncResolution(): void {
    const rect = this.canvas.getBoundingClientRect();
    const nextSize = rect.width > 32 ? Math.round(rect.width) : 156;
    const nextDpr = Math.min(2, window.devicePixelRatio || 1);

    if (
      nextSize !== this.cssSize ||
      nextDpr !== this.dpr ||
      this.canvas.width !== Math.round(nextSize * nextDpr)
    ) {
      this.cssSize = nextSize;
      this.dpr = nextDpr;
      this.canvas.width = Math.round(nextSize * nextDpr);
      this.canvas.height = Math.round(nextSize * nextDpr);
    }
  }

  public render(snapshot: GameStateSnapshot): void {
    if (!this.ctx) return;
    this.syncResolution();

    const now = performance.now();
    const dt = this.lastDrawMs > 0 ? Math.min(0.1, (now - this.lastDrawMs) / 1000) : 0.016;
    this.lastDrawMs = now;
    this.sweepAngle = (this.sweepAngle + dt * 1.15) % (Math.PI * 2);

    const ctx = this.ctx;
    const size = this.cssSize;
    const half = size / 2;
    const arenaHalf = GAME_CONSTANTS.arenaHalfSize;
    const scale = (half - 7) / arenaHalf;
    const isNight = snapshot.phase === 'night';

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, size, size);

    // 1. Clean matte dark slate tactical canvas (zero noisy rainbow quadrant tint)
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, size, size);

    // Subtle radar sweep wedge (alpha 0.06 day / 0.07 night)
    ctx.save();
    ctx.translate(half, half);
    const sweepR = half - 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, sweepR, this.sweepAngle - 0.5, this.sweepAngle);
    ctx.closePath();
    ctx.fillStyle = isNight ? 'rgba(255, 59, 92, 0.07)' : 'rgba(56, 189, 248, 0.06)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(this.sweepAngle) * sweepR, Math.sin(this.sweepAngle) * sweepR);
    ctx.strokeStyle = isNight ? 'rgba(255, 59, 92, 0.34)' : 'rgba(125, 211, 252, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Subtle 4-sector hairline crosshairs
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(half, 10);
    ctx.lineTo(half, half - 8);
    ctx.moveTo(half, half + 8);
    ctx.lineTo(half, size - 10);
    ctx.moveTo(10, half);
    ctx.lineTo(half - 8, half);
    ctx.moveTo(half + 8, half);
    ctx.lineTo(size - 10, half);
    ctx.stroke();

    // ONE crisp Outpost Dawn safe-zone ring with subtle fill
    const plateauR = GAME_CONSTANTS.beaconPlateauRadius * scale;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.beginPath();
    ctx.arc(half, half, plateauR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(half, half, plateauR, 0, Math.PI * 2);
    ctx.stroke();

    // ONE clean outer tactical boundary ring
    const outerR = half - 6;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, outerR, 0, Math.PI * 2);
    ctx.stroke();

    // Incoming spawn-direction warning arcs on the outer rim (crimson night / crisp amber day + inward chevrons)
    const pulse = 0.55 + 0.45 * Math.sin(now * 0.006);
    if (snapshot.spawnDirections.length > 0) {
      ctx.save();
      ctx.strokeStyle = isNight
        ? `rgba(255, 59, 92, ${0.68 + 0.32 * pulse})`
        : `rgba(245, 158, 11, ${0.76 + 0.24 * pulse})`;
      ctx.lineWidth = isNight ? 3 : 3.6;
      ctx.lineCap = 'round';
      for (const dir of snapshot.spawnDirections) {
        const ang = DIRECTION_ANGLES[dir];
        ctx.beginPath();
        ctx.arc(half, half, half - 3.5, ang - (isNight ? 0.25 : 0.3), ang + (isNight ? 0.25 : 0.3));
        ctx.stroke();

        // Day-phase inward directional chevron reinforcing 3D Thronefall wave lane badges
        if (!isNight) {
          const tipR = half - 11.5 - pulse * 1.4;
          const baseR = half - 6.2 - pulse * 1.4;
          ctx.fillStyle = `rgba(253, 224, 71, ${0.78 + 0.22 * pulse})`;
          ctx.strokeStyle = '#05080f';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(half + Math.cos(ang) * tipR, half + Math.sin(ang) * tipR);
          ctx.lineTo(half + Math.cos(ang - 0.09) * baseR, half + Math.sin(ang - 0.09) * baseR);
          ctx.lineTo(half + Math.cos(ang + 0.09) * baseR, half + Math.sin(ang + 0.09) * baseR);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = `rgba(245, 158, 11, ${0.76 + 0.24 * pulse})`;
          ctx.lineWidth = 3.6;
        }
      }
      ctx.restore();
    }

    const toX = (wx: number): number => Math.max(5, Math.min(size - 5, half + wx * scale));
    const toY = (wz: number): number => Math.max(5, Math.min(size - 5, half + wz * scale));

    // =========================================================================
    // STRICT 5-PASS VISUAL HIERARCHY (ZERO DOT CONFETTI)
    // =========================================================================

    // Pass 1: Minor Resources (scrap, crystal)
    // SKIP completely during Night combat so threats pop with 100% clarity.
    // Ultra-subtle muted terrain markers during Day only.
    if (!isNight) {
      ctx.save();
      ctx.globalAlpha = 0.34;
      for (let i = 0; i < snapshot.blips.length; i++) {
        const b = snapshot.blips[i];
        if (b.kind === 'scrap') {
          ctx.fillStyle = '#d97706';
          ctx.fillRect(toX(b.x) - 0.75, toY(b.z) - 0.75, 1.5, 1.5);
        } else if (b.kind === 'crystal') {
          const x = toX(b.x);
          const y = toY(b.z);
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(x, y - 1.5);
          ctx.lineTo(x + 1.5, y);
          ctx.lineTo(x, y + 1.5);
          ctx.lineTo(x - 1.5, y);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Pass 2: Strategic POIs (relic, field_log, relay)
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'relic' || b.kind === 'field_log') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.save();
        ctx.globalAlpha = isNight ? 0.45 : 0.92;
        ctx.strokeStyle = '#05080f';
        ctx.lineWidth = 1.1;
        if (b.kind === 'relic') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(x, y - 2.6);
          ctx.lineTo(x + 2.6, y);
          ctx.lineTo(x, y + 2.6);
          ctx.lineTo(x - 2.6, y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = '#2dd4bf';
          ctx.fillRect(x - 2.1, y - 2.1, 4.2, 4.2);
          ctx.strokeRect(x - 2.1, y - 2.1, 4.2, 4.2);
        }
        ctx.restore();
      } else if (b.kind === 'relay') {
        const x = toX(b.x);
        const y = toY(b.z);
        let isCaptured = false;
        for (let r = 0; r < WORLD_RELAYS.length; r++) {
          const relayCfg = WORLD_RELAYS[r];
          const dx = b.x - relayCfg.worldPos[0];
          const dz = b.z - relayCfg.worldPos[1];
          if (dx * dx + dz * dz <= 36) {
            isCaptured = snapshot.capturedRelayIds.includes(relayCfg.id);
            break;
          }
        }
        const color = isCaptured ? '#22d3ee' : '#f59e0b';
        const hexR = 5.0;

        ctx.save();
        // Dark-outlined hollow hex-tower emblem
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI) / 3 - Math.PI / 6;
          const px = x + Math.cos(ang) * hexR;
          const py = y + Math.sin(ang) * hexR;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(7, 11, 18, 0.88)';
        ctx.fill();
        ctx.strokeStyle = '#05080f';
        ctx.lineWidth = 3.0;
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Single clean center dot
        ctx.fillStyle = isCaptured ? '#ecfeff' : '#fef3c7';
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Pass 2b: Ancient Star-Vault Monoliths (crisp violet/gold diamond icon for sealed vaults)
    const openedVaultIds = snapshot.openedVaultIds ?? [];
    for (let v = 0; v < WORLD_VAULTS.length; v++) {
      const vault = WORLD_VAULTS[v];
      if (openedVaultIds.includes(vault.id)) continue;
      const x = toX(vault.worldPos[0]);
      const y = toY(vault.worldPos[1]);
      const dR = isNight ? 3.8 : 4.8;
      ctx.save();
      ctx.globalAlpha = isNight ? 0.5 : 0.96;

      if (!isNight) {
        ctx.strokeStyle = vault.accentColor === '#facc15'
          ? `rgba(250, 204, 21, ${0.38 + 0.36 * pulse})`
          : `rgba(192, 132, 252, ${0.42 + 0.36 * pulse})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, dR + 2.1 + pulse * 1.4, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(x, y - dR);
      ctx.lineTo(x + dR, y);
      ctx.lineTo(x, y + dR);
      ctx.lineTo(x - dR, y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(7, 11, 18, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#05080f';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = vault.accentColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = vault.accentColor;
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pass 3: Outpost Dawn Defense Perimeter (drone, tower, beacon)
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'drone') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (b.kind === 'tower') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = b.color || '#38bdf8';
        ctx.strokeStyle = '#04070d';
        ctx.lineWidth = 1.1;
        ctx.fillRect(x - 1.9, y - 1.9, 3.8, 3.8);
        ctx.strokeRect(x - 1.9, y - 1.9, 3.8, 3.8);
      } else if (b.kind === 'beacon') {
        const x = toX(b.x);
        const y = toY(b.z);
        const octR = 5.5;
        ctx.save();
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4 + Math.PI / 8;
          const px = x + Math.cos(ang) * octR;
          const py = y + Math.sin(ang) * octR;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#04070d';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Crisp white center core dot
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Pass 4: Combat Threats (enemy, boss, golden_loot)
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'enemy') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = '#ff3b5c';
        ctx.strokeStyle = '#05080f';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (b.kind === 'boss') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.save();
        // Single crisp pulsing outer warning ring
        ctx.strokeStyle = `rgba(255, 59, 92, ${0.52 + 0.45 * pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, 7.6 + pulse * 2.2, 0, Math.PI * 2);
        ctx.stroke();

        // Large crimson-gold omega diamond (6px)
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x + 6, y);
        ctx.lineTo(x, y + 6);
        ctx.lineTo(x - 6, y);
        ctx.closePath();
        ctx.fillStyle = '#ff2a55';
        ctx.fill();
        ctx.strokeStyle = '#05080f';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Gold inner bezel
        ctx.beginPath();
        ctx.moveTo(x, y - 4.1);
        ctx.lineTo(x + 4.1, y);
        ctx.lineTo(x, y + 4.1);
        ctx.lineTo(x - 4.1, y);
        ctx.closePath();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Bright #fef08a core
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Pass 4b: Golden Loot Scarab (Gleaming gold 4-point star)
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'golden_loot') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.save();
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.42 + 0.42 * pulse})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, 6.4 + pulse * 1.8, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        const outerStar = 5.5;
        const innerStar = 2.0;
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4 - Math.PI / 2;
          const r = k % 2 === 0 ? outerStar : innerStar;
          const px = x + Math.cos(ang) * r;
          const py = y + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.strokeStyle = '#05080f';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Pass 5: Player Mech (Topmost! Unmistakable bright white-cyan directional chevron)
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'player') {
        if (this.lastPlayerX !== null && this.lastPlayerZ !== null) {
          const dx = b.x - this.lastPlayerX;
          const dz = b.z - this.lastPlayerZ;
          if (dx * dx + dz * dz > 0.0025) {
            this.playerHeading = Math.atan2(dz, dx);
          }
        }
        this.lastPlayerX = b.x;
        this.lastPlayerZ = b.z;

        const x = toX(b.x);
        const y = toY(b.z);

        ctx.save();
        // Crisp cyan outer halo
        ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
        ctx.beginPath();
        ctx.arc(x, y, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Directional arrowhead / chevron (5.5px) with thick #040812 outline
        ctx.translate(x, y);
        ctx.rotate(this.playerHeading);
        ctx.beginPath();
        ctx.moveTo(5.6, 0);
        ctx.lineTo(-4.4, 4.1);
        ctx.lineTo(-2.2, 0);
        ctx.lineTo(-4.4, -4.1);
        ctx.closePath();
        ctx.strokeStyle = '#040812';
        ctx.lineWidth = 2.2;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.fill();
        ctx.restore();
      }
    }

    // Subtle corner brackets
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.lineWidth = 1.1;
    const bLen = 7;
    const pad = 3;
    ctx.beginPath();
    ctx.moveTo(pad, pad + bLen);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + bLen, pad);
    ctx.moveTo(size - pad - bLen, pad);
    ctx.lineTo(size - pad, pad);
    ctx.lineTo(size - pad, pad + bLen);
    ctx.moveTo(pad, size - pad - bLen);
    ctx.lineTo(pad, size - pad);
    ctx.lineTo(pad + bLen, size - pad);
    ctx.moveTo(size - pad - bLen, size - pad);
    ctx.lineTo(size - pad, size - pad);
    ctx.lineTo(size - pad, size - pad - bLen);
    ctx.stroke();

    // Subtle cardinal bearings (N/S/E/W)
    ctx.fillStyle = 'rgba(148, 163, 184, 0.56)';
    ctx.font = '800 8px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('N', half, 3);
    ctx.textBaseline = 'bottom';
    ctx.fillText('S', half, size - 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('W', 4, half);
    ctx.textAlign = 'right';
    ctx.fillText('E', size - 4, half);

    ctx.restore();
  }
}
