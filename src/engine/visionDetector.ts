import { computeIoU } from './geometry';
import type { RawDetection } from './tracker';

interface CocoPrediction {
  bbox: [number, number, number, number];
  class: string;
  score: number;
}

interface CocoModel {
  detect: (
    input: HTMLVideoElement | HTMLCanvasElement,
    maxNumBoxes?: number,
    minScore?: number
  ) => Promise<CocoPrediction[]>;
}

export interface NormalizedViewportRect {
  x: number; // 0..1 offset inside canvas
  y: number;
  w: number;
  h: number;
}

/**
 * High-accuracy browser Computer Vision person detector for uploaded store videos & live webcam.
 * - Uses full MobileNetV2 COCO-SSD (falls back cleanly to Lite or local Motion-Contour CV)
 * - Applies Non-Maximum Suppression (NMS) to eliminate duplicate overlapping boxes
 * - Filters non-human aspect ratios / implausible noise blobs
 * - Maps detections cleanly into letterboxed canvas coordinates for exact alignment
 */
export class BrowserVisionDetector {
  private model: CocoModel | null = null;
  private loading = false;
  private failedToLoad = false;
  private prevGray: Uint8Array | null = null;
  private scratchCanvas: HTMLCanvasElement;
  private scratchCtx: CanvasRenderingContext2D | null;
  public activeEngineLabel = 'Vision Scanner · Neural Person Model';

  constructor() {
    this.scratchCanvas = document.createElement('canvas');
    this.scratchCanvas.width = 160;
    this.scratchCanvas.height = 90;
    this.scratchCtx = this.scratchCanvas.getContext('2d', { willReadFrequently: true });
  }

  public async ensureLoaded(onStatus?: (msg: string) => void): Promise<string> {
    if (this.model) return this.activeEngineLabel;
    if (this.failedToLoad) return this.activeEngineLabel;
    if (this.loading) return this.activeEngineLabel;

    this.loading = true;
    try {
      onStatus?.('Loading high-accuracy person detection model...');
      const tf = await import('@tensorflow/tfjs');
      await tf.ready();
      const cocoSsd = await import('@tensorflow-models/coco-ssd');
      try {
        this.model = (await cocoSsd.load({ base: 'mobilenet_v2' })) as unknown as CocoModel;
        this.activeEngineLabel = 'Live Scanner · High-Accuracy Person Model';
      } catch {
        this.model = (await cocoSsd.load({ base: 'lite_mobilenet_v2' })) as unknown as CocoModel;
        this.activeEngineLabel = 'Live Scanner · Fast Person Model';
      }
      onStatus?.(this.activeEngineLabel);
    } catch {
      this.failedToLoad = true;
      this.activeEngineLabel = 'Live Scanner · Local Motion Model';
      onStatus?.(this.activeEngineLabel);
    } finally {
      this.loading = false;
    }
    return this.activeEngineLabel;
  }

  public resetMotionHistory() {
    this.prevGray = null;
  }

  public async detectPeople(
    videoEl: HTMLVideoElement,
    viewportRect: NormalizedViewportRect = { x: 0, y: 0, w: 1, h: 1 }
  ): Promise<RawDetection[]> {
    if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      return [];
    }

    let raw: RawDetection[] = [];

    if (this.model) {
      try {
        const predictions = await this.model.detect(videoEl, 24, 0.44);
        const w = videoEl.videoWidth;
        const h = videoEl.videoHeight;

        raw = predictions
          .filter((p) => p.class === 'person' && p.score >= 0.44)
          .map((p) => {
            const nx = Math.max(0, Math.min(1, p.bbox[0] / w));
            const ny = Math.max(0, Math.min(1, p.bbox[1] / h));
            const nw = Math.max(0.015, Math.min(1 - nx, p.bbox[2] / w));
            const nh = Math.max(0.03, Math.min(1 - ny, p.bbox[3] / h));

            return {
              bbox: {
                x: viewportRect.x + nx * viewportRect.w,
                y: viewportRect.y + ny * viewportRect.h,
                w: nw * viewportRect.w,
                h: nh * viewportRect.h,
              },
              confidence: p.score,
            };
          });
      } catch {
        raw = this.detectByMotionContours(videoEl, viewportRect);
      }
    } else {
      raw = this.detectByMotionContours(videoEl, viewportRect);
    }

    return this.filterAndSuppressDuplicates(raw);
  }

  /**
   * Filters implausible tiny/giant artifacts and runs Non-Maximum Suppression (NMS)
   * so overlapping boxes on the same shopper merge cleanly into one accurate track.
   */
  private filterAndSuppressDuplicates(detections: RawDetection[]): RawDetection[] {
    const plausible = detections.filter((d) => {
      const area = d.bbox.w * d.bbox.h;
      const aspect = d.bbox.h / Math.max(0.001, d.bbox.w);
      // Reject microscopic noise (<0.25% frame) or full-frame false positives (>48% frame)
      if (area < 0.0022 || area > 0.48) return false;
      // Reject ultra-flat horizontal slivers (e.g. shelves/counters misread as person)
      if (aspect < 0.45) return false;
      return true;
    });

    const sorted = [...plausible].sort((a, b) => b.confidence - a.confidence);
    const kept: RawDetection[] = [];

    for (const candidate of sorted) {
      const overlaps = kept.some((existing) => computeIoU(existing.bbox, candidate.bbox) > 0.44);
      if (!overlaps) {
        kept.push(candidate);
      }
    }

    return kept;
  }

  private detectByMotionContours(
    videoEl: HTMLVideoElement,
    viewportRect: NormalizedViewportRect
  ): RawDetection[] {
    if (!this.scratchCtx) return [];
    const W = this.scratchCanvas.width;
    const H = this.scratchCanvas.height;
    this.scratchCtx.drawImage(videoEl, 0, 0, W, H);
    const frame = this.scratchCtx.getImageData(0, 0, W, H).data;
    const gray = new Uint8Array(W * H);

    for (let i = 0; i < W * H; i++) {
      const idx = i * 4;
      gray[i] = (frame[idx] * 77 + frame[idx + 1] * 150 + frame[idx + 2] * 29) >> 8;
    }

    if (!this.prevGray) {
      this.prevGray = gray;
      return [];
    }

    const cols = 20;
    const rows = 12;
    const bw = W / cols;
    const bh = H / rows;
    const active = new Uint8Array(cols * rows);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let diffCount = 0;
        for (let y = Math.floor(r * bh); y < Math.floor((r + 1) * bh); y++) {
          for (let x = Math.floor(c * bw); x < Math.floor((c + 1) * bw); x++) {
            const p = y * W + x;
            if (Math.abs(gray[p] - this.prevGray[p]) > 26) {
              diffCount++;
            }
          }
        }
        if (diffCount > 9) active[r * cols + c] = 1;
      }
    }

    for (let i = 0; i < gray.length; i++) {
      this.prevGray[i] = (this.prevGray[i] * 7 + gray[i]) >> 3;
    }

    const visited = new Uint8Array(cols * rows);
    const detections: RawDetection[] = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (!active[idx] || visited[idx]) continue;

        let minC = c;
        let maxC = c;
        let minR = r;
        let maxR = r;
        let count = 0;
        const queue: number[] = [idx];
        visited[idx] = 1;

        while (queue.length > 0) {
          const curr = queue.pop()!;
          const cr = Math.floor(curr / cols);
          const cc = curr % cols;
          count++;
          if (cc < minC) minC = cc;
          if (cc > maxC) maxC = cc;
          if (cr < minR) minR = cr;
          if (cr > maxR) maxR = cr;

          const neighbors = [
            [cr - 1, cc],
            [cr + 1, cc],
            [cr, cc - 1],
            [cr, cc + 1],
          ];
          for (const [nr, nc] of neighbors) {
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
              const nIdx = nr * cols + nc;
              if (active[nIdx] && !visited[nIdx]) {
                visited[nIdx] = 1;
                queue.push(nIdx);
              }
            }
          }
        }

        if (count >= 2 && count <= 55) {
          const nx = Math.max(0, minC / cols);
          const ny = Math.max(0, minR / rows);
          const nw = Math.min(0.4, Math.max(0.05, (maxC - minC + 1) / cols));
          const nh = Math.min(0.6, Math.max(0.1, (maxR - minR + 1) / rows));
          detections.push({
            bbox: {
              x: viewportRect.x + nx * viewportRect.w,
              y: viewportRect.y + ny * viewportRect.h,
              w: nw * viewportRect.w,
              h: nh * viewportRect.h,
            },
            confidence: Math.min(0.86, 0.6 + count * 0.02),
          });
        }
      }
    }

    return detections.slice(0, 14);
  }
}
