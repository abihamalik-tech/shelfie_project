import {
  AlertTriangle,
  Camera,
  Eye,
  EyeOff,
  Flame,
  Grid2x2,
  Pause,
  Play,
  RotateCcw,
  ScanSearch,
  Shield,
  Sliders,
  Upload,
  Users,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { useState, type RefObject } from 'react';
import type { OverlayOptions } from '../engine/storeSimulator';
import type {
  AnalyticsSnapshot,
  CountingLine,
  HeatmapSnapshot,
  ShelfScanResult,
  ShopWatchEvent,
  StoreZone,
  TrackedPerson,
  VideoSourceMode,
} from '../types/shopwatch';
import { formatVideoTime } from '../utils/canonicalHash';
import { MultiCameraWall } from './MultiCameraWall';
import { StoreFloorMinimap } from './StoreFloorMinimap';
import { ThermalHeatmapPanel } from './ThermalHeatmapPanel';

interface VideoMonitorViewProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  sourceMode: VideoSourceMode;
  onChangeSourceMode: (mode: VideoSourceMode) => void;
  onTriggerUpload: () => void;
  uploadedFileName: string | null;
  detectorStatus: string;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onResetSession: () => void;
  onTriggerRush: () => void;
  isRushActive: boolean;
  overlays: OverlayOptions;
  onToggleOverlay: (key: keyof OverlayOptions) => void;
  snapshot: AnalyticsSnapshot;
  activeTracks: TrackedPerson[];
  zones: StoreZone[];
  countingLine: CountingLine;
  liveHeatmap: Float32Array;
  heatmapHistory: HeatmapSnapshot[];
  recentEvents: ShopWatchEvent[];
  onOpenZoneStudio: () => void;
  onAcknowledgeAlert: (id: string) => void;
  onApplyShelfSuggestion: (zoneIndex: number, productType: string) => void;
  webcamError: string | null;
}

export function VideoMonitorView({
  canvasRef,
  sourceMode,
  onChangeSourceMode,
  onTriggerUpload,
  uploadedFileName,
  detectorStatus,
  isPlaying,
  onTogglePlay,
  onResetSession,
  onTriggerRush,
  isRushActive,
  overlays,
  onToggleOverlay,
  snapshot,
  activeTracks,
  zones,
  countingLine,
  liveHeatmap,
  heatmapHistory,
  recentEvents,
  onOpenZoneStudio,
  onAcknowledgeAlert,
  onApplyShelfSuggestion,
  webcamError,
}: VideoMonitorViewProps) {
  const [viewLayout, setViewLayout] = useState<'single' | 'wall'>('single');
  const [rightTab, setRightTab] = useState<'leaderboard' | 'events'>('leaderboard');

  // Multimodal Gemini AI Shelf Scanner state
  const [scanningShelf, setScanningShelf] = useState(false);
  const [shelfScanResult, setShelfScanResult] = useState<ShelfScanResult | null>(null);
  const [shelfScanError, setShelfScanError] = useState<string | null>(null);
  const [appliedScanIdx, setAppliedScanIdx] = useState<number | null>(null);

  const unackedAlerts = snapshot.alerts.filter((a) => !a.acknowledged);
  const rankedProducts = [...snapshot.zones].sort((a, b) => b.exposureScore - a.exposureScore);
  const topProduct = rankedProducts[0];
  const occupancyPct = Math.min(
    100,
    Math.round((snapshot.currentOccupancy / Math.max(1, snapshot.maxCapacity)) * 100)
  );

  const handleScanShelvesWithAI = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setScanningShelf(true);
    setShelfScanError(null);
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const res = await fetch('/api/vision/scan-shelf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: 'image/jpeg',
          storeContext: `${snapshot.storeName} (${snapshot.cameraId}) · ${snapshot.sourceLabel}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to scan shelves.');
      }
      setShelfScanResult(data as ShelfScanResult);
    } catch (err: unknown) {
      setShelfScanError(err instanceof Error ? err.message : 'Unable to scan frame with AI.');
    } finally {
      setScanningShelf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top 4 Executive Retail KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SciFiKpiCard
          label="Store Footfall"
          primary={`${snapshot.totalEntries} entered · ${snapshot.totalExits} exited`}
          subline={`${snapshot.uniqueTracks} total visitors counted`}
          accentText={`${snapshot.totalEngagedStops} active browsers`}
          accentTone="green"
        />
        <SciFiKpiCard
          label="Top Product Type"
          primary={topProduct && topProduct.impressions > 0 ? topProduct.productName : 'Scanning shelves...'}
          subline={
            topProduct
              ? `${topProduct.impressions} reached · ${topProduct.captureRatePercent}% stop rate`
              : 'Waiting for shopper flow'
          }
          accentText={topProduct ? `Impact ${topProduct.exposureScore}/100` : 'Impact 0/100'}
          accentTone="lime"
        />
        <SciFiKpiCard
          label="Checkout Wait Risk"
          primary={`${snapshot.currentQueueLength} waiting · ~${snapshot.estQueueWaitSeconds}s`}
          subline={`Peak line: ${snapshot.peakQueueLength} shoppers`}
          accentText={snapshot.currentQueueLength >= 4 ? 'Walk-Out Risk' : 'Smooth Flow'}
          accentTone={snapshot.currentQueueLength >= 4 ? 'lime' : 'green'}
        />
        <SciFiKpiCard
          label="Active Store Capacity"
          primary={`${snapshot.currentOccupancy} / ${snapshot.maxCapacity}`}
          subline={`Peak ${snapshot.peakOccupancy} shoppers · ${occupancyPct}% full`}
          accentText={occupancyPct >= 75 ? 'Busy Floor' : 'Comfortable'}
          accentTone={occupancyPct >= 75 ? 'lavender' : 'muted'}
        />
      </div>

      {/* Source Switcher + Command Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#26213C]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#171525] border border-[#2A2542] rounded-lg">
            <button
              type="button"
              onClick={() => onChangeSourceMode('simulation')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium rounded-md transition-colors whitespace-nowrap ${
                sourceMode === 'simulation'
                  ? 'bg-[#8B35FF]/25 text-[#F5F3FF] border border-[#8B35FF]/40'
                  : 'text-[#9B93BC] hover:text-[#F5F3FF] border border-transparent'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              Sample CCTV
            </button>
            <button
              type="button"
              onClick={onTriggerUpload}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium rounded-md transition-colors whitespace-nowrap ${
                sourceMode === 'upload'
                  ? 'bg-[#8B35FF]/25 text-[#F5F3FF] border border-[#8B35FF]/40'
                  : 'text-[#9B93BC] hover:text-[#F5F3FF] border border-transparent'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              {uploadedFileName ? `Clip: ${uploadedFileName.slice(0, 16)}` : 'Upload Video'}
            </button>
            <button
              type="button"
              onClick={() => onChangeSourceMode('webcam')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium rounded-md transition-colors whitespace-nowrap ${
                sourceMode === 'webcam'
                  ? 'bg-[#8B35FF]/25 text-[#F5F3FF] border border-[#8B35FF]/40'
                  : 'text-[#9B93BC] hover:text-[#F5F3FF] border border-transparent'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Live Webcam
            </button>
          </div>

          <button
            type="button"
            onClick={() => setViewLayout((v) => (v === 'single' ? 'wall' : 'single'))}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
              viewLayout === 'wall'
                ? 'bg-[#8B35FF]/20 border-[#8B35FF]/50 text-[#BD5CFF]'
                : 'bg-[#171525] border-[#2A2542] text-[#D8D3F0] hover:bg-[#1E1A32]'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" />
            {viewLayout === 'wall' ? '4-Cam Wall Active' : '4-Cam Wall'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleScanShelvesWithAI}
            disabled={scanningShelf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-[#BD5CFF] bg-[#8B35FF]/15 border border-[#8B35FF]/40 rounded-lg hover:bg-[#8B35FF]/25 hover:text-[#F5F3FF] disabled:opacity-50 transition-all whitespace-nowrap"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            {scanningShelf ? 'Scanning Frame...' : 'AI Shelf Scanner'}
          </button>

          {sourceMode === 'simulation' && (
            <button
              type="button"
              onClick={onTriggerRush}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium rounded-lg border transition-all whitespace-nowrap ${
                isRushActive
                  ? 'bg-[#B6FF00]/15 border-[#B6FF00]/45 text-[#B6FF00]'
                  : 'bg-[#171525] border-[#2A2542] text-[#D8D3F0] hover:bg-[#1E1A32]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              {isRushActive ? 'Rush Surge Active' : 'Simulate Rush'}
            </button>
          )}

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-[#E6E1FF] bg-[#171525] border border-[#2A2542] rounded-lg hover:bg-[#1E1A32] transition-colors whitespace-nowrap"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            onClick={onResetSession}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-[#9B93BC] bg-[#171525] border border-[#2A2542] rounded-lg hover:bg-[#1E1A32] hover:text-[#F5F3FF] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {webcamError && (
        <div className="p-3.5 bg-rose-950/45 border border-rose-500/40 rounded-lg text-[13px] text-rose-200 flex items-center justify-between gap-4">
          <span>{webcamError}</span>
          <button
            type="button"
            onClick={() => onChangeSourceMode('simulation')}
            className="text-[12.5px] font-medium underline whitespace-nowrap"
          >
            Return to Sample CCTV
          </button>
        </div>
      )}

      {/* AI Shelf Scanner Result Panel */}
      {(shelfScanError || shelfScanResult) && (
        <div className="bg-[#171525] border border-[#8B35FF]/45 rounded-xl p-5 space-y-3 shadow-[0_0_24px_rgba(139,53,255,0.12)]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-[14.5px] font-semibold text-[#F5F3FF]">
                AI Shelf & Product Type Detection
              </h3>
              <p className="text-[12.5px] text-[#9B93BC] mt-0.5">
                {shelfScanResult ? shelfScanResult.sceneSummary : shelfScanError}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShelfScanResult(null);
                setShelfScanError(null);
              }}
              className="text-[#9B93BC] hover:text-[#F5F3FF] p-1"
              aria-label="Close shelf scanner result"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {shelfScanResult && shelfScanResult.detectedDisplays.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {shelfScanResult.detectedDisplays.slice(0, 4).map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 bg-[#12101D] border border-[#2A2542] rounded-lg flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="text-[13px] font-semibold text-[#F5F3FF]">
                      {item.category || item.displayName}
                    </div>
                    <div className="text-[11.5px] text-[#9B93BC] mt-0.5">
                      {item.estimatedPosition}
                    </div>
                    <p className="text-[12px] text-[#D8D3F0] mt-2 leading-snug">
                      {item.visibilityAssessment}
                    </p>
                  </div>
                  {zones[idx] && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyShelfSuggestion(idx, item.category || item.displayName);
                        setAppliedScanIdx(idx);
                      }}
                      className="text-[12px] font-medium text-[#39FF88] hover:text-[#B6FF00] text-left"
                    >
                      {appliedScanIdx === idx
                        ? `Applied to Zone ${idx + 1}`
                        : `Apply type to Zone ${idx + 1} →`}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {shelfScanResult && (
            <p className="text-[11.5px] text-[#7D75A6]">{shelfScanResult.caveat}</p>
          )}
        </div>
      )}

      {/* Primary Viewport Row: Live Annotated Scanner (8 cols) + Product Type Ranking (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 flex flex-col">
          <div
            className={
              viewLayout === 'single'
                ? 'bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden flex flex-col flex-1 shadow-[0_0_28px_rgba(139,53,255,0.08)]'
                : 'hidden'
            }
          >
            <div className="px-4 py-3 border-b border-[#2A2542] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[13px] min-w-0">
                <span className="font-semibold text-[#F5F3FF] whitespace-nowrap">
                  Live Store Vision Scanner
                </span>
                <span className="text-[#4E4573]" aria-hidden="true">·</span>
                <span className="text-[12.5px] text-[#9B93BC] truncate">
                  {detectorStatus}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[12px] font-mono tabular-nums text-[#9B93BC]">
                <span className={isPlaying ? 'text-[#39FF88]' : 'text-[#B6FF00]'}>
                  {isPlaying ? 'Scanning' : 'Paused'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatVideoTime(snapshot.elapsedSeconds)}</span>
              </div>
            </div>

            <div className="relative bg-[#0C0B14] aspect-video w-full overflow-hidden">
              <canvas
                ref={canvasRef}
                width={960}
                height={540}
                className="w-full h-full object-contain block"
              />
            </div>

            <div className="px-4 py-3 bg-[#131120] border-t border-[#2A2542] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <OverlayToggleButton
                  active={overlays.showDetections}
                  onClick={() => onToggleOverlay('showDetections')}
                  label="Shoppers"
                  icon={<Users className="w-3.5 h-3.5" />}
                />
                <OverlayToggleButton
                  active={overlays.showZones}
                  onClick={() => onToggleOverlay('showZones')}
                  label="Product Types"
                  icon={<Sliders className="w-3.5 h-3.5" />}
                />
                <OverlayToggleButton
                  active={overlays.showHeatmap}
                  onClick={() => onToggleOverlay('showHeatmap')}
                  label="Heatmap"
                  icon={<Flame className="w-3.5 h-3.5" />}
                />
                <OverlayToggleButton
                  active={overlays.showTrails}
                  onClick={() => onToggleOverlay('showTrails')}
                  label="Flow Paths"
                  icon={
                    overlays.showTrails ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )
                  }
                />
                <OverlayToggleButton
                  active={overlays.privacyBlur}
                  onClick={() => onToggleOverlay('privacyBlur')}
                  label="Privacy Blur"
                  icon={<Shield className="w-3.5 h-3.5" />}
                />
              </div>

              <button
                type="button"
                onClick={onOpenZoneStudio}
                className="text-[12.5px] font-medium text-[#BD5CFF] hover:text-[#D18BFF] hover:underline whitespace-nowrap"
              >
                Edit Product Types →
              </button>
            </div>
          </div>

          {viewLayout === 'wall' && (
            <MultiCameraWall
              sourceCanvasRef={canvasRef}
              snapshot={snapshot}
              onFocusSingleCamera={() => setViewLayout('single')}
            />
          )}
        </div>

        {/* Right 4 Cols: Product Type Ranking + Live Activity Switcher */}
        <div className="xl:col-span-4 bg-[#171525] border border-[#2A2542] rounded-xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[#2A2542] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-[#12101D] border border-[#2A2542] rounded-lg">
              <button
                type="button"
                onClick={() => setRightTab('leaderboard')}
                className={`px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  rightTab === 'leaderboard'
                    ? 'bg-[#8B35FF]/25 text-[#F5F3FF]'
                    : 'text-[#9B93BC] hover:text-[#F5F3FF]'
                }`}
              >
                Product Types
              </button>
              <button
                type="button"
                onClick={() => setRightTab('events')}
                className={`px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  rightTab === 'events'
                    ? 'bg-[#8B35FF]/25 text-[#F5F3FF]'
                    : 'text-[#9B93BC] hover:text-[#F5F3FF]'
                }`}
              >
                Activity ({recentEvents.length})
              </button>
            </div>
          </div>

          {/* Unacknowledged Alerts Strip */}
          {unackedAlerts.length > 0 && (
            <div className="p-3 bg-[#B6FF00]/8 border-b border-[#B6FF00]/30 space-y-2">
              {unackedAlerts.slice(0, 1).map((alert) => (
                <div key={alert.id} className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#B6FF00]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{alert.title}</span>
                    </div>
                    <p className="text-[12px] text-[#E6E1FF]/85 mt-0.5 leading-snug">
                      {alert.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAcknowledgeAlert(alert.id)}
                    className="text-[11.5px] font-medium text-[#B6FF00] underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              ))}
            </div>
          )}

          {rightTab === 'leaderboard' ? (
            <div className="flex-1 divide-y divide-[#25203B] overflow-y-auto max-h-[420px]">
              {rankedProducts.map((z, idx) => {
                const verdictTone =
                  z.investmentVerdict === 'invest'
                    ? 'text-[#39FF88]'
                    : z.investmentVerdict === 'optimize'
                      ? 'text-[#B6FF00]'
                      : z.investmentVerdict === 'relocate'
                        ? 'text-[#BD5CFF]'
                        : 'text-[#9B93BC]';

                return (
                  <div key={z.zoneId} className="p-4 space-y-2 hover:bg-[#1E1A32]/65 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-[#F5F3FF] truncate">
                          {idx + 1}. {z.productName}
                        </div>
                        <div className={`text-[12px] font-medium mt-0.5 truncate ${verdictTone}`}>
                          {z.investmentLabel}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums text-[15px] font-bold text-[#F5F3FF]">
                          {z.exposureScore}
                          <span className="text-[11px] font-normal text-[#7E76A6]">/100</span>
                        </div>
                        <div className="text-[11px] text-[#9B93BC]">Impact</div>
                      </div>
                    </div>

                    <div className="h-1.5 w-full bg-[#241F3A] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, z.exposureScore)}%`,
                          backgroundColor: z.color,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11.5px] font-mono tabular-nums text-[#9B93BC]">
                      <span>{z.impressions} reached · {z.engagedStops} stopped</span>
                      <span className="text-[#E6E1FF]">{z.captureRatePercent}% stop · {z.avgDwellSeconds.toFixed(1)}s</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto divide-y divide-[#25203B] max-h-[420px]">
              {recentEvents.length === 0 ? (
                <div className="p-6 text-center text-[13px] text-[#9B93BC]">
                  Watching shopper traffic across product types...
                </div>
              ) : (
                recentEvents.slice(0, 24).map((evt) => (
                  <div key={evt.event_id} className="px-4 py-2.5 hover:bg-[#1E1A32]/65 transition-colors">
                    <div className="flex items-center justify-between gap-2 text-[11.5px] font-mono tabular-nums text-[#9B93BC]">
                      <span
                        className={`font-medium ${
                          evt.event_type === 'engaged_stop'
                            ? 'text-[#39FF88]'
                            : evt.event_type === 'alert'
                              ? 'text-[#B6FF00]'
                              : 'text-[#D8D3F0]'
                        }`}
                      >
                        {formatEventTypeLabel(evt.event_type)}
                      </span>
                      <span>{formatVideoTime(evt.video_timestamp)}</span>
                    </div>
                    <p className="text-[12.5px] text-[#D8D3F0] mt-0.5 leading-snug">
                      {evt.detail}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="px-4 py-2.5 bg-[#131120] border-t border-[#2A2542] text-[11.5px] text-[#9B93BC] flex items-center justify-between gap-2">
            <span>Key: Reached = walked past</span>
            <span>Stopped = browsed ≥ 3.5s</span>
          </div>
        </div>
      </div>

      {/* Tactical Row: Synchronized 2D Store Floor Minimap + Standalone Thermal Heatmap Scrubber */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <StoreFloorMinimap
          zones={zones}
          countingLine={countingLine}
          tracks={activeTracks}
          totalEntries={snapshot.totalEntries}
          totalExits={snapshot.totalExits}
        />
        <ThermalHeatmapPanel
          liveHeatmap={liveHeatmap}
          history={heatmapHistory}
          zones={zones}
        />
      </div>
    </div>
  );
}

function SciFiKpiCard({
  label,
  primary,
  subline,
  accentText,
  accentTone,
}: {
  label: string;
  primary: string;
  subline: string;
  accentText: string;
  accentTone: 'green' | 'lime' | 'lavender' | 'muted';
}) {
  const toneClass =
    accentTone === 'green'
      ? 'text-[#39FF88]'
      : accentTone === 'lime'
        ? 'text-[#B6FF00]'
        : accentTone === 'lavender'
          ? 'text-[#BD5CFF]'
          : 'text-[#9B93BC]';

  return (
    <div className="bg-[#171525] border border-[#2A2542] rounded-xl p-5 flex flex-col justify-between bg-gradient-to-b from-[#1C1930]/60 to-[#171525]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-[#A49CC4]">{label}</span>
        <span className={`text-[12px] font-mono tabular-nums font-medium whitespace-nowrap ${toneClass}`}>
          {accentText}
        </span>
      </div>
      <div className="mt-2 font-display text-[20px] font-bold tracking-tight text-[#F5F3FF] tabular-nums truncate">
        {primary}
      </div>
      <div className="mt-1 text-[12px] text-[#9B93BC] truncate tabular-nums">{subline}</div>
    </div>
  );
}

function OverlayToggleButton({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium rounded-md border transition-colors whitespace-nowrap ${
        active
          ? 'bg-[#8B35FF]/20 text-[#F5F3FF] border-[#8B35FF]/45'
          : 'bg-[#171525] text-[#9B93BC] border-[#2A2542] hover:text-[#F5F3FF] hover:bg-[#1E1A32]'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function formatEventTypeLabel(type: ShopWatchEvent['event_type']): string {
  switch (type) {
    case 'entry':
      return 'Store Entry';
    case 'exit':
      return 'Store Exit';
    case 'zone_enter':
      return 'Section Pass-by';
    case 'zone_exit':
      return 'Left Section';
    case 'engaged_stop':
      return 'Active Browser';
    case 'queue_snapshot':
      return 'Queue Check';
    case 'alert':
      return 'Queue Alert';
    case 'manual_correction':
      return 'Adjustment';
  }
}
