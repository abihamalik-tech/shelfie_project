import type { CountingLine, StoreZone, TrackedPerson } from '../types/shopwatch';

interface StoreFloorMinimapProps {
  zones: StoreZone[];
  countingLine: CountingLine;
  tracks: TrackedPerson[];
  totalEntries: number;
  totalExits: number;
}

export function StoreFloorMinimap({
  zones,
  countingLine,
  tracks,
  totalEntries,
  totalExits,
}: StoreFloorMinimapProps) {
  return (
    <div className="bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden flex flex-col h-full">
      <div className="px-4 py-3 border-b border-[#2A2542] flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-[14px] font-semibold text-[#F5F3FF]">
            Store Floor Minimap
          </h3>
          <p className="text-[11.5px] text-[#9B93BC]">
            Live synchronized 2D shopper flow & product type footprints
          </p>
        </div>
        <div className="font-mono tabular-nums text-[11.5px] text-[#D8D3F0] whitespace-nowrap">
          <span className="text-[#39FF88]">{totalEntries} IN</span>
          <span className="text-[#4E4573] mx-1.5">/</span>
          <span className="text-[#9B93BC]">{totalExits} OUT</span>
        </div>
      </div>

      <div className="p-3 flex-1 flex items-center justify-center bg-[#12101D]">
        <svg
          viewBox="0 0 100 64"
          className="w-full h-full max-h-[245px] block"
          role="img"
          aria-label="Synchronized 2D store floor minimap showing live shopper trajectories"
        >
          <rect
            x="2"
            y="2"
            width="96"
            height="60"
            rx="2"
            fill="#151226"
            stroke="#2D264A"
            strokeWidth="0.7"
          />

          {[20, 40, 60, 80].map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={gx}
              y1="2"
              x2={gx}
              y2="62"
              stroke="#2A2346"
              strokeWidth="0.25"
              strokeDasharray="1 1.5"
            />
          ))}
          {[18, 34, 50].map((gy) => (
            <line
              key={`gy-${gy}`}
              x1="2"
              y1={gy}
              x2="98"
              y2={gy}
              stroke="#2A2346"
              strokeWidth="0.25"
              strokeDasharray="1 1.5"
            />
          ))}

          {zones.map((zone) => {
            const pts = zone.points
              .map((p) => `${(p.x * 96 + 2).toFixed(1)},${(p.y * 60 + 2).toFixed(1)}`)
              .join(' ');
            const cx =
              (zone.points.reduce((a, b) => a + b.x, 0) / Math.max(1, zone.points.length)) * 96 + 2;
            const cy =
              (zone.points.reduce((a, b) => a + b.y, 0) / Math.max(1, zone.points.length)) * 60 + 2;

            return (
              <g key={zone.id}>
                <polygon
                  points={pts}
                  fill={zone.color}
                  fillOpacity="0.12"
                  stroke={zone.color}
                  strokeOpacity="0.68"
                  strokeWidth="0.45"
                  strokeDasharray={zone.type === 'queue' ? '1.2 0.8' : undefined}
                />
                <text
                  x={cx}
                  y={cy + 0.8}
                  textAnchor="middle"
                  fill="#EDE9FE"
                  fontSize="2.75"
                  fontWeight="600"
                  fontFamily="Inter, sans-serif"
                >
                  {zone.productName.length > 20 ? `${zone.productName.slice(0, 19)}…` : zone.productName}
                </text>
              </g>
            );
          })}

          <line
            x1={countingLine.start.x * 96 + 2}
            y1={countingLine.start.y * 60 + 2}
            x2={countingLine.end.x * 96 + 2}
            y2={countingLine.end.y * 60 + 2}
            stroke="#BD5CFF"
            strokeWidth="0.9"
          />

          {tracks.map((trk) => {
            if (trk.trail.length < 2) return null;
            const d = trk.trail
              .map(
                (pt, i) =>
                  `${i === 0 ? 'M' : 'L'} ${(pt.x * 96 + 2).toFixed(1)} ${(pt.y * 60 + 2).toFixed(1)}`
              )
              .join(' ');
            const strokeColor = trk.inQueueSince
              ? '#B6FF00'
              : trk.engagedLoggedForZone
                ? '#39FF88'
                : '#BD5CFF';
            return (
              <path
                key={`trail-${trk.trackId}`}
                d={d}
                fill="none"
                stroke={strokeColor}
                strokeWidth="0.55"
                strokeDasharray="1.1 1.1"
                strokeOpacity="0.78"
              />
            );
          })}

          {tracks.map((trk) => {
            const sx = trk.center.x * 96 + 2;
            const sy = trk.center.y * 60 + 2;
            const fillColor = trk.inQueueSince
              ? '#B6FF00'
              : trk.engagedLoggedForZone
                ? '#39FF88'
                : '#BD5CFF';
            return (
              <g key={`dot-${trk.trackId}`}>
                <circle cx={sx} cy={sy} r="2.6" fill={fillColor} fillOpacity="0.22" />
                <circle cx={sx} cy={sy} r="1.25" fill={fillColor} stroke="#101019" strokeWidth="0.35" />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="px-4 py-2.5 border-t border-[#2A2542] bg-[#131120] flex items-center justify-between text-[11.5px] text-[#9B93BC]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#BD5CFF]" />
            Passing Through
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#39FF88]" />
            Browsing Display
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#B6FF00]" />
            Checkout Queue
          </span>
        </div>
        <span className="font-mono tabular-nums text-[#E6E1FF]">{tracks.length} in store</span>
      </div>
    </div>
  );
}
