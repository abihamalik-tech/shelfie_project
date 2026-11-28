import { useEffect, useRef, useState } from 'react';
import { renderThermalHeatmap } from '../engine/storeSimulator';
import type { HeatmapSnapshot, StoreZone } from '../types/shopwatch';

interface ThermalHeatmapPanelProps {
  liveHeatmap: Float32Array;
  history: HeatmapSnapshot[];
  zones: StoreZone[];
}

export function ThermalHeatmapPanel({
  liveHeatmap,
  history,
  zones,
}: ThermalHeatmapPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);

  const effectiveIndex =
    scrubIndex !== null && history.length > 0
      ? Math.min(scrubIndex, history.length - 1)
      : null;

  const activeGrid =
    effectiveIndex !== null && history[effectiveIndex]
      ? history[effectiveIndex].grid
      : liveHeatmap;

  const activeTimeLabel =
    effectiveIndex !== null && history[effectiveIndex]
      ? `Replay ${history[effectiveIndex].timeLabel}`
      : 'Live Cumulative';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#0D0C17';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(139, 53, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    renderThermalHeatmap(ctx, w, h, activeGrid, 1.35);

    for (const z of zones) {
      if (z.points.length < 3) continue;
      ctx.save();
      ctx.beginPath();
      z.points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * w, p.y * h);
        else ctx.lineTo(p.x * w, p.y * h);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(237, 233, 254, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const anchor = z.points[0];
      ctx.font = '600 10px "Inter", sans-serif';
      ctx.fillStyle = 'rgba(245, 243, 255, 0.88)';
      ctx.fillText(z.productName.slice(0, 22), anchor.x * w + 5, anchor.y * h + 13);
      ctx.restore();
    }
  }, [activeGrid, zones, liveHeatmap, history.length]);

  return (
    <div className="bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden flex flex-col h-full">
      <div className="px-4 py-3 border-b border-[#2A2542] flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-[14px] font-semibold text-[#F5F3FF]">
            Thermal Exposure Map
          </h3>
          <p className="text-[11.5px] text-[#9B93BC]">
            Cumulative shelf density & hotspot time scrubber
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono tabular-nums text-[11.5px] text-[#D8D3F0]">
            {activeTimeLabel}
          </span>
          {effectiveIndex !== null && (
            <button
              type="button"
              onClick={() => setScrubIndex(null)}
              className="text-[11.5px] font-medium text-[#39FF88] hover:underline whitespace-nowrap"
            >
              Back to Live
            </button>
          )}
        </div>
      </div>

      <div className="p-3 flex-1 bg-[#12101D] flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={480}
          height={270}
          className="w-full h-auto max-h-[215px] rounded-lg border border-[#2A2542] block"
        />
      </div>

      <div className="px-4 py-3 border-t border-[#2A2542] space-y-2.5 bg-[#131120]">
        <div className="flex items-center gap-3 text-[11px] text-[#9B93BC]">
          <span className="whitespace-nowrap">Low</span>
          <div
            className="h-2 flex-1 rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #8B35FF 0%, #39FF88 45%, #B6FF00 75%, #EF4444 100%)',
            }}
          />
          <span className="whitespace-nowrap">High Exposure</span>
        </div>

        <div className="flex items-center gap-3">
          <label
            htmlFor="heatmap-time-scrubber"
            className="text-[11.5px] text-[#9B93BC] whitespace-nowrap"
          >
            Timeline
          </label>
          <input
            id="heatmap-time-scrubber"
            type="range"
            min={0}
            max={Math.max(1, history.length)}
            value={effectiveIndex !== null ? effectiveIndex : history.length}
            disabled={history.length === 0}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (val >= history.length) setScrubIndex(null);
              else setScrubIndex(val);
            }}
            className="flex-1 accent-[#8B35FF] cursor-pointer disabled:opacity-40"
          />
          <span className="font-mono tabular-nums text-[11px] text-[#9B93BC] whitespace-nowrap">
            {history.length} snaps
          </span>
        </div>
      </div>
    </div>
  );
}
