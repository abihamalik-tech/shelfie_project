import { Maximize2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { MULTI_CAM_WALL_FEEDS } from '../data/storePresets';
import type { AnalyticsSnapshot } from '../types/shopwatch';

interface MultiCameraWallProps {
  sourceCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  snapshot: AnalyticsSnapshot;
  onFocusSingleCamera: () => void;
}

export function MultiCameraWall({
  sourceCanvasRef,
  snapshot,
  onFocusSingleCamera,
}: MultiCameraWallProps) {
  const tileCanvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);

  useEffect(() => {
    let rafId = 0;
    const renderWall = () => {
      const src = sourceCanvasRef.current;
      if (src && src.width > 0 && src.height > 0) {
        MULTI_CAM_WALL_FEEDS.forEach((feed, idx) => {
          const dst = tileCanvasRefs.current[idx];
          if (!dst) return;
          const ctx = dst.getContext('2d');
          if (!ctx) return;

          const sx = Math.floor(feed.crop.sx * src.width);
          const sy = Math.floor(feed.crop.sy * src.height);
          const sw = Math.floor(feed.crop.sw * src.width);
          const sh = Math.floor(feed.crop.sh * src.height);

          ctx.fillStyle = '#101019';
          ctx.fillRect(0, 0, dst.width, dst.height);
          ctx.drawImage(src, sx, sy, sw, sh, 0, 0, dst.width, dst.height);
        });
      }
      rafId = requestAnimationFrame(renderWall);
    };
    rafId = requestAnimationFrame(renderWall);
    return () => cancelAnimationFrame(rafId);
  }, [sourceCanvasRef]);

  const zoneCounts = [
    snapshot.currentOccupancy,
    snapshot.zones[0]?.currentCount ?? 0,
    (snapshot.zones[1]?.currentCount ?? 0) + (snapshot.zones[2]?.currentCount ?? 0),
    snapshot.currentQueueLength,
  ];

  return (
    <div className="bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#2A2542] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px]">
          <span className="font-semibold text-[#F5F3FF]">Multi-Camera Command Wall</span>
          <span className="text-[#4E4573]" aria-hidden="true">·</span>
          <span className="text-[#9B93BC]">4 synchronized camera sectors</span>
        </div>
        <button
          type="button"
          onClick={onFocusSingleCamera}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#BD5CFF] hover:text-[#D18BFF] whitespace-nowrap"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          Single Scanner View
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-[#2A2542]">
        {MULTI_CAM_WALL_FEEDS.map((feed, idx) => (
          <div key={feed.id} className="bg-[#101019] flex flex-col">
            <div className="px-3.5 py-2 bg-[#131120] border-b border-[#26213C] flex items-center justify-between text-[12px]">
              <div className="min-w-0 truncate">
                <span className="font-mono font-semibold text-[#F5F3FF]">{feed.label}</span>
                <span className="text-[#4E4573] mx-1.5">·</span>
                <span className="text-[#9B93BC]">{feed.zoneFocus}</span>
              </div>
              <button
                type="button"
                onClick={onFocusSingleCamera}
                className="font-mono tabular-nums text-[#39FF88] hover:underline ml-2 shrink-0"
              >
                {zoneCounts[idx]} tracked
              </button>
            </div>
            <button
              type="button"
              onClick={onFocusSingleCamera}
              className="relative aspect-video w-full overflow-hidden group text-left"
              title="Click to focus camera"
            >
              <canvas
                ref={(el) => {
                  tileCanvasRefs.current[idx] = el;
                }}
                width={480}
                height={270}
                className="w-full h-full object-cover block"
              />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
