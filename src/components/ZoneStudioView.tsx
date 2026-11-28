import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AlertThresholds,
  CountingLine,
  Point2D,
  StoreZone,
} from '../types/shopwatch';

interface ZoneStudioViewProps {
  sourceCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  zones: StoreZone[];
  onChangeZones: (zones: StoreZone[]) => void;
  countingLine: CountingLine;
  onChangeCountingLine: (line: CountingLine) => void;
  thresholds: AlertThresholds;
  onChangeThresholds: (thresholds: AlertThresholds) => void;
  onResetDefaults: () => void;
}

type DragTarget =
  | { kind: 'zone-vertex'; zoneId: string; pointIndex: number }
  | { kind: 'line-start' }
  | { kind: 'line-end' };

const ZONE_COLOR_CYCLE = ['#39FF88', '#8B35FF', '#B6FF00', '#BD5CFF'];

export function ZoneStudioView({
  sourceCanvasRef,
  zones,
  onChangeZones,
  countingLine,
  onChangeCountingLine,
  thresholds,
  onChangeThresholds,
  onResetDefaults,
}: ZoneStudioViewProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string>(zones[0]?.id ?? '');
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);

  useEffect(() => {
    let rafId = 0;
    const drawFrame = () => {
      const src = sourceCanvasRef.current;
      const dst = previewCanvasRef.current;
      if (src && dst) {
        const ctx = dst.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, dst.width, dst.height);
          ctx.drawImage(src, 0, 0, dst.width, dst.height);
        }
      }
      rafId = requestAnimationFrame(drawFrame);
    };
    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [sourceCanvasRef]);

  const toNormalizedPoint = (clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: Math.max(0.02, Math.min(0.98, (clientX - rect.left) / rect.width)),
      y: Math.max(0.05, Math.min(0.96, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (dragTarget.kind === 'line-start') {
      onChangeCountingLine({ ...countingLine, start: pt });
    } else if (dragTarget.kind === 'line-end') {
      onChangeCountingLine({ ...countingLine, end: pt });
    } else if (dragTarget.kind === 'zone-vertex') {
      onChangeZones(
        zones.map((z) => {
          if (z.id !== dragTarget.zoneId) return z;
          const nextPts = z.points.map((p, idx) =>
            idx === dragTarget.pointIndex ? pt : p
          );
          return { ...z, points: nextPts };
        })
      );
    }
  };

  const handleAddZone = () => {
    const idx = zones.length + 1;
    const label = `Product Type ${idx}`;
    const newZone: StoreZone = {
      id: `ZONE-CUSTOM-${idx}`,
      name: label,
      type: 'browse',
      color: ZONE_COLOR_CYCLE[idx % ZONE_COLOR_CYCLE.length],
      productName: label,
      brandName: label,
      skuTag: '',
      points: [
        { x: 0.35, y: 0.35 },
        { x: 0.55, y: 0.35 },
        { x: 0.55, y: 0.58 },
        { x: 0.35, y: 0.58 },
      ],
    };
    onChangeZones([...zones, newZone]);
    setSelectedZoneId(newZone.id);
  };

  const handleDeleteZone = (zoneId: string) => {
    if (zones.length <= 1) return;
    const next = zones.filter((z) => z.id !== zoneId);
    onChangeZones(next);
    if (selectedZoneId === zoneId) {
      setSelectedZoneId(next[0]?.id ?? '');
    }
  };

  const selectedZone = zones.find((z) => z.id === selectedZoneId) ?? zones[0];

  const updateSelectedProductType = (productType: string) => {
    if (!selectedZone) return;
    onChangeZones(
      zones.map((z) =>
        z.id === selectedZone.id
          ? { ...z, productName: productType, name: productType, brandName: productType }
          : z
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#26213C]">
        <div>
          <h2 className="font-display text-[20px] font-bold text-[#F5F3FF] tracking-tight">
            Product Type Zones & Entrance Calibration
          </h2>
          <p className="text-[13.5px] text-[#9B93BC] mt-1">
            Assign each shelf area to a product type and drag polygon handles to match your camera view.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleAddZone}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#101019] bg-[#B6FF00] rounded-lg hover:bg-[#C6FF33] shadow-[0_0_16px_rgba(182,255,0,0.18)] transition-all whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Product Type
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#D8D3F0] bg-[#171525] border border-[#2C2647] rounded-lg hover:bg-[#201C36] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Interactive Calibration Surface (8 cols) */}
        <div className="xl:col-span-8 bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#2A2542] flex items-center justify-between text-[12.5px] text-[#9B93BC]">
            <span className="font-medium text-[#F5F3FF]">Reference Frame Calibration Canvas</span>
            <span>Drag lavender entrance line or colored zone corners</span>
          </div>
          <div className="relative aspect-video bg-[#0C0B14] select-none touch-none">
            <canvas
              ref={previewCanvasRef}
              width={960}
              height={540}
              className="w-full h-full object-contain block pointer-events-none"
            />
            <svg
              ref={svgRef}
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDragTarget(null)}
              onPointerLeave={() => setDragTarget(null)}
              className="absolute inset-0 w-full h-full cursor-crosshair"
            >
              {zones.map((zone) => {
                const isSelected = zone.id === selectedZone?.id;
                const polyPts = zone.points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ');
                return (
                  <g key={zone.id} onClick={() => setSelectedZoneId(zone.id)}>
                    <polygon
                      points={polyPts}
                      fill={zone.color}
                      fillOpacity={isSelected ? 0.24 : 0.11}
                      stroke={zone.color}
                      strokeWidth={isSelected ? 0.6 : 0.35}
                      strokeDasharray={zone.type === 'queue' ? '1.2 0.8' : undefined}
                      className="cursor-pointer"
                    />
                    {zone.points.map((pt, ptIdx) => (
                      <circle
                        key={`${zone.id}-pt-${ptIdx}`}
                        cx={pt.x * 100}
                        cy={pt.y * 100}
                        r={isSelected ? 1.45 : 1.05}
                        fill="#101019"
                        stroke={zone.color}
                        strokeWidth={0.55}
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedZoneId(zone.id);
                          setDragTarget({
                            kind: 'zone-vertex',
                            zoneId: zone.id,
                            pointIndex: ptIdx,
                          });
                        }}
                      />
                    ))}
                  </g>
                );
              })}

              <g>
                <line
                  x1={countingLine.start.x * 100}
                  y1={countingLine.start.y * 100}
                  x2={countingLine.end.x * 100}
                  y2={countingLine.end.y * 100}
                  stroke="#BD5CFF"
                  strokeWidth={0.75}
                />
                <circle
                  cx={countingLine.start.x * 100}
                  cy={countingLine.start.y * 100}
                  r={1.65}
                  fill="#101019"
                  stroke="#BD5CFF"
                  strokeWidth={0.55}
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragTarget({ kind: 'line-start' });
                  }}
                />
                <circle
                  cx={countingLine.end.x * 100}
                  cy={countingLine.end.y * 100}
                  r={1.65}
                  fill="#101019"
                  stroke="#BD5CFF"
                  strokeWidth={0.55}
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragTarget({ kind: 'line-end' });
                  }}
                />
              </g>
            </svg>
          </div>
          <div className="px-4 py-3 bg-[#131120] border-t border-[#2A2542] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#9B93BC]">
            <span className="font-mono tabular-nums">
              Entrance Line: ({(countingLine.start.x * 100).toFixed(0)}%, {(countingLine.start.y * 100).toFixed(0)}%) → (
              {(countingLine.end.x * 100).toFixed(0)}%, {(countingLine.end.y * 100).toFixed(0)}%)
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeCountingLine({
                  ...countingLine,
                  entryDirection:
                    countingLine.entryDirection === 'negative' ? 'positive' : 'negative',
                })
              }
              className="font-medium text-[#BD5CFF] hover:text-[#D18BFF] hover:underline"
            >
              Invert Entry Direction ({countingLine.entryDirection === 'negative' ? 'Upward = In' : 'Downward = In'})
            </button>
          </div>
        </div>

        {/* Right Controls: Product Type Tagging + Checkout Thresholds (4 cols) */}
        <div className="xl:col-span-4 space-y-6">
          <div className="bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#2A2542]">
              <h3 className="font-display text-[14.5px] font-semibold text-[#F5F3FF]">
                Product Types ({zones.length})
              </h3>
            </div>
            <div className="divide-y divide-[#25203B]">
              {zones.map((z) => {
                const active = z.id === selectedZone?.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setSelectedZoneId(z.id)}
                    className={`w-full px-4 py-3 flex items-center justify-between text-left transition-colors ${
                      active ? 'bg-[#8B35FF]/15' : 'hover:bg-[#1E1B30]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: z.color }}
                      />
                      <span className="text-[13.5px] font-medium text-[#F5F3FF] truncate">
                        {z.productName}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedZone && (
              <div className="p-4 border-t border-[#2A2542] bg-[#131120] space-y-3.5">
                <div>
                  <label htmlFor="zone-product-input" className="block text-[12px] font-medium text-[#A49CC4] mb-1.5">
                    Product Type
                  </label>
                  <input
                    id="zone-product-input"
                    type="text"
                    value={selectedZone.productName}
                    onChange={(e) => updateSelectedProductType(e.target.value)}
                    placeholder="e.g. Fresh Produce, Cold Beverages"
                    className="w-full px-3 py-2 text-[13px] bg-[#171525] border border-[#2E284C] rounded-lg text-[#F5F3FF] placeholder:text-[#6E6692] focus:outline-none focus:border-[#8B35FF] focus:ring-2 focus:ring-[#8B35FF]/25"
                  />
                </div>

                {zones.length > 1 && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => handleDeleteZone(selectedZone.id)}
                      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-rose-400 hover:text-rose-300 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove Zone
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-[#171525] border border-[#2A2542] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-[14.5px] font-semibold text-[#F5F3FF]">
                Checkout Queue Thresholds
              </h3>
              <p className="text-[12px] text-[#9B93BC] mt-0.5">
                Flags checkout line bottlenecks directly in the live scanner.
              </p>
            </div>

            <ThresholdSlider
              label="Checkout Queue Limit"
              value={thresholds.maxQueueLength}
              unit="people"
              min={2}
              max={12}
              onChange={(v) => onChangeThresholds({ ...thresholds, maxQueueLength: v })}
            />
            <ThresholdSlider
              label="Max Estimated Queue Wait"
              value={thresholds.maxQueueWaitSec}
              unit="sec"
              min={15}
              max={180}
              step={5}
              onChange={(v) => onChangeThresholds({ ...thresholds, maxQueueWaitSec: v })}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function ThresholdSlider({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[12.5px] mb-1.5">
        <span className="font-medium text-[#D8D3F0]">{label}</span>
        <span className="font-mono tabular-nums font-semibold text-[#B6FF00]">
          {value} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#8B35FF] cursor-pointer"
      />
    </div>
  );
}
