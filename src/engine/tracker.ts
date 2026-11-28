import type {
  AlertThresholds,
  AnalyticsSnapshot,
  BoundingBox,
  CountingLine,
  HeatmapSnapshot,
  InvestmentVerdict,
  ManualCorrection,
  OperationalAlert,
  ShopWatchEvent,
  StoreZone,
  TimeSeriesPoint,
  TrackedPerson,
  ZoneMetricSummary,
} from '../types/shopwatch';
import { formatVideoTime } from '../utils/canonicalHash';
import { computeIoU, detectLineCrossing, distanceSq, pointInPolygon } from './geometry';

export interface RawDetection {
  bbox: BoundingBox;
  confidence: number;
  hintId?: number;
}

export const HEATMAP_COLS = 48;
export const HEATMAP_ROWS = 27;

const ENGAGED_STOP_THRESHOLD_SEC = 3.5;
const MIN_HITS_TO_CONFIRM = 2; // Eliminates single-frame false positives
const LINE_DEBOUNCE_SEC = 2.5; // Prevents hesitation double-counting at entrance

interface ZoneAccumulator {
  impressions: number;
  engagedStops: number;
  visits: number;
  dwellSamples: number[];
  maxDwell: number;
  seenTrackIds: Set<string>;
}

/**
 * Smoothed Multi-Object Tracker + Commercial Retail Investment Engine.
 * Uses EMA box smoothing, velocity coasting across brief occlusions,
 * 2-frame track confirmation, and entrance debounce to deliver clean,
 * decision-grade retail sales metrics and Display Investment Verdicts.
 */
export class ShopWatchTrackerEngine {
  private tracks: Map<string, TrackedPerson> = new Map();
  private nextTrackNumber = 1;
  private eventSeq = 1;
  private alertSeq = 1;

  private totalEntries = 0;
  private totalExits = 0;
  private peakOccupancy = 0;
  private peakQueueLength = 0;
  private totalEngagedStops = 0;
  private occlusionEvents = 0;
  private confidenceSum = 0;
  private confidenceCount = 0;

  private zoneStats: Map<string, ZoneAccumulator> = new Map();
  private queueWaitSamples: number[] = [];
  private heatmap: Float32Array = new Float32Array(HEATMAP_COLS * HEATMAP_ROWS);
  private heatmapHistory: HeatmapSnapshot[] = [];
  private events: ShopWatchEvent[] = [];
  private alerts: OperationalAlert[] = [];
  private corrections: ManualCorrection[] = [];
  private timeSeries: TimeSeriesPoint[] = [];

  private lastChartSampleSec = -10;
  private lastHeatmapSnapSec = -10;
  private lastQueueEventSec = -10;
  private lastOccupancyAlertSec = -25;
  private lastQueueAlertSec = -25;
  private lastLineCrossFlash: { type: 'entry' | 'exit'; atSec: number } | null = null;

  private storeId: string;
  private storeName: string;
  private cameraId: string;
  private maxCapacity: number;
  private sourceLabel: string;
  private sourceVideoHash: string;
  private modelVersion: string;
  private elapsedSeconds = 0;

  constructor(config: {
    storeId: string;
    storeName: string;
    cameraId: string;
    maxCapacity: number;
    sourceLabel: string;
    sourceVideoHash: string;
    modelVersion: string;
    zones: StoreZone[];
  }) {
    this.storeId = config.storeId;
    this.storeName = config.storeName;
    this.cameraId = config.cameraId;
    this.maxCapacity = config.maxCapacity;
    this.sourceLabel = config.sourceLabel;
    this.sourceVideoHash = config.sourceVideoHash;
    this.modelVersion = config.modelVersion;
    this.ensureZones(config.zones);
  }

  public updateContext(partial: {
    storeId?: string;
    storeName?: string;
    cameraId?: string;
    maxCapacity?: number;
    sourceLabel?: string;
    sourceVideoHash?: string;
    modelVersion?: string;
  }) {
    if (partial.storeId) this.storeId = partial.storeId;
    if (partial.storeName) this.storeName = partial.storeName;
    if (partial.cameraId) this.cameraId = partial.cameraId;
    if (partial.maxCapacity) this.maxCapacity = partial.maxCapacity;
    if (partial.sourceLabel) this.sourceLabel = partial.sourceLabel;
    if (partial.sourceVideoHash) this.sourceVideoHash = partial.sourceVideoHash;
    if (partial.modelVersion) this.modelVersion = partial.modelVersion;
  }

  public reset(zones: StoreZone[]) {
    this.tracks.clear();
    this.nextTrackNumber = 1;
    this.eventSeq = 1;
    this.alertSeq = 1;
    this.totalEntries = 0;
    this.totalExits = 0;
    this.peakOccupancy = 0;
    this.peakQueueLength = 0;
    this.totalEngagedStops = 0;
    this.occlusionEvents = 0;
    this.confidenceSum = 0;
    this.confidenceCount = 0;
    this.zoneStats.clear();
    this.queueWaitSamples = [];
    this.heatmap.fill(0);
    this.heatmapHistory = [];
    this.events = [];
    this.alerts = [];
    this.corrections = [];
    this.timeSeries = [];
    this.elapsedSeconds = 0;
    this.lastChartSampleSec = -10;
    this.lastHeatmapSnapSec = -10;
    this.lastQueueEventSec = -10;
    this.lastOccupancyAlertSec = -25;
    this.lastQueueAlertSec = -25;
    this.lastLineCrossFlash = null;
    this.ensureZones(zones);
  }

  private ensureZones(zones: StoreZone[]) {
    for (const z of zones) {
      if (!this.zoneStats.has(z.id)) {
        this.zoneStats.set(z.id, {
          impressions: 0,
          engagedStops: 0,
          visits: 0,
          dwellSamples: [],
          maxDwell: 0,
          seenTrackIds: new Set(),
        });
      }
    }
  }

  private pushEvent(
    partial: Omit<
      ShopWatchEvent,
      'event_id' | 'store_id' | 'camera_id' | 'processing_timestamp' | 'source_video_hash' | 'model_version'
    >
  ) {
    const evt: ShopWatchEvent = {
      event_id: `EVT-${String(this.eventSeq++).padStart(5, '0')}`,
      store_id: this.storeId,
      camera_id: this.cameraId,
      processing_timestamp: new Date().toISOString(),
      source_video_hash: this.sourceVideoHash,
      model_version: this.modelVersion,
      ...partial,
    };
    this.events.unshift(evt);
    if (this.events.length > 360) {
      this.events.length = 360;
    }
  }

  public applyManualCorrection(
    field: 'entries' | 'exits',
    delta: number,
    reason: string,
    reviewer: string
  ) {
    if (field === 'entries') {
      this.totalEntries = Math.max(0, this.totalEntries + delta);
    } else {
      this.totalExits = Math.max(0, this.totalExits + delta);
    }
    const correction: ManualCorrection = {
      id: `COR-${String(this.corrections.length + 1).padStart(3, '0')}`,
      timestamp: new Date().toISOString(),
      field,
      delta,
      reason,
      reviewer,
    };
    this.corrections.unshift(correction);

    this.pushEvent({
      event_type: 'manual_correction',
      video_timestamp: Number(this.elapsedSeconds.toFixed(1)),
      anonymous_track_id: null,
      zone_id: null,
      metric_value: delta,
      detail: `${reviewer} reconciled ${field} by ${delta > 0 ? `+${delta}` : delta}: ${reason}`,
    });
  }

  public acknowledgeAlert(alertId: string) {
    const found = this.alerts.find((a) => a.id === alertId);
    if (found) found.acknowledged = true;
  }

  public getLineCrossFlash(): { type: 'entry' | 'exit'; atSec: number } | null {
    if (!this.lastLineCrossFlash) return null;
    if (this.elapsedSeconds - this.lastLineCrossFlash.atSec > 1.2) return null;
    return this.lastLineCrossFlash;
  }

  public getHeatmapGrid(): Float32Array {
    return this.heatmap;
  }

  public getHeatmapHistory(): HeatmapSnapshot[] {
    return this.heatmapHistory;
  }

  public getActiveTracks(): TrackedPerson[] {
    return Array.from(this.tracks.values()).filter(
      (t) => t.hits >= MIN_HITS_TO_CONFIRM && t.missedFrames <= 3
    );
  }

  public getEvents(): ShopWatchEvent[] {
    return this.events;
  }

  public step(
    detections: RawDetection[],
    videoTimestampSec: number,
    zones: StoreZone[],
    countingLine: CountingLine,
    thresholds: AlertThresholds
  ) {
    this.elapsedSeconds = Math.max(this.elapsedSeconds, videoTimestampSec);
    this.ensureZones(zones);

    // 1. Velocity-predicted IoU + Centroid Matching
    const activeTrackIds = Array.from(this.tracks.keys());
    const matchedTracks = new Set<string>();
    const matchedDetections = new Set<number>();

    const pairs: Array<{ trackId: string; detIdx: number; score: number }> = [];
    for (const trackId of activeTrackIds) {
      const trk = this.tracks.get(trackId)!;
      const predCenter = {
        x: trk.center.x + trk.vx * 0.5,
        y: trk.center.y + trk.vy * 0.5,
      };
      const predBox: BoundingBox = {
        x: trk.bbox.x + trk.vx * 0.5,
        y: trk.bbox.y + trk.vy * 0.5,
        w: trk.bbox.w,
        h: trk.bbox.h,
      };

      for (let i = 0; i < detections.length; i++) {
        const det = detections[i];
        const detCenter = { x: det.bbox.x + det.bbox.w / 2, y: det.bbox.y + det.bbox.h / 2 };
        const iou = computeIoU(predBox, det.bbox);
        const dist = Math.sqrt(distanceSq(predCenter, detCenter));
        if (iou > 0.16 || dist < 0.08) {
          const score = iou * 2.2 + Math.max(0, 1 - dist / 0.11);
          pairs.push({ trackId, detIdx: i, score });
        }
      }
    }

    pairs.sort((a, b) => b.score - a.score);
    const alpha = 0.45; // EMA box smoothing for jitter-free overlays

    for (const p of pairs) {
      if (matchedTracks.has(p.trackId) || matchedDetections.has(p.detIdx)) continue;
      matchedTracks.add(p.trackId);
      matchedDetections.add(p.detIdx);

      const trk = this.tracks.get(p.trackId)!;
      const det = detections[p.detIdx];

      const smoothedBox: BoundingBox = {
        x: trk.bbox.x * (1 - alpha) + det.bbox.x * alpha,
        y: trk.bbox.y * (1 - alpha) + det.bbox.y * alpha,
        w: trk.bbox.w * (1 - alpha) + det.bbox.w * alpha,
        h: trk.bbox.h * (1 - alpha) + det.bbox.h * alpha,
      };
      const nextCenter = {
        x: smoothedBox.x + smoothedBox.w / 2,
        y: smoothedBox.y + smoothedBox.h / 2,
      };

      trk.prevCenter = { ...trk.center };
      trk.vx = trk.vx * 0.5 + (nextCenter.x - trk.center.x) * 0.5;
      trk.vy = trk.vy * 0.5 + (nextCenter.y - trk.center.y) * 0.5;
      trk.center = nextCenter;
      trk.bbox = smoothedBox;
      trk.confidence = trk.confidence * 0.6 + det.confidence * 0.4;
      trk.hits += 1;
      trk.lastSeenAt = videoTimestampSec;
      trk.missedFrames = 0;
      trk.occluded = false;
      trk.trail.push({ ...nextCenter });
      if (trk.trail.length > 30) trk.trail.shift();

      this.confidenceSum += det.confidence;
      this.confidenceCount += 1;

      if (trk.hits >= MIN_HITS_TO_CONFIRM) {
        this.evaluateTrackEvents(trk, videoTimestampSec, zones, countingLine);
      }
    }

    // 2. Spawn tentative tracks for unmatched detections (confirmed on 2nd hit)
    for (let i = 0; i < detections.length; i++) {
      if (matchedDetections.has(i)) continue;
      const det = detections[i];
      if (det.confidence < 0.4) continue;

      const shortNum = this.nextTrackNumber++;
      const trackId = `TRK-${String(shortNum).padStart(3, '0')}`;
      const center = { x: det.bbox.x + det.bbox.w / 2, y: det.bbox.y + det.bbox.h / 2 };
      const initialZone = zones.find((z) => pointInPolygon(center, z.points)) ?? null;

      const trk: TrackedPerson = {
        trackId,
        shortNum,
        bbox: { ...det.bbox },
        center,
        prevCenter: { ...center },
        vx: 0,
        vy: 0,
        confidence: det.confidence,
        hits: 1,
        trail: [{ ...center }],
        currentZoneId: initialZone ? initialZone.id : null,
        zoneEnteredAt: initialZone ? videoTimestampSec : null,
        engagedLoggedForZone: null,
        inQueueSince: initialZone?.type === 'queue' ? videoTimestampSec : null,
        firstSeenAt: videoTimestampSec,
        lastSeenAt: videoTimestampSec,
        lastLineCrossAt: -10,
        missedFrames: 0,
        occluded: false,
        crossedEntrance: false,
      };

      if (initialZone) {
        const stats = this.zoneStats.get(initialZone.id);
        if (stats) {
          stats.visits += 1;
          stats.impressions += 1;
          stats.seenTrackIds.add(trackId);
        }
      }

      this.tracks.set(trackId, trk);
      this.confidenceSum += det.confidence;
      this.confidenceCount += 1;
    }

    // 3. Age unmatched tracks with gentle coasting
    for (const trackId of activeTrackIds) {
      if (matchedTracks.has(trackId)) continue;
      const trk = this.tracks.get(trackId)!;
      trk.missedFrames += 1;
      trk.center = {
        x: Math.max(0.01, Math.min(0.99, trk.center.x + trk.vx * 0.35)),
        y: Math.max(0.01, Math.min(0.99, trk.center.y + trk.vy * 0.35)),
      };
      if (trk.missedFrames === 2 && trk.hits >= MIN_HITS_TO_CONFIRM) {
        trk.occluded = true;
        this.occlusionEvents += 1;
      }
      if (trk.missedFrames > 14 || (trk.hits < MIN_HITS_TO_CONFIRM && trk.missedFrames > 2)) {
        if (trk.hits >= MIN_HITS_TO_CONFIRM && trk.currentZoneId && trk.zoneEnteredAt !== null) {
          const dwell = Math.max(1, videoTimestampSec - trk.zoneEnteredAt);
          this.recordZoneExit(trk, trk.currentZoneId, dwell, videoTimestampSec, zones);
        }
        this.tracks.delete(trackId);
      }
    }

    // 4. Spatial heatmap accumulation + confirmed shopper reach & stops
    let currentQueueCount = 0;
    const queueZone = zones.find((z) => z.type === 'queue');

    for (const trk of this.tracks.values()) {
      if (trk.missedFrames > 0 || trk.hits < MIN_HITS_TO_CONFIRM) continue;

      const gx = Math.floor(trk.center.x * HEATMAP_COLS);
      const gy = Math.floor(trk.center.y * HEATMAP_ROWS);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx >= 0 && nx < HEATMAP_COLS && ny >= 0 && ny < HEATMAP_ROWS) {
            const weight = dx === 0 && dy === 0 ? 0.42 : 0.16;
            this.heatmap[ny * HEATMAP_COLS + nx] = Math.min(
              100,
              this.heatmap[ny * HEATMAP_COLS + nx] + weight
            );
          }
        }
      }

      // Pass-by Reach check
      for (const z of zones) {
        const stats = this.zoneStats.get(z.id);
        if (!stats || stats.seenTrackIds.has(trk.trackId)) continue;
        const zCenter = polygonCentroid(z.points);
        if (Math.sqrt(distanceSq(trk.center, zCenter)) < 0.17) {
          stats.seenTrackIds.add(trk.trackId);
          stats.impressions += 1;
        }
      }

      // Active Browser stop check (>= 3.5s)
      if (trk.currentZoneId && trk.zoneEnteredAt !== null) {
        const currentDwell = videoTimestampSec - trk.zoneEnteredAt;
        if (
          currentDwell >= ENGAGED_STOP_THRESHOLD_SEC &&
          trk.engagedLoggedForZone !== trk.currentZoneId
        ) {
          trk.engagedLoggedForZone = trk.currentZoneId;
          const stats = this.zoneStats.get(trk.currentZoneId);
          const zoneObj = zones.find((z) => z.id === trk.currentZoneId);
          if (stats && zoneObj) {
            stats.engagedStops += 1;
            this.totalEngagedStops += 1;
            this.pushEvent({
              event_type: 'engaged_stop',
              video_timestamp: Number(videoTimestampSec.toFixed(1)),
              anonymous_track_id: trk.trackId,
              zone_id: zoneObj.id,
              metric_value: Number(currentDwell.toFixed(1)),
              detail: `Shopper #${trk.shortNum} stopped at ${zoneObj.productName} (${zoneObj.brandName})`,
            });
          }
        }
      }

      if (queueZone && trk.currentZoneId === queueZone.id) {
        currentQueueCount += 1;
      }
    }

    // 5. Occupancy & peaks
    const visibleCount = this.getActiveTracks().length;
    const netLineOccupancy = Math.max(0, this.totalEntries - this.totalExits);
    const liveOccupancy = Math.max(visibleCount, netLineOccupancy);

    if (liveOccupancy > this.peakOccupancy) this.peakOccupancy = liveOccupancy;
    if (currentQueueCount > this.peakQueueLength) this.peakQueueLength = currentQueueCount;

    const estQueueWait = this.computeEstimatedQueueWait(videoTimestampSec, currentQueueCount);

    // 6. Heatmap timeline snapshot every 3s
    if (videoTimestampSec - this.lastHeatmapSnapSec >= 3) {
      this.lastHeatmapSnapSec = videoTimestampSec;
      this.heatmapHistory.push({
        videoSeconds: Math.round(videoTimestampSec),
        timeLabel: formatVideoTime(videoTimestampSec),
        grid: Array.from(this.heatmap),
      });
      if (this.heatmapHistory.length > 40) {
        this.heatmapHistory.shift();
      }
    }

    // 7. Queue snapshot event
    if (currentQueueCount > 0 && videoTimestampSec - this.lastQueueEventSec >= 5) {
      this.lastQueueEventSec = videoTimestampSec;
      this.pushEvent({
        event_type: 'queue_snapshot',
        video_timestamp: Number(videoTimestampSec.toFixed(1)),
        anonymous_track_id: null,
        zone_id: queueZone?.id ?? 'ZONE-CHECKOUT',
        metric_value: currentQueueCount,
        detail: `${currentQueueCount} shoppers in checkout queue · est. ${Math.round(estQueueWait)}s wait`,
      });
    }

    // 8. Threshold alerts
    if (
      liveOccupancy >= thresholds.maxOccupancy &&
      videoTimestampSec - this.lastOccupancyAlertSec >= 18
    ) {
      this.lastOccupancyAlertSec = videoTimestampSec;
      const alert: OperationalAlert = {
        id: `ALT-${String(this.alertSeq++).padStart(3, '0')}`,
        severity: liveOccupancy >= thresholds.maxOccupancy + 3 ? 'critical' : 'warning',
        title: 'Store crowding alert',
        description: `Store reached ${liveOccupancy} visitors (alert limit: ${thresholds.maxOccupancy}).`,
        videoTimestamp: Number(videoTimestampSec.toFixed(1)),
        createdAt: new Date().toISOString(),
        zoneId: null,
        metricValue: liveOccupancy,
        thresholdValue: thresholds.maxOccupancy,
        acknowledged: false,
      };
      this.alerts.unshift(alert);
      if (this.alerts.length > 40) this.alerts.length = 40;
      this.pushEvent({
        event_type: 'alert',
        video_timestamp: Number(videoTimestampSec.toFixed(1)),
        anonymous_track_id: null,
        zone_id: null,
        metric_value: liveOccupancy,
        detail: alert.description,
      });
    }

    if (
      currentQueueCount >= thresholds.maxQueueLength &&
      videoTimestampSec - this.lastQueueAlertSec >= 16
    ) {
      this.lastQueueAlertSec = videoTimestampSec;
      const alert: OperationalAlert = {
        id: `ALT-${String(this.alertSeq++).padStart(3, '0')}`,
        severity: currentQueueCount >= thresholds.maxQueueLength + 2 ? 'critical' : 'warning',
        title: 'Checkout walk-out risk',
        description: `${currentQueueCount} shoppers queued (~${Math.round(estQueueWait)}s wait). Open an extra register.`,
        videoTimestamp: Number(videoTimestampSec.toFixed(1)),
        createdAt: new Date().toISOString(),
        zoneId: queueZone?.id ?? 'ZONE-CHECKOUT',
        metricValue: currentQueueCount,
        thresholdValue: thresholds.maxQueueLength,
        acknowledged: false,
      };
      this.alerts.unshift(alert);
      if (this.alerts.length > 40) this.alerts.length = 40;
      this.pushEvent({
        event_type: 'alert',
        video_timestamp: Number(videoTimestampSec.toFixed(1)),
        anonymous_track_id: null,
        zone_id: queueZone?.id ?? 'ZONE-CHECKOUT',
        metric_value: currentQueueCount,
        detail: alert.description,
      });
    }

    // 9. Chart bucket every 2s
    if (videoTimestampSec - this.lastChartSampleSec >= 2) {
      this.lastChartSampleSec = videoTimestampSec;
      this.timeSeries.push({
        timeLabel: formatVideoTime(videoTimestampSec),
        videoSeconds: Math.round(videoTimestampSec),
        occupancy: liveOccupancy,
        entries: this.totalEntries,
        exits: this.totalExits,
        queueLength: currentQueueCount,
        estWaitSeconds: Math.round(estQueueWait),
        engagedStops: this.totalEngagedStops,
      });
      if (this.timeSeries.length > 60) {
        this.timeSeries.shift();
      }
    }
  }

  private evaluateTrackEvents(
    trk: TrackedPerson,
    videoTimestampSec: number,
    zones: StoreZone[],
    countingLine: CountingLine
  ) {
    // Debounced Entry/Exit crossing
    if (videoTimestampSec - trk.lastLineCrossAt >= LINE_DEBOUNCE_SEC) {
      const crossDir = detectLineCrossing(trk.prevCenter, trk.center, countingLine);
      if (crossDir === 'entry') {
        this.totalEntries += 1;
        trk.crossedEntrance = true;
        trk.lastLineCrossAt = videoTimestampSec;
        this.lastLineCrossFlash = { type: 'entry', atSec: videoTimestampSec };
        this.pushEvent({
          event_type: 'entry',
          video_timestamp: Number(videoTimestampSec.toFixed(1)),
          anonymous_track_id: trk.trackId,
          zone_id: countingLine.id,
          metric_value: 1,
          detail: `Visitor #${trk.shortNum} entered store`,
        });
      } else if (crossDir === 'exit') {
        this.totalExits += 1;
        trk.lastLineCrossAt = videoTimestampSec;
        this.lastLineCrossFlash = { type: 'exit', atSec: videoTimestampSec };
        this.pushEvent({
          event_type: 'exit',
          video_timestamp: Number(videoTimestampSec.toFixed(1)),
          anonymous_track_id: trk.trackId,
          zone_id: countingLine.id,
          metric_value: 1,
          detail: `Visitor #${trk.shortNum} exited store`,
        });
      }
    }

    const matchedZone = zones.find((z) => pointInPolygon(trk.center, z.points)) ?? null;
    const nextZoneId = matchedZone ? matchedZone.id : null;

    if (nextZoneId !== trk.currentZoneId) {
      if (trk.currentZoneId && trk.zoneEnteredAt !== null) {
        const dwell = Math.max(0.5, videoTimestampSec - trk.zoneEnteredAt);
        this.recordZoneExit(trk, trk.currentZoneId, dwell, videoTimestampSec, zones);
      }

      if (matchedZone) {
        trk.currentZoneId = matchedZone.id;
        trk.zoneEnteredAt = videoTimestampSec;
        trk.engagedLoggedForZone = null;
        if (matchedZone.type === 'queue') {
          trk.inQueueSince = videoTimestampSec;
        }
        const stats = this.zoneStats.get(matchedZone.id);
        if (stats) {
          stats.visits += 1;
          if (!stats.seenTrackIds.has(trk.trackId)) {
            stats.seenTrackIds.add(trk.trackId);
            stats.impressions += 1;
          }
        }

        this.pushEvent({
          event_type: 'zone_enter',
          video_timestamp: Number(videoTimestampSec.toFixed(1)),
          anonymous_track_id: trk.trackId,
          zone_id: matchedZone.id,
          metric_value: 1,
          detail: `Visitor #${trk.shortNum} approached ${matchedZone.productName}`,
        });
      } else {
        trk.currentZoneId = null;
        trk.zoneEnteredAt = null;
        trk.engagedLoggedForZone = null;
        trk.inQueueSince = null;
      }
    }
  }

  private recordZoneExit(
    trk: TrackedPerson,
    zoneId: string,
    dwellSec: number,
    videoTimestampSec: number,
    zones: StoreZone[]
  ) {
    const zone = zones.find((z) => z.id === zoneId);
    const stats = this.zoneStats.get(zoneId);
    if (stats) {
      stats.dwellSamples.push(dwellSec);
      if (stats.dwellSamples.length > 100) stats.dwellSamples.shift();
      if (dwellSec > stats.maxDwell) stats.maxDwell = dwellSec;
    }

    if (zone?.type === 'queue' && trk.inQueueSince !== null) {
      const waitSec = Math.max(2, videoTimestampSec - trk.inQueueSince);
      this.queueWaitSamples.push(waitSec);
      if (this.queueWaitSamples.length > 40) this.queueWaitSamples.shift();
      trk.inQueueSince = null;
    }

    this.pushEvent({
      event_type: 'zone_exit',
      video_timestamp: Number(videoTimestampSec.toFixed(1)),
      anonymous_track_id: trk.trackId,
      zone_id: zoneId,
      metric_value: Number(dwellSec.toFixed(1)),
      detail: `Visitor #${trk.shortNum} left ${zone?.productName ?? zoneId} (${dwellSec.toFixed(1)}s)`,
    });
  }

  private computeEstimatedQueueWait(videoTimestampSec: number, currentQueueCount: number): number {
    const activeWaits: number[] = [];
    for (const trk of this.getActiveTracks()) {
      if (trk.inQueueSince !== null) {
        activeWaits.push(Math.max(1, videoTimestampSec - trk.inQueueSince));
      }
    }
    if (this.queueWaitSamples.length > 0) {
      const recentAvg =
        this.queueWaitSamples.reduce((a, b) => a + b, 0) / this.queueWaitSamples.length;
      if (activeWaits.length > 0) {
        return Math.max(recentAvg, Math.max(...activeWaits) * 0.9);
      }
      return currentQueueCount > 0 ? recentAvg * (0.7 + currentQueueCount * 0.2) : recentAvg;
    }
    if (activeWaits.length > 0) {
      return Math.max(...activeWaits) + Math.max(0, currentQueueCount - 1) * 7;
    }
    return currentQueueCount * 11;
  }

  public getSnapshot(zones: StoreZone[]): AnalyticsSnapshot {
    const activeTracks = this.getActiveTracks();
    const totalZoneImpressions = zones.reduce(
      (acc, z) => acc + (this.zoneStats.get(z.id)?.impressions ?? 0),
      0
    );

    const rawZoneData = zones.map((z) => {
      const stats = this.zoneStats.get(z.id) ?? {
        impressions: 0,
        engagedStops: 0,
        visits: 0,
        dwellSamples: [],
        maxDwell: 0,
        seenTrackIds: new Set<string>(),
      };
      const currentInZone = activeTracks.filter((t) => t.currentZoneId === z.id);
      const ongoingDwells = currentInZone
        .filter((t) => t.zoneEnteredAt !== null)
        .map((t) => Math.max(1, this.elapsedSeconds - (t.zoneEnteredAt ?? this.elapsedSeconds)));

      const allSamples = [...stats.dwellSamples, ...ongoingDwells];
      const avgDwell =
        allSamples.length > 0 ? allSamples.reduce((a, b) => a + b, 0) / allSamples.length : 0;
      const maxDwell = Math.max(stats.maxDwell, ...ongoingDwells, 0);

      const impressions = Math.max(stats.impressions, stats.visits);
      const captureRate =
        impressions > 0 ? Math.min(100, Math.round((stats.engagedStops / impressions) * 100)) : 0;

      const rawScore = impressions * 3.2 + stats.engagedStops * 6.5 + avgDwell * 1.4;

      return {
        zone: z,
        stats,
        currentCount: currentInZone.length,
        avgDwell,
        maxDwell,
        impressions,
        captureRate,
        rawScore,
      };
    });

    const maxRawScore = Math.max(30, ...rawZoneData.map((d) => d.rawScore));
    const avgReach =
      rawZoneData.length > 0
        ? rawZoneData.reduce((acc, d) => acc + d.impressions, 0) / rawZoneData.length
        : 0;

    const zoneSummaries: ZoneMetricSummary[] = rawZoneData.map((d) => {
      const score =
        d.impressions === 0 ? 0 : Math.min(100, Math.round((d.rawScore / maxRawScore) * 96));
      const { verdict, label, reason } = classifyInvestmentVerdict(
        d.zone.type,
        d.impressions,
        d.captureRate,
        d.avgDwell,
        avgReach
      );

      return {
        zoneId: d.zone.id,
        zoneName: d.zone.name,
        type: d.zone.type,
        color: d.zone.color,
        productName: d.zone.productName,
        brandName: d.zone.brandName,
        skuTag: d.zone.skuTag,
        impressions: d.impressions,
        engagedStops: d.stats.engagedStops,
        captureRatePercent: d.captureRate,
        exposureScore: score,
        investmentVerdict: verdict,
        investmentLabel: label,
        investmentReason: reason,
        visits: d.stats.visits,
        currentCount: d.currentCount,
        avgDwellSeconds: Number(d.avgDwell.toFixed(1)),
        maxDwellSeconds: Number(d.maxDwell.toFixed(1)),
        sharePercent:
          totalZoneImpressions > 0 ? Math.round((d.impressions / totalZoneImpressions) * 100) : 0,
      };
    });

    const queueZone = zoneSummaries.find((z) => z.type === 'queue');
    const currentQueueLength = queueZone?.currentCount ?? 0;
    const netOccupancy = Math.max(0, this.totalEntries - this.totalExits);
    const currentOccupancy = Math.max(activeTracks.length, netOccupancy);

    return {
      storeId: this.storeId,
      storeName: this.storeName,
      cameraId: this.cameraId,
      maxCapacity: this.maxCapacity,
      sourceLabel: this.sourceLabel,
      sourceVideoHash: this.sourceVideoHash,
      modelVersion: this.modelVersion,
      elapsedSeconds: Number(this.elapsedSeconds.toFixed(1)),
      totalEntries: this.totalEntries,
      totalExits: this.totalExits,
      currentOccupancy,
      peakOccupancy: Math.max(this.peakOccupancy, currentOccupancy),
      uniqueTracks: Math.max(0, this.nextTrackNumber - 1),
      totalEngagedStops: this.totalEngagedStops,
      currentQueueLength,
      peakQueueLength: Math.max(this.peakQueueLength, currentQueueLength),
      estQueueWaitSeconds: Math.round(
        this.computeEstimatedQueueWait(this.elapsedSeconds, currentQueueLength)
      ),
      trackingConfidenceAvg:
        this.confidenceCount > 0
          ? Number(((this.confidenceSum / this.confidenceCount) * 100).toFixed(1))
          : 93.2,
      occlusionEvents: this.occlusionEvents,
      zones: zoneSummaries,
      timeSeries: [...this.timeSeries],
      alerts: [...this.alerts],
      corrections: [...this.corrections],
    };
  }
}

function classifyInvestmentVerdict(
  zoneType: 'browse' | 'queue',
  impressions: number,
  captureRate: number,
  avgDwell: number,
  avgReach: number
): { verdict: InvestmentVerdict; label: string; reason: string } {
  if (impressions < 2) {
    return {
      verdict: 'monitor',
      label: 'Collecting Traffic',
      reason: 'Need a few more shoppers before issuing an investment recommendation.',
    };
  }

  if (zoneType === 'queue') {
    if (avgDwell >= 25) {
      return {
        verdict: 'optimize',
        label: 'Monetize Wait & Staff Peak',
        reason: 'Long checkout dwell creates impulse-buy upside, but add a register if wait exceeds 40s.',
      };
    }
    return {
      verdict: 'invest',
      label: 'High-Value Impulse Zone',
      reason: 'Captive queue traffic gives strong visibility for high-margin grab-and-go items.',
    };
  }

  const highReach = impressions >= Math.max(3, avgReach * 0.9);
  const strongStop = captureRate >= 35 || avgDwell >= 7;

  if (highReach && strongStop) {
    return {
      verdict: 'invest',
      label: 'Invest & Expand Space',
      reason: 'High footfall and strong stopping power — prioritize inventory depth and brand sponsorship.',
    };
  }
  if (highReach && !strongStop) {
    return {
      verdict: 'optimize',
      label: 'Fix Signage & Visuals',
      reason: 'Many shoppers walk past without stopping — test eye-level placement, lighting, or promo signage.',
    };
  }
  if (!highReach && strongStop) {
    return {
      verdict: 'relocate',
      label: 'Move to Main Corridor',
      reason: 'Hidden gem: shoppers who find it stop and browse. Relocating to an endcap can multiply reach.',
    };
  }
  return {
    verdict: 'monitor',
    label: 'Low Traffic · Test Promo',
    reason: 'Low reach and brief stops — test directional aisle signage or bundle discounts.',
  };
}

function polygonCentroid(points: Array<{ x: number; y: number }>): { x: number; y: number } {
  if (points.length === 0) return { x: 0.5, y: 0.5 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}
