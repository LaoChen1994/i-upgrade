// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Live Tactical Radar Minimap Canvas Renderer (Zero Per-Frame DOM Allocation)
// ============================================================================

import { GAME_CONSTANTS, WORLD_RELAYS, type SpawnDirection } from '../data';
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
  private cssSize = 148;
  private dpr = 1;
  private sweepAngle = 0;
  private lastDrawMs = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.syncResolution();
  }

  public syncResolution(): void {
    const rect = this.canvas.getBoundingClientRect();
    const nextSize = rect.width > 32 ? Math.round(rect.width) : 148;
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

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, size, size);

    // Base radar background
    ctx.fillStyle = '#070c14';
    ctx.fillRect(0, 0, size, size);

    // 4 Biome quadrant fills (+X=East, -X=West, -Z=North(up), +Z=South(down))
    // NW: Ashen Flats (Amber tint)
    ctx.fillStyle = 'rgba(251, 146, 60, 0.11)';
    ctx.fillRect(0, 0, half, half);
    // NE: Crystal Crater (Cyan tint)
    ctx.fillStyle = 'rgba(34, 211, 238, 0.11)';
    ctx.fillRect(half, 0, half, half);
    // SW: Sunken Relay (Sky Blue tint)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.fillRect(0, half, half, half);
    // SE: Obsidian Rift (Crimson tint)
    ctx.fillStyle = 'rgba(239, 68, 68, 0.13)';
    ctx.fillRect(half, half, half, half);

    // Subtle radar sweep cone
    ctx.save();
    ctx.translate(half, half);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, half * 1.2, this.sweepAngle - 0.42, this.sweepAngle);
    ctx.closePath();
    ctx.fillStyle =
      snapshot.phase === 'night'
        ? 'rgba(239, 68, 68, 0.07)'
        : 'rgba(56, 189, 248, 0.08)';
    ctx.fill();
    ctx.restore();

    // Quadrant crosshairs
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(half, 3);
    ctx.lineTo(half, size - 3);
    ctx.moveTo(3, half);
    ctx.lineTo(size - 3, half);
    ctx.stroke();

    // Concentric range rings (Beacon Plateau + Outer Sector)
    const plateauR = GAME_CONSTANTS.beaconPlateauRadius * scale;
    const outerR = arenaHalf * 0.72 * scale;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.arc(half, half, plateauR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(half, half, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Incoming spawn direction threat arcs on radar rim
    const pulse = 0.55 + 0.45 * Math.sin(now * 0.006);
    if (snapshot.spawnDirections.length > 0) {
      const arcColor =
        snapshot.phase === 'night'
          ? `rgba(239, 68, 68, ${0.5 + 0.4 * pulse})`
          : `rgba(245, 158, 11, ${0.4 + 0.35 * pulse})`;
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = 2.5;
      for (const dir of snapshot.spawnDirections) {
        const ang = DIRECTION_ANGLES[dir];
        ctx.beginPath();
        ctx.arc(half, half, half - 4, ang - 0.24, ang + 0.24);
        ctx.stroke();
      }
    }

    const toX = (wx: number): number => Math.max(4, Math.min(size - 4, half + wx * scale));
    const toY = (wz: number): number => Math.max(4, Math.min(size - 4, half + wz * scale));

    // Layered blip rendering so important units stay legible on top
    // Pass 1: Resources
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'scrap') {
        ctx.fillStyle = b.color || '#f59e0b';
        ctx.fillRect(toX(b.x) - 1.3, toY(b.z) - 1.3, 2.6, 2.6);
      } else if (b.kind === 'crystal') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = b.color || '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(x, y - 2.2);
        ctx.lineTo(x + 2, y);
        ctx.lineTo(x, y + 2.2);
        ctx.lineTo(x - 2, y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Pass 2: Relics, Field Logs & World Energy Relays (pulsing POIs)
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'relic' || b.kind === 'field_log') {
        const x = toX(b.x);
        const y = toY(b.z);
        const color = b.kind === 'relic' ? '#facc15' : '#2dd4bf';
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35 + 0.45 * pulse;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, 3.6 + pulse * 1.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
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
        const color = b.color || (isCaptured ? '#22d3ee' : '#f59e0b');
        const outerR = 4.6 + pulse * 2.2;

        // Pulsing outer hexagonal beacon halo
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = isCaptured ? 0.5 + 0.42 * pulse : 0.45 + 0.5 * pulse;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI) / 3 - Math.PI / 6;
          const px = x + Math.cos(ang) * outerR;
          const py = y + Math.sin(ang) * outerR;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        // Prominent diamond/hex core
        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y - 3.6);
        ctx.lineTo(x + 3.4, y);
        ctx.lineTo(x, y + 3.6);
        ctx.lineTo(x - 3.4, y);
        ctx.closePath();
        ctx.fill();

        // Crisp center spark
        ctx.fillStyle = isCaptured ? '#ecfeff' : '#fef3c7';
        ctx.beginPath();
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Pass 3: Towers, Autonomous Drones & Beacon
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'tower') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = b.color || '#38bdf8';
        ctx.fillRect(x - 2, y - 2, 4, 4);
      } else if (b.kind === 'drone') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = 'rgba(45, 212, 191, 0.34)';
        ctx.beginPath();
        ctx.arc(x, y, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.color || '#2dd4bf';
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'beacon') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x + 4, y);
        ctx.lineTo(x, y + 4);
        ctx.lineTo(x - 4, y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Pass 4: Enemies & Bosses
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'enemy') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = b.color || '#ef4444';
        ctx.beginPath();
        ctx.arc(x, y, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'boss') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.45 + 0.5 * pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, 6 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff2a55';
        ctx.beginPath();
        ctx.moveTo(x, y - 4.5);
        ctx.lineTo(x + 4.5, y);
        ctx.lineTo(x, y + 4.5);
        ctx.lineTo(x - 4.5, y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Pass 5: Player (Echo-7) on top
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'player') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(x, y, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Cardinal labels (N/S/E/W)
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('N', half, 4);
    ctx.textBaseline = 'bottom';
    ctx.fillText('S', half, size - 3);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('W', 5, half);
    ctx.textAlign = 'right';
    ctx.fillText('E', size - 5, half);

    ctx.restore();
  }
}
