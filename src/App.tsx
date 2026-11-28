import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AIInsightsView } from './components/AIInsightsView';
import { AnalyticsView } from './components/AnalyticsView';
import { SheetsExportModal } from './components/SheetsExportModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VideoMonitorView } from './components/VideoMonitorView';
import { ZoneStudioView } from './components/ZoneStudioView';
import { STORE_CAMERA_PRESETS, WEEKLY_TRAFFIC_BASELINE } from './data/storePresets';
import {
  renderVisionOverlays,
  RetailCctvSimulator,
  type OverlayOptions,
} from './engine/storeSimulator';
import { HEATMAP_COLS, HEATMAP_ROWS, ShopWatchTrackerEngine } from './engine/tracker';
import { BrowserVisionDetector } from './engine/visionDetector';
import type {
  AIInsightReport,
  AlertThresholds,
  AnalyticsSnapshot,
  CountingLine,
  HeatmapSnapshot,
  NavTab,
  ShopWatchEvent,
  StoreZone,
  TrackedPerson,
  VideoSourceMode,
} from './types/shopwatch';
import { hashFileMetadata } from './utils/canonicalHash';

const SAMPLE_VIDEO_HASH =
  '0x9a31c8e4d720f6b18c4a05e91b2f3d678c094a21e5b8d7f3c6a1204e89f2c5b1';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('monitor');
  const [activeStoreId, setActiveStoreId] = useState<string>(STORE_CAMERA_PRESETS[0].storeId);
  const activePreset =
    STORE_CAMERA_PRESETS.find((p) => p.storeId === activeStoreId) ?? STORE_CAMERA_PRESETS[0];

  const [zones, setZones] = useState<StoreZone[]>(() =>
    structuredClone(STORE_CAMERA_PRESETS[0].zones)
  );
  const [countingLine, setCountingLine] = useState<CountingLine>(() =>
    structuredClone(STORE_CAMERA_PRESETS[0].countingLine)
  );
  const [thresholds, setThresholds] = useState<AlertThresholds>(() =>
    structuredClone(STORE_CAMERA_PRESETS[0].thresholds)
  );

  const [sourceMode, setSourceMode] = useState<VideoSourceMode>('simulation');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [detectorStatus, setDetectorStatus] = useState<string>('Sample Store Feed · Active');
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isRushActive, setIsRushActive] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);

  const [overlays, setOverlays] = useState<OverlayOptions>({
    showDetections: true,
    showZones: true,
    showHeatmap: true,
    showTrails: true,
    privacyBlur: true,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const uploadedObjectUrlRef = useRef<string | null>(null);

  const simulatorRef = useRef<RetailCctvSimulator>(new RetailCctvSimulator('flagship'));
  const detectorRef = useRef<BrowserVisionDetector>(new BrowserVisionDetector());
  const trackerRef = useRef<ShopWatchTrackerEngine>(
    new ShopWatchTrackerEngine({
      storeId: STORE_CAMERA_PRESETS[0].storeId,
      storeName: STORE_CAMERA_PRESETS[0].storeName,
      cameraId: STORE_CAMERA_PRESETS[0].cameraId,
      maxCapacity: STORE_CAMERA_PRESETS[0].maxCapacity,
      sourceLabel: 'Sample Store CCTV (Flagship Market)',
      sourceVideoHash: SAMPLE_VIDEO_HASH,
      modelVersion: 'Shelfie-Vision-v2',
      zones: STORE_CAMERA_PRESETS[0].zones,
    })
  );

  const zonesRef = useRef(zones);
  const lineRef = useRef(countingLine);
  const thresholdsRef = useRef(thresholds);
  const overlaysRef = useRef(overlays);
  const isPlayingRef = useRef(isPlaying);
  const sourceModeRef = useRef(sourceMode);

  useEffect(() => {
    zonesRef.current = zones;
  }, [zones]);
  useEffect(() => {
    lineRef.current = countingLine;
  }, [countingLine]);
  useEffect(() => {
    thresholdsRef.current = thresholds;
  }, [thresholds]);
  useEffect(() => {
    overlaysRef.current = overlays;
  }, [overlays]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    sourceModeRef.current = sourceMode;
  }, [sourceMode]);

  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot>(() =>
    trackerRef.current.getSnapshot(STORE_CAMERA_PRESETS[0].zones)
  );
  const [activeTracks, setActiveTracks] = useState<TrackedPerson[]>([]);
  const [liveHeatmap, setLiveHeatmap] = useState<Float32Array>(
    () => new Float32Array(HEATMAP_COLS * HEATMAP_ROWS)
  );
  const [heatmapHistory, setHeatmapHistory] = useState<HeatmapSnapshot[]>([]);
  const [recentEvents, setRecentEvents] = useState<ShopWatchEvent[]>([]);
  const [insightReport, setInsightReport] = useState<AIInsightReport | null>(null);

  const stopWebcamStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastFrameMs = performance.now();
    let lastUiSyncMs = 0;
    let lastCvDetectMs = 0;
    let cvBusy = false;
    let webcamStartMs = performance.now();

    const loop = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastFrameMs) / 1000);
      lastFrameMs = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const mode = sourceModeRef.current;
      const playing = isPlayingRef.current;

      if (mode === 'simulation') {
        if (playing) {
          const detections = simulatorRef.current.step(dtSec);
          trackerRef.current.step(
            detections,
            simulatorRef.current.getSimTime(),
            zonesRef.current,
            lineRef.current,
            thresholdsRef.current
          );
        }

        if (ctx && canvas) {
          simulatorRef.current.renderStoreFrame(ctx, canvas.width, canvas.height);
          renderVisionOverlays(
            ctx,
            canvas.width,
            canvas.height,
            trackerRef.current.getActiveTracks(),
            zonesRef.current,
            lineRef.current,
            trackerRef.current.getHeatmapGrid(),
            overlaysRef.current,
            trackerRef.current.getLineCrossFlash(),
            simulatorRef.current.getSimTime()
          );
        }
      } else {
        const videoEl = hiddenVideoRef.current;
        if (videoEl && videoEl.readyState >= 2) {
          const videoTs =
            mode === 'upload'
              ? videoEl.currentTime
              : (now - webcamStartMs) / 1000;

          let viewportRect = { x: 0, y: 0, w: 1, h: 1 };

          if (ctx && canvas) {
            ctx.fillStyle = '#0C0B14';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            const vw = videoEl.videoWidth || 960;
            const vh = videoEl.videoHeight || 540;
            const scale = Math.min(canvas.width / vw, canvas.height / vh);
            const dw = vw * scale;
            const dh = vh * scale;
            const dx = (canvas.width - dw) / 2;
            const dy = (canvas.height - dh) / 2;
            ctx.drawImage(videoEl, dx, dy, dw, dh);

            viewportRect = {
              x: dx / canvas.width,
              y: dy / canvas.height,
              w: dw / canvas.width,
              h: dh / canvas.height,
            };

            renderVisionOverlays(
              ctx,
              canvas.width,
              canvas.height,
              trackerRef.current.getActiveTracks(),
              zonesRef.current,
              lineRef.current,
              trackerRef.current.getHeatmapGrid(),
              overlaysRef.current,
              trackerRef.current.getLineCrossFlash(),
              videoTs
            );
          }

          if (playing && !cvBusy && now - lastCvDetectMs > 150) {
            cvBusy = true;
            lastCvDetectMs = now;
            detectorRef.current
              .detectPeople(videoEl, viewportRect)
              .then((detections) => {
                trackerRef.current.step(
                  detections,
                  videoTs,
                  zonesRef.current,
                  lineRef.current,
                  thresholdsRef.current
                );
              })
              .finally(() => {
                cvBusy = false;
              });
          }
        } else if (ctx && canvas) {
          ctx.fillStyle = '#0C0B14';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#A49CC4';
          ctx.font = '500 14px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            mode === 'webcam'
              ? 'Initializing live camera stream...'
              : 'Loading uploaded store video...',
            canvas.width / 2,
            canvas.height / 2
          );
          ctx.textAlign = 'start';
        }
      }

      if (now - lastUiSyncMs > 300) {
        lastUiSyncMs = now;
        setSnapshot(trackerRef.current.getSnapshot(zonesRef.current));
        setActiveTracks(trackerRef.current.getActiveTracks().map((t) => ({ ...t, trail: [...t.trail] })));
        setLiveHeatmap(new Float32Array(trackerRef.current.getHeatmapGrid()));
        setHeatmapHistory([...trackerRef.current.getHeatmapHistory()]);
        setRecentEvents([...trackerRef.current.getEvents()]);
        setIsRushActive(simulatorRef.current.isRushActive());
      }

      rafId = requestAnimationFrame(loop);
    };

    webcamStartMs = performance.now();
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    return () => {
      stopWebcamStream();
      if (uploadedObjectUrlRef.current) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
      }
    };
  }, [stopWebcamStream]);

  const handleSelectStorePreset = (storeId: string) => {
    const preset = STORE_CAMERA_PRESETS.find((p) => p.storeId === storeId);
    if (!preset) return;
    stopWebcamStream();
    setActiveStoreId(preset.storeId);
    const nextZones = structuredClone(preset.zones);
    const nextLine = structuredClone(preset.countingLine);
    const nextThresholds = structuredClone(preset.thresholds);

    setZones(nextZones);
    setCountingLine(nextLine);
    setThresholds(nextThresholds);
    setSourceMode('simulation');
    setWebcamError(null);
    setInsightReport(null);

    simulatorRef.current.setVariant(preset.storeId === 'STR-01' ? 'flagship' : 'express');
    trackerRef.current.updateContext({
      storeId: preset.storeId,
      storeName: preset.storeName,
      cameraId: preset.cameraId,
      maxCapacity: preset.maxCapacity,
      sourceLabel: `Sample Store CCTV (${preset.storeName})`,
      sourceVideoHash: SAMPLE_VIDEO_HASH,
      modelVersion: 'Shelfie-Vision-v2',
    });
    trackerRef.current.reset(nextZones);
    setDetectorStatus('Sample Store Feed · Active');
    setSnapshot(trackerRef.current.getSnapshot(nextZones));
    setRecentEvents([]);
    setHeatmapHistory([]);
  };

  const handleChangeSourceMode = async (mode: VideoSourceMode) => {
    setWebcamError(null);
    if (mode === 'simulation') {
      stopWebcamStream();
      if (hiddenVideoRef.current) {
        hiddenVideoRef.current.pause();
        hiddenVideoRef.current.srcObject = null;
      }
      setSourceMode('simulation');
      setIsPlaying(true);
      simulatorRef.current.reset();
      trackerRef.current.updateContext({
        sourceLabel: `Sample Store CCTV (${activePreset.storeName})`,
        sourceVideoHash: SAMPLE_VIDEO_HASH,
        modelVersion: 'Shelfie-Vision-v2',
      });
      trackerRef.current.reset(zones);
      setDetectorStatus('Sample Store Feed · Active');
      return;
    }

    if (mode === 'webcam') {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Browser camera API is unavailable in this environment.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 960 }, height: { ideal: 540 } },
          audio: false,
        });
        stopWebcamStream();
        mediaStreamRef.current = stream;
        if (hiddenVideoRef.current) {
          hiddenVideoRef.current.src = '';
          hiddenVideoRef.current.srcObject = stream;
          await hiddenVideoRef.current.play();
        }
        setSourceMode('webcam');
        setIsPlaying(true);
        detectorRef.current.resetMotionHistory();
        const engineLabel = await detectorRef.current.ensureLoaded((status) =>
          setDetectorStatus(status)
        );
        setDetectorStatus(engineLabel);
        trackerRef.current.updateContext({
          sourceLabel: 'Live Store Camera / Webcam',
          sourceVideoHash: '0x000000000000000000000000000000000000000000000000000000000000live',
          modelVersion: engineLabel,
        });
        trackerRef.current.reset(zones);
      } catch (err: unknown) {
        setWebcamError(
          err instanceof Error
            ? `Could not access live camera: ${err.message}`
            : 'Camera access was denied or unavailable.'
        );
      }
    }
  };

  const handleVideoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    stopWebcamStream();
    if (uploadedObjectUrlRef.current) {
      URL.revokeObjectURL(uploadedObjectUrlRef.current);
    }

    const objectUrl = URL.createObjectURL(file);
    uploadedObjectUrlRef.current = objectUrl;
    setUploadedFileName(file.name);
    setWebcamError(null);
    setActiveTab('monitor');
    setSourceMode('upload');
    setIsPlaying(true);

    const fileHash = await hashFileMetadata(file);
    detectorRef.current.resetMotionHistory();

    if (hiddenVideoRef.current) {
      hiddenVideoRef.current.srcObject = null;
      hiddenVideoRef.current.src = objectUrl;
      hiddenVideoRef.current.loop = true;
      hiddenVideoRef.current.muted = true;
      await hiddenVideoRef.current.play().catch(() => {});
    }

    const engineLabel = await detectorRef.current.ensureLoaded((status) =>
      setDetectorStatus(status)
    );
    setDetectorStatus(`${engineLabel} · ${file.name}`);

    trackerRef.current.updateContext({
      sourceLabel: `Uploaded Clip: ${file.name}`,
      sourceVideoHash: fileHash,
      modelVersion: engineLabel,
    });
    trackerRef.current.reset(zones);
  };

  const handleTogglePlay = () => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (sourceMode === 'upload' && hiddenVideoRef.current) {
        if (next) void hiddenVideoRef.current.play().catch(() => {});
        else hiddenVideoRef.current.pause();
      }
      return next;
    });
  };

  const handleResetSession = () => {
    setInsightReport(null);
    if (sourceMode === 'simulation') {
      simulatorRef.current.reset();
    } else if (sourceMode === 'upload' && hiddenVideoRef.current) {
      hiddenVideoRef.current.currentTime = 0;
    }
    trackerRef.current.reset(zones);
    setSnapshot(trackerRef.current.getSnapshot(zones));
    setRecentEvents([]);
    setHeatmapHistory([]);
  };

  const handleApplyShelfSuggestion = (zoneIndex: number, productType: string) => {
    setZones((prev) =>
      prev.map((z, idx) =>
        idx === zoneIndex
          ? {
              ...z,
              productName: productType,
              name: productType,
              brandName: productType,
            }
          : z
      )
    );
  };

  const weeklyMatrix = useMemo(() => {
    const liveBoost = snapshot.totalEntries;
    return WEEKLY_TRAFFIC_BASELINE.map((row) => {
      const hourly = row.hourly.map((val, idx) =>
        row.day === 'Fri' && idx === 4 ? val + liveBoost : val
      );
      const rowTotal = hourly.reduce((a, b) => a + b, 0);
      return { day: row.day, hourly, rowTotal };
    });
  }, [snapshot.totalEntries]);

  const unacknowledgedAlerts = snapshot.alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="min-h-screen flex bg-[#101019] text-[#F5F3FF]">
      <video ref={hiddenVideoRef} playsInline muted className="hidden" />
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        onChange={handleVideoFileSelected}
        className="hidden"
      />

      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        presets={STORE_CAMERA_PRESETS}
        activePreset={activePreset}
        onSelectPreset={handleSelectStorePreset}
        sourceMode={sourceMode}
        unacknowledgedAlerts={unacknowledgedAlerts}
      />

      <div className="flex-1 flex flex-col min-w-0 bg-[radial-gradient(ellipse_at_top_right,rgba(139,53,255,0.08),transparent_45%),radial-gradient(ellipse_at_bottom_left,rgba(57,255,136,0.05),transparent_40%)]">
        <TopBar
          activeTab={activeTab}
          activePreset={activePreset}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onOpenSheetsExport={() => setShowExportModal(true)}
        />

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          <div className={activeTab === 'monitor' ? 'block' : 'hidden'}>
            <VideoMonitorView
              canvasRef={canvasRef}
              sourceMode={sourceMode}
              onChangeSourceMode={(mode) => void handleChangeSourceMode(mode)}
              onTriggerUpload={() => fileInputRef.current?.click()}
              uploadedFileName={uploadedFileName}
              detectorStatus={detectorStatus}
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              onResetSession={handleResetSession}
              onTriggerRush={() => {
                simulatorRef.current.triggerRushSurge(18);
                setIsRushActive(true);
              }}
              isRushActive={isRushActive}
              overlays={overlays}
              onToggleOverlay={(key) =>
                setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))
              }
              snapshot={snapshot}
              activeTracks={activeTracks}
              zones={zones}
              countingLine={countingLine}
              liveHeatmap={liveHeatmap}
              heatmapHistory={heatmapHistory}
              recentEvents={recentEvents}
              onOpenZoneStudio={() => setActiveTab('zones')}
              onAcknowledgeAlert={(id) => {
                trackerRef.current.acknowledgeAlert(id);
                setSnapshot(trackerRef.current.getSnapshot(zones));
              }}
              onApplyShelfSuggestion={handleApplyShelfSuggestion}
              webcamError={webcamError}
            />
          </div>

          {activeTab === 'zones' && (
            <ZoneStudioView
              sourceCanvasRef={canvasRef}
              zones={zones}
              onChangeZones={setZones}
              countingLine={countingLine}
              onChangeCountingLine={setCountingLine}
              thresholds={thresholds}
              onChangeThresholds={setThresholds}
              onResetDefaults={() => {
                setZones(structuredClone(activePreset.zones));
                setCountingLine(structuredClone(activePreset.countingLine));
                setThresholds(structuredClone(activePreset.thresholds));
              }}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              snapshot={snapshot}
              weeklyMatrix={weeklyMatrix}
              onOpenSheetsExport={() => setShowExportModal(true)}
            />
          )}

          {activeTab === 'insights' && (
            <AIInsightsView
              snapshot={snapshot}
              recentEvents={recentEvents}
              insightReport={insightReport}
              onUpdateInsightReport={setInsightReport}
            />
          )}
        </main>
      </div>

      <SheetsExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        snapshot={snapshot}
        weeklyMatrix={weeklyMatrix}
      />
    </div>
  );
}
