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

    // Base obsidian radar background
    ctx.fillStyle = '#050912';
    ctx.fillRect(0, 0, size, size);

    // 4 Biome quadrant fills (+X=East, -X=West, -Z=North(up), +Z=South(down))
    // NW: Ashen Flats (Amber tint)
    ctx.fillStyle = 'rgba(251, 146, 60, 0.08)';
    ctx.fillRect(0, 0, half, half);
    // NE: Crystal Crater (Cyan tint)
    ctx.fillStyle = 'rgba(34, 211, 238, 0.09)';
    ctx.fillRect(half, 0, half, half);
    // SW: Sunken Relay (Sky Blue tint)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.07)';
    ctx.fillRect(0, half, half, half);
    // SE: Obsidian Rift (Crimson tint)
    ctx.fillStyle = 'rgba(239, 68, 68, 0.1)';
    ctx.fillRect(half, half, half, half);

    // Subtle radar sweep cone + bright leading scanline
    const isNight = snapshot.phase === 'night';
    ctx.save();
    ctx.translate(half, half);
    const sweepR = half * 1.15;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, sweepR, this.sweepAngle - 0.52, this.sweepAngle);
    ctx.closePath();
    ctx.fillStyle = isNight ? 'rgba(239, 68, 68, 0.1)' : 'rgba(56, 189, 248, 0.11)';
    ctx.fill();

    // Bright leading edge laser
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(this.sweepAngle) * (half - 4), Math.sin(this.sweepAngle) * (half - 4));
    ctx.strokeStyle = isNight ? 'rgba(248, 113, 113, 0.55)' : 'rgba(125, 211, 252, 0.6)';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();

    // Diagonal 45-deg bearing lines (ultra-subtle military radar)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(8, 8);
    ctx.lineTo(size - 8, size - 8);
    ctx.moveTo(size - 8, 8);
    ctx.lineTo(8, size - 8);
    ctx.stroke();

    // Quadrant crosshairs with center gap
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(half, 12);
    ctx.lineTo(half, half - 7);
    ctx.moveTo(half, half + 7);
    ctx.lineTo(half, size - 12);
    ctx.moveTo(12, half);
    ctx.lineTo(half - 7, half);
    ctx.moveTo(half + 7, half);
    ctx.lineTo(size - 12, half);
    ctx.stroke();

    // Concentric range rings (Beacon Plateau + Mid Ring + Outer Rim)
    const plateauR = GAME_CONSTANTS.beaconPlateauRadius * scale;
    const midR = arenaHalf * 0.48 * scale;
    const outerR = arenaHalf * 0.82 * scale;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.beginPath();
    ctx.arc(half, half, plateauR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.arc(half, half, midR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(half, half, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 12 precision degree ticks along outer radar ring
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
    ctx.lineWidth = 1;
    for (let t = 0; t < 12; t++) {
      const a = (t * Math.PI) / 6;
      const r0 = outerR - 2.5;
      const r1 = outerR + 2.5;
      ctx.beginPath();
      ctx.moveTo(half + Math.cos(a) * r0, half + Math.sin(a) * r0);
      ctx.lineTo(half + Math.cos(a) * r1, half + Math.sin(a) * r1);
      ctx.stroke();
    }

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

    // Pass 4: Enemies & Bosses (High-contrast glowing blips)
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'enemy') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.color || '#ff4757';
        ctx.beginPath();
        ctx.arc(x, y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'boss') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.45 + 0.5 * pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, 6.2 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff2a55';
        ctx.beginPath();
        ctx.moveTo(x, y - 4.8);
        ctx.lineTo(x + 4.8, y);
        ctx.lineTo(x, y + 4.8);
        ctx.lineTo(x - 4.8, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pass 4b: Golden Loot Scarab (Bright pulsing gold star/diamond on top of enemies)
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'golden_loot') {
        const x = toX(b.x);
        const y = toY(b.z);
        const outerHaloR = 5.6 + pulse * 2.8;
        ctx.save();
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.5 + 0.45 * pulse})`;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(x, y, outerHaloR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
        ctx.beginPath();
        ctx.arc(x, y, 5.2, 0, Math.PI * 2);
        ctx.fill();

        // 4-point golden star / faceted diamond
        ctx.fillStyle = b.color || '#fde047';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const outerStar = 5.0;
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
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Pass 5: Player (Echo-7) on top
    for (let i = 0; i < snapshot.blips.length; i++) {
      const b = snapshot.blips[i];
      if (b.kind === 'player') {
        const x = toX(b.x);
        const y = toY(b.z);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.beginPath();
        ctx.arc(x, y, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Crisp inner corner tactical reticle ticks
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = 1.2;
    const bLen = 8;
    const pad = 3;
    ctx.beginPath();
    // TL
    ctx.moveTo(pad, pad + bLen);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + bLen, pad);
    // TR
    ctx.moveTo(size - pad - bLen, pad);
    ctx.lineTo(size - pad, pad);
    ctx.lineTo(size - pad, pad + bLen);
    // BL
    ctx.moveTo(pad, size - pad - bLen);
    ctx.lineTo(pad, size - pad);
    ctx.lineTo(pad + bLen, size - pad);
    // BR
    ctx.moveTo(size - pad - bLen, size - pad);
    ctx.lineTo(size - pad, size - pad);
    ctx.lineTo(size - pad, size - pad - bLen);
    ctx.stroke();

    // Cardinal labels (N/S/E/W)
    ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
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
