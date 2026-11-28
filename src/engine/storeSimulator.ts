import type { CountingLine, StoreZone, TrackedPerson } from '../types/shopwatch';
import { HEATMAP_COLS, HEATMAP_ROWS, type RawDetection } from './tracker';

interface SimAgent {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  waypoints: Array<{ x: number; y: number; dwellSec: number }>;
  wpIdx: number;
  dwellTimer: number;
  coatColor: string;
  hairColor: string;
  hasBasket: boolean;
  phase: number;
  done: boolean;
}

const COAT_PALETTE = [
  '#334155',
  '#1E3A8A',
  '#475569',
  '#0F766E',
  '#7C2D12',
  '#3F6212',
  '#52525B',
  '#6D28D9',
  '#9A3412',
  '#1E293B',
];

const HAIR_PALETTE = ['#1E293B', '#451A03', '#78350F', '#64748B', '#0F172A'];

export interface OverlayOptions {
  showDetections: boolean;
  showZones: boolean;
  showHeatmap: boolean;
  showTrails: boolean;
  privacyBlur: boolean;
}

/**
 * Procedural overhead CCTV supermarket video simulator.
 */
export class RetailCctvSimulator {
  private agents: SimAgent[] = [];
  private nextAgentId = 1;
  private simTime = 0;
  private spawnTimer = 0;
  private rushUntilSec = 0;
  private variant: 'flagship' | 'express' = 'flagship';

  constructor(variant: 'flagship' | 'express' = 'flagship') {
    this.variant = variant;
    this.seedInitialShoppers();
  }

  public setVariant(variant: 'flagship' | 'express') {
    this.variant = variant;
    this.reset();
  }

  public reset() {
    this.agents = [];
    this.nextAgentId = 1;
    this.simTime = 0;
    this.spawnTimer = 0;
    this.rushUntilSec = 0;
    this.seedInitialShoppers();
  }

  public triggerRushSurge(durationSec = 18) {
    this.rushUntilSec = this.simTime + durationSec;
    for (let i = 0; i < 4; i++) {
      this.spawnAgent(true, i * 0.035);
    }
  }

  public isRushActive(): boolean {
    return this.simTime < this.rushUntilSec;
  }

  public getSimTime(): number {
    return this.simTime;
  }

  private seedInitialShoppers() {
    const initialSpots = [
      { x: 0.21, y: 0.34, target: 'promo' },
      { x: 0.51, y: 0.36, target: 'queue' },
      { x: 0.79, y: 0.31, target: 'queue' },
      { x: 0.62, y: 0.74, target: 'exit' },
      { x: 0.16, y: 0.87, target: 'produce' },
      { x: 0.49, y: 0.42, target: 'beverage' },
    ];
    for (const s of initialSpots) {
      const a = this.buildAgent(
        s.x,
        s.y,
        s.target as 'produce' | 'promo' | 'beverage' | 'queue' | 'exit'
      );
      this.agents.push(a);
    }
  }

  private spawnAgent(rush = false, xJitter = 0) {
    const startX = 0.12 + ((this.nextAgentId * 0.043 + xJitter) % 0.14);
    const startY = 0.94;
    const targets: Array<'produce' | 'promo' | 'beverage' | 'queue'> = rush
      ? ['promo', 'queue', 'produce', 'promo']
      : ['produce', 'promo', 'beverage', 'promo'];
    const first = targets[this.nextAgentId % targets.length];
    this.agents.push(this.buildAgent(startX, startY, first));
  }

  private buildAgent(
    startX: number,
    startY: number,
    firstStop: 'produce' | 'promo' | 'beverage' | 'queue' | 'exit'
  ): SimAgent {
    const id = this.nextAgentId++;
    const r1 = ((id * 37) % 100) / 100;
    const r2 = ((id * 71) % 100) / 100;
    const waypoints: Array<{ x: number; y: number; dwellSec: number }> = [];

    if (startY > 0.8) {
      waypoints.push({ x: 0.16 + r1 * 0.09, y: 0.68, dwellSec: 0.3 });
    }

    if (firstStop === 'produce') {
      waypoints.push({ x: 0.14 + r1 * 0.17, y: 0.24 + r2 * 0.24, dwellSec: 4.0 + r1 * 4.5 });
      if (id % 2 === 0) {
        waypoints.push({ x: 0.45 + r2 * 0.14, y: 0.28 + r1 * 0.18, dwellSec: 3.5 + r2 * 3.5 });
      }
    } else if (firstStop === 'promo') {
      waypoints.push({ x: 0.44 + r1 * 0.15, y: 0.26 + r2 * 0.22, dwellSec: 4.5 + r2 * 4.5 });
      if (id % 3 !== 0) {
        waypoints.push({ x: 0.74 + r1 * 0.14, y: 0.22 + r2 * 0.22, dwellSec: 2.0 + r1 * 2.0 });
      }
    } else if (firstStop === 'beverage') {
      waypoints.push({ x: 0.73 + r1 * 0.16, y: 0.20 + r2 * 0.24, dwellSec: 2.0 + r1 * 2.5 });
    }

    if (firstStop !== 'exit') {
      const laneY = id % 2 === 0 ? 0.69 : 0.81;
      waypoints.push({ x: 0.56 + r1 * 0.10, y: laneY, dwellSec: 2.5 + r2 * 3.5 });
      waypoints.push({ x: 0.78 + r2 * 0.08, y: laneY, dwellSec: 4.5 + r1 * 5.0 });
    }

    waypoints.push({ x: 0.36, y: 0.68, dwellSec: 0.2 });
    waypoints.push({ x: 0.22 + r2 * 0.05, y: 0.96, dwellSec: 0 });

    return {
      id,
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      speed: 0.068 + r1 * 0.024,
      waypoints,
      wpIdx: 0,
      dwellTimer: 0,
      coatColor: COAT_PALETTE[id % COAT_PALETTE.length],
      hairColor: HAIR_PALETTE[id % HAIR_PALETTE.length],
      hasBasket: id % 3 !== 0,
      phase: r2 * Math.PI * 2,
      done: false,
    };
  }

  public step(dtSec: number): RawDetection[] {
    const dt = Math.min(0.1, Math.max(0.01, dtSec));
    this.simTime += dt;
    this.spawnTimer += dt;

    const rush = this.isRushActive();
    const spawnInterval = rush ? 1.7 : 3.4;
    const maxAgents = rush ? 18 : 11;

    if (this.spawnTimer >= spawnInterval && this.agents.length < maxAgents) {
      this.spawnTimer = 0;
      this.spawnAgent(rush);
    }

    for (const a of this.agents) {
      if (a.wpIdx >= a.waypoints.length) {
        a.done = true;
        continue;
      }
      const target = a.waypoints[a.wpIdx];
      const dx = target.x - a.x;
      const dy = target.y - a.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.014) {
        a.vx *= 0.5;
        a.vy *= 0.5;
        if (a.dwellTimer < target.dwellSec) {
          a.dwellTimer += dt;
        } else {
          a.dwellTimer = 0;
          a.wpIdx += 1;
        }
      } else {
        let sepX = 0;
        let sepY = 0;
        for (const other of this.agents) {
          if (other.id === a.id) continue;
          const ox = a.x - other.x;
          const oy = a.y - other.y;
          const od = Math.hypot(ox, oy);
          if (od > 0.001 && od < 0.048) {
            const push = (0.048 - od) * 1.4;
            sepX += (ox / od) * push;
            sepY += (oy / od) * push;
          }
        }
        const dirX = dx / dist;
        const dirY = dy / dist;
        a.vx = dirX * a.speed + sepX * 0.45;
        a.vy = dirY * a.speed + sepY * 0.45;
        a.x = Math.min(0.96, Math.max(0.04, a.x + a.vx * dt));
        a.y = Math.min(0.97, Math.max(0.06, a.y + a.vy * dt));
        a.phase += dt * 7.5;
      }
    }

    this.agents = this.agents.filter((a) => !a.done);

    return this.agents.map((a) => {
      const w = 0.042;
      const h = 0.088;
      return {
        bbox: {
          x: Math.max(0, a.x - w / 2),
          y: Math.max(0, a.y - h / 2),
          w,
          h,
        },
        confidence: 0.91 + ((a.id * 13) % 7) * 0.01,
        hintId: a.id,
      };
    });
  }

  public renderStoreFrame(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ) {
    // 1. Clean architectural retail floor (no distracting CCTV text banner)
    ctx.fillStyle = '#141B27';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
    ctx.lineWidth = 1;
    const tile = 40;
    for (let x = 0; x < width; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += tile) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const lights = [
      [0.22, 0.34],
      [0.52, 0.34],
      [0.81, 0.32],
      [0.70, 0.75],
    ];
    for (const [lx, ly] of lights) {
      const grad = ctx.createRadialGradient(
        lx * width,
        ly * height,
        10,
        lx * width,
        ly * height,
        width * 0.25
      );
      grad.addColorStop(0, 'rgba(226, 232, 240, 0.065)');
      grad.addColorStop(1, 'rgba(8, 12, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // 2. Display Fixtures
    this.drawFixture(ctx, width * 0.11, height * 0.21, width * 0.20, height * 0.10, '#1E2738', '#334155');
    this.drawCrateRow(ctx, width * 0.125, height * 0.225, width * 0.17, height * 0.07, [
      '#3F6212',
      '#15803D',
      '#B45309',
      '#991B1B',
    ]);

    this.drawFixture(ctx, width * 0.11, height * 0.38, width * 0.20, height * 0.10, '#1E2738', '#334155');
    this.drawCrateRow(ctx, width * 0.125, height * 0.395, width * 0.17, height * 0.07, [
      '#166534',
      '#A16207',
      '#4D7C0F',
      '#C2410C',
    ]);

    this.drawFixture(ctx, width * 0.45, height * 0.25, width * 0.14, height * 0.22, '#1E293B', '#3B82F6', 0.45);
    ctx.fillStyle = '#263449';
    ctx.fillRect(width * 0.465, height * 0.27, width * 0.11, height * 0.08);
    ctx.fillRect(width * 0.465, height * 0.37, width * 0.11, height * 0.08);

    this.drawFixture(ctx, width * 0.72, height * 0.15, width * 0.19, height * 0.08, '#1B2838', '#38BDF8', 0.35);
    this.drawFixture(ctx, width * 0.87, height * 0.25, width * 0.06, height * 0.24, '#1B2838', '#38BDF8', 0.35);

    // Checkout counters
    const drawCheckoutLane = (yNorm: number, label: string) => {
      const y = height * yNorm;
      this.drawFixture(ctx, width * 0.72, y, width * 0.18, height * 0.065, '#1E2736', '#475569');
      ctx.fillStyle = '#0B101B';
      ctx.fillRect(width * 0.735, y + 6, width * 0.10, height * 0.038);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(width * 0.855, y + 8, 12, 8);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.14)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(width * 0.54, y + height * 0.032);
      ctx.lineTo(width * 0.71, y + height * 0.032);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(216, 211, 240, 0.50)';
      ctx.font = '500 10px "Inter", sans-serif';
      ctx.fillText(label, width * 0.735, y + height * 0.056);
    };

    drawCheckoutLane(0.65, this.variant === 'flagship' ? 'Register 1' : 'Express 1');
    drawCheckoutLane(0.77, this.variant === 'flagship' ? 'Register 2' : 'Express 2');

    // Entrance doors
    ctx.fillStyle = 'rgba(148, 163, 184, 0.10)';
    ctx.fillRect(width * 0.06, height * 0.90, width * 0.24, height * 0.08);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width * 0.06, height * 0.91);
    ctx.lineTo(width * 0.30, height * 0.91);
    ctx.stroke();

    // Shoppers
    for (const a of this.agents) {
      const cx = a.x * width;
      const cy = a.y * height;
      const angle = Math.hypot(a.vx, a.vy) > 0.005 ? Math.atan2(a.vy, a.vx) : 0;
      const bob = Math.sin(a.phase) * 1.5;

      ctx.save();
      ctx.translate(cx, cy);

      ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
      ctx.beginPath();
      ctx.ellipse(2, 7, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(angle);

      if (a.hasBasket) {
        ctx.fillStyle = '#2563EB';
        ctx.fillRect(7, 6, 10, 7);
        ctx.strokeStyle = '#93C5FD';
        ctx.lineWidth = 1;
        ctx.strokeRect(7, 6, 10, 7);
      }

      ctx.fillStyle = a.coatColor;
      ctx.beginPath();
      ctx.ellipse(0, bob * 0.3, 8, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = a.hairColor;
      ctx.beginPath();
      ctx.arc(2, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawFixture(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    stroke: string,
    strokeAlpha = 0.55
  ) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.globalAlpha = strokeAlpha;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  private drawCrateRow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    colors: string[]
  ) {
    const gap = 6;
    const itemW = (w - gap * (colors.length - 1)) / colors.length;
    colors.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.fillRect(x + idx * (itemW + gap), y, itemW, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + idx * (itemW + gap), y, itemW, h);
    });
  }
}

export function renderThermalHeatmap(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  heatmapGrid: Float32Array | number[],
  intensityScale = 1.0
) {
  let maxVal = 0.01;
  for (let i = 0; i < heatmapGrid.length; i++) {
    if (heatmapGrid[i] > maxVal) maxVal = heatmapGrid[i];
  }

  const cellW = width / HEATMAP_COLS;
  const cellH = height / HEATMAP_ROWS;

  ctx.save();
  for (let r = 0; r < HEATMAP_ROWS; r++) {
    for (let c = 0; c < HEATMAP_COLS; c++) {
      const val = heatmapGrid[r * HEATMAP_COLS + c];
      if (val < 0.35) continue;
      const norm = Math.min(1, val / Math.max(7, maxVal));
      const cx = (c + 0.5) * cellW;
      const cy = (r + 0.5) * cellH;
      const radius = Math.max(cellW, cellH) * 1.65;

      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
      const a = Math.min(0.65, norm * 0.52 * intensityScale);

      if (norm > 0.72) {
        grad.addColorStop(0, `rgba(239, 68, 68, ${a})`);
        grad.addColorStop(0.48, `rgba(245, 158, 11, ${a * 0.65})`);
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      } else if (norm > 0.42) {
        grad.addColorStop(0, `rgba(245, 158, 11, ${a * 0.9})`);
        grad.addColorStop(0.55, `rgba(34, 197, 94, ${a * 0.52})`);
        grad.addColorStop(1, 'rgba(34, 197, 94, 0)');
      } else {
        grad.addColorStop(0, `rgba(34, 197, 94, ${a * 0.85})`);
        grad.addColorStop(0.6, `rgba(59, 130, 246, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(59, 130, 246, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Executive-clean vision overlay renderer:
 * - Zero noisy confidence %, zero raw SKU/model jargon on video
 * - Crisp corner-bracket trackers + minimal shopper # and dwell timer when paused
 * - Concise, non-overlapping product display labels
 */
export function renderVisionOverlays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tracks: TrackedPerson[],
  zones: StoreZone[],
  countingLine: CountingLine,
  heatmapGrid: Float32Array,
  options: OverlayOptions,
  lineCrossFlash: { type: 'entry' | 'exit'; atSec: number } | null,
  currentVideoSec = 0
) {
  // 1. Thermal Density Heatmap
  if (options.showHeatmap) {
    renderThermalHeatmap(ctx, width, height, heatmapGrid, 1.0);
  }

  // 2. Clean Product Zones + Entrance Line
  if (options.showZones) {
    zones.forEach((zone) => {
      if (zone.points.length < 3) return;
      ctx.save();
      ctx.beginPath();
      zone.points.forEach((pt, pIdx) => {
        const px = pt.x * width;
        const py = pt.y * height;
        if (pIdx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();

      ctx.fillStyle = `${zone.color}14`;
      ctx.fill();
      ctx.strokeStyle = zone.color;
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = zone.type === 'queue' ? 1.8 : 1.4;
      if (zone.type === 'queue') ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Concise, executive-readable display label (no SKU codes, no long duplicate text)
      const anchor = zone.points[0];
      const lx = anchor.x * width + 8;
      const ly = anchor.y * height + 18;
      const shortLabel =
        zone.productName.length > 24 ? `${zone.productName.slice(0, 23)}…` : zone.productName;
      ctx.font = '600 11.5px "Inter", sans-serif';
      const tw = ctx.measureText(shortLabel).width;
      ctx.fillStyle = 'rgba(16, 16, 25, 0.86)';
      ctx.fillRect(lx - 6, ly - 12, tw + 14, 18);
      ctx.fillStyle = zone.color;
      ctx.fillRect(lx - 6, ly - 12, 3, 18);
      ctx.fillStyle = '#F5F3FF';
      ctx.fillText(shortLabel, lx + 2, ly + 1);
      ctx.restore();
    });

    // Entrance Counting Line
    const sx = countingLine.start.x * width;
    const sy = countingLine.start.y * height;
    const ex = countingLine.end.x * width;
    const ey = countingLine.end.y * height;

    ctx.save();
    ctx.strokeStyle =
      lineCrossFlash?.type === 'entry'
        ? '#39FF88'
        : lineCrossFlash?.type === 'exit'
          ? '#B6FF00'
          : '#BD5CFF';
    ctx.lineWidth = lineCrossFlash ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const midX = (sx + ex) / 2;
    const midY = (sy + ey) / 2 - 10;
    const lineTag = lineCrossFlash
      ? lineCrossFlash.type === 'entry'
        ? '+1 Visitor'
        : 'Exit'
      : 'Entrance';
    ctx.font = '600 10.5px "Inter", sans-serif';
    const ltw = ctx.measureText(lineTag).width;
    ctx.fillStyle = 'rgba(16, 16, 25, 0.88)';
    ctx.fillRect(midX - ltw / 2 - 6, midY - 11, ltw + 12, 16);
    ctx.fillStyle = lineCrossFlash ? '#B6FF00' : '#BD5CFF';
    ctx.fillText(lineTag, midX - ltw / 2, midY + 1);
    ctx.restore();
  }

  // 3. Smooth Movement Trails
  if (options.showTrails) {
    ctx.save();
    for (const trk of tracks) {
      if (trk.trail.length < 2) continue;
      ctx.strokeStyle = trk.inQueueSince
        ? 'rgba(182, 255, 0, 0.72)'
        : trk.engagedLoggedForZone
          ? 'rgba(57, 255, 136, 0.75)'
          : 'rgba(189, 92, 255, 0.62)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      trk.trail.forEach((pt, idx) => {
        const px = pt.x * width;
        const py = pt.y * height;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Clean Corner-Bracket Shopper Trackers (Zero confidence % or cluttered IDs)
  if (options.showDetections) {
    for (const trk of tracks) {
      const bx = trk.bbox.x * width;
      const by = trk.bbox.y * height;
      const bw = trk.bbox.w * width;
      const bh = trk.bbox.h * height;

      ctx.save();
      if (options.privacyBlur) {
        const headW = Math.max(10, bw * 0.54);
        const headH = Math.max(10, bh * 0.30);
        const hx = bx + (bw - headW) / 2;
        const hy = by + bh * 0.08;
        ctx.fillStyle = 'rgba(16, 16, 25, 0.76)';
        ctx.fillRect(hx, hy, headW, headH);
      }

      const boxColor = trk.inQueueSince
        ? '#B6FF00'
        : trk.engagedLoggedForZone
          ? '#39FF88'
          : '#BD5CFF';

      // Crisp corner brackets instead of noisy thick boxes
      const corner = Math.max(7, Math.min(14, bw * 0.28));
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(bx, by + corner);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + corner, by);
      // Top-right
      ctx.moveTo(bx + bw - corner, by);
      ctx.lineTo(bx + bw, by);
      ctx.lineTo(bx + bw, by + corner);
      // Bottom-left
      ctx.moveTo(bx, by + bh - corner);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx + corner, by + bh);
      // Bottom-right
      ctx.moveTo(bx + bw - corner, by + bh);
      ctx.lineTo(bx + bw, by + bh);
      ctx.lineTo(bx + bw, by + bh - corner);
      ctx.stroke();

      // Minimal tag: only show shopper # and dwell seconds once stopped (>= 2s)
      const dwellSec =
        trk.zoneEnteredAt !== null ? Math.floor(currentVideoSec - trk.zoneEnteredAt) : 0;
      const tagText = dwellSec >= 2 ? `#${trk.shortNum} · ${dwellSec}s` : `#${trk.shortNum}`;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const tw = ctx.measureText(tagText).width;
      const tagY = Math.max(6, by - 16);
      ctx.fillStyle = 'rgba(16, 16, 25, 0.88)';
      ctx.fillRect(bx, tagY, tw + 8, 14);
      ctx.fillStyle = boxColor;
      ctx.fillText(tagText, bx + 4, tagY + 10.5);

      ctx.restore();
    }
  }
}
