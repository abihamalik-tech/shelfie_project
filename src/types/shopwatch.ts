export type NavTab = 'monitor' | 'zones' | 'analytics' | 'insights';

export type VideoSourceMode = 'simulation' | 'upload' | 'webcam';

export type InvestmentVerdict = 'invest' | 'optimize' | 'relocate' | 'monitor';

export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface BoundingBox {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
}

export interface StoreZone {
  id: string;
  name: string;
  type: 'browse' | 'queue';
  color: string;
  productName: string;
  brandName: string;
  skuTag: string;
  points: Point2D[];
}

export interface CountingLine {
  id: string;
  name: string;
  start: Point2D;
  end: Point2D;
  entryDirection: 'positive' | 'negative';
}

export interface AlertThresholds {
  maxOccupancy: number;
  maxQueueLength: number;
  maxQueueWaitSec: number;
}

export interface StoreCameraPreset {
  storeId: string;
  storeName: string;
  cameraId: string;
  cameraLabel: string;
  location: string;
  maxCapacity: number;
  zones: StoreZone[];
  countingLine: CountingLine;
  thresholds: AlertThresholds;
}

export type ShopWatchEventType =
  | 'entry'
  | 'exit'
  | 'zone_enter'
  | 'zone_exit'
  | 'engaged_stop'
  | 'queue_snapshot'
  | 'alert'
  | 'manual_correction';

export interface ShopWatchEvent {
  event_id: string;
  store_id: string;
  camera_id: string;
  event_type: ShopWatchEventType;
  video_timestamp: number;
  processing_timestamp: string;
  anonymous_track_id: string | null;
  zone_id: string | null;
  metric_value: number;
  source_video_hash: string;
  model_version: string;
  detail: string;
}

export interface TrackedPerson {
  trackId: string;
  shortNum: number;
  bbox: BoundingBox;
  center: Point2D;
  prevCenter: Point2D;
  vx: number;
  vy: number;
  confidence: number;
  hits: number;
  trail: Point2D[];
  currentZoneId: string | null;
  zoneEnteredAt: number | null;
  engagedLoggedForZone: string | null;
  inQueueSince: number | null;
  firstSeenAt: number;
  lastSeenAt: number;
  lastLineCrossAt: number;
  missedFrames: number;
  occluded: boolean;
  crossedEntrance: boolean;
}

export interface ZoneMetricSummary {
  zoneId: string;
  zoneName: string;
  type: 'browse' | 'queue';
  color: string;
  productName: string;
  brandName: string;
  skuTag: string;
  impressions: number; // Shoppers Reached
  engagedStops: number; // Active Browsers (>= 3.5s)
  captureRatePercent: number; // Stopping Power %
  exposureScore: number; // Display Impact Score (0-100)
  investmentVerdict: InvestmentVerdict;
  investmentLabel: string;
  investmentReason: string;
  visits: number;
  currentCount: number;
  avgDwellSeconds: number;
  maxDwellSeconds: number;
  sharePercent: number;
}

export interface HeatmapSnapshot {
  videoSeconds: number;
  timeLabel: string;
  grid: number[];
}

export interface TimeSeriesPoint {
  timeLabel: string;
  videoSeconds: number;
  occupancy: number;
  entries: number;
  exits: number;
  queueLength: number;
  estWaitSeconds: number;
  engagedStops: number;
}

export interface OperationalAlert {
  id: string;
  severity: 'warning' | 'critical';
  title: string;
  description: string;
  videoTimestamp: number;
  createdAt: string;
  zoneId: string | null;
  metricValue: number;
  thresholdValue: number;
  acknowledged: boolean;
}

export interface ManualCorrection {
  id: string;
  timestamp: string;
  field: 'entries' | 'exits';
  delta: number;
  reason: string;
  reviewer: string;
}

export interface AnalyticsSnapshot {
  storeId: string;
  storeName: string;
  cameraId: string;
  maxCapacity: number;
  sourceLabel: string;
  sourceVideoHash: string;
  modelVersion: string;
  elapsedSeconds: number;
  totalEntries: number;
  totalExits: number;
  currentOccupancy: number;
  peakOccupancy: number;
  uniqueTracks: number;
  totalEngagedStops: number;
  currentQueueLength: number;
  peakQueueLength: number;
  estQueueWaitSeconds: number;
  trackingConfidenceAvg: number;
  occlusionEvents: number;
  zones: ZoneMetricSummary[];
  timeSeries: TimeSeriesPoint[];
  alerts: OperationalAlert[];
  corrections: ManualCorrection[];
}

export interface ShelfScanItem {
  displayName: string;
  category: string;
  estimatedPosition: string;
  visibilityAssessment: string;
  suggestedAction: string;
}

export interface ShelfScanResult {
  sceneSummary: string;
  detectedDisplays: ShelfScanItem[];
  caveat: string;
  scannedAt: string;
  modelUsed: string;
}

export interface MeasuredFact {
  metric: string;
  value: string;
  observation: string;
}

export interface OperationalRecommendation {
  title: string;
  priority: 'High' | 'Medium' | 'Low';
  hypothesis: string;
  action: string;
  citedMetrics: string[];
  confidenceNote: string;
}

export interface AIInsightReport {
  executiveSummary: string;
  measuredFacts: MeasuredFact[];
  hypothesesAndRecommendations: OperationalRecommendation[];
  methodologyCaveats: string[];
  generatedAt: string;
  modelUsed: string;
}

export interface CanonicalAnalyticsReport {
  schemaVersion: string;
  reportId: string;
  storeRef: string;
  cameraId: string;
  periodStart: string;
  periodEnd: string;
  sourceVideoHash: string;
  modelVersion: string;
  metrics: {
    totalEntries: number;
    totalExits: number;
    peakOccupancy: number;
    uniqueAnonymousTracks: number;
    totalEngagedStops: number;
    peakQueueLength: number;
    estimatedQueueWaitSeconds: number;
    alertCount: number;
    manualCorrectionsCount: number;
  };
  productExposure: Array<{
    zoneId: string;
    zoneName: string;
    productName: string;
    brandName: string;
    skuTag: string;
    impressions: number;
    engagedStops: number;
    captureRatePercent: number;
    estimatedAvgDwellSeconds: number;
    exposureScore: number;
  }>;
  privacyAttestation: string;
}

export interface ApprovalRecord {
  approvalId: string;
  status: 'APPROVED' | 'CORRECTION_NOTED' | 'FLAGGED_FOR_REVIEW';
  reviewer: string;
  note: string;
  timestamp: string;
  txHash: string;
}

export interface AuditRecord {
  reportId: string;
  reportHash: string;
  storeRef: string;
  periodStart: string;
  periodEnd: string;
  submitterWallet: string;
  network: string;
  isFallbackLedger: boolean;
  txHash: string;
  blockNumber: number;
  registeredAt: string;
  canonicalReport: CanonicalAnalyticsReport;
  approvals: ApprovalRecord[];
}

export interface VerificationResult {
  reportId: string;
  verified: boolean;
  registeredHash: string | null;
  computedHash: string;
  network: string;
  registeredAt: string | null;
  txHash: string | null;
  diffs: Array<{
    path: string;
    registeredValue: string;
    submittedValue: string;
  }>;
}
