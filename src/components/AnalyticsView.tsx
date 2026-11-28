import { FileSpreadsheet, Info } from 'lucide-react';
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WEEKLY_MATRIX_HOURS } from '../data/storePresets';
import type { AnalyticsSnapshot, InvestmentVerdict } from '../types/shopwatch';

interface AnalyticsViewProps {
  snapshot: AnalyticsSnapshot;
  weeklyMatrix: Array<{ day: string; hourly: number[]; rowTotal: number }>;
  onOpenSheetsExport: () => void;
}

export function AnalyticsView({
  snapshot,
  weeklyMatrix,
  onOpenSheetsExport,
}: AnalyticsViewProps) {
  const rankedDisplays = useMemo(
    () => [...snapshot.zones].sort((a, b) => b.exposureScore - a.exposureScore),
    [snapshot.zones]
  );

  const maxMatrixCell = useMemo(() => {
    let max = 1;
    for (const r of weeklyMatrix) {
      for (const v of r.hourly) {
        if (v > max) max = v;
      }
    }
    return max;
  }, [weeklyMatrix]);

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#26213C]">
        <div>
          <h2 className="font-display text-[20px] font-bold text-[#F5F3FF] tracking-tight">
            Retail Sales & Product Type Analytics
          </h2>
          <p className="text-[13.5px] text-[#9B93BC] mt-1">
            Plain-English shelf performance showing which product types attract shoppers, which need better visuals, and when to staff up.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSheetsExport}
          className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#101019] bg-[#39FF88] hover:bg-[#57FF9B] rounded-lg shadow-[0_0_18px_rgba(57,255,136,0.2)] transition-all whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Export to Sheets / Graph
        </button>
      </div>

      {/* 1. WHERE TO INVEST — RETAIL SALES PRIORITY MATRIX */}
      <div className="bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#2A2542] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-[15.5px] font-semibold text-[#F5F3FF]">
              Where to Invest — Product Type Priority
            </h3>
            <p className="text-[12.5px] text-[#9B93BC] mt-0.5">
              Ranked by Impact Score (0–100) so retail buyers know immediately which product types to expand or reposition.
            </p>
          </div>
          {/* Investment Verdict Key */}
          <div className="flex flex-wrap items-center gap-4 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-[#39FF88]">
              <span className="w-2 h-2 rounded-full bg-[#39FF88]" />
              Invest & Expand
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#B6FF00]">
              <span className="w-2 h-2 rounded-full bg-[#B6FF00]" />
              Fix Signage / Visuals
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#BD5CFF]">
              <span className="w-2 h-2 rounded-full bg-[#BD5CFF]" />
              Relocate to Main Path
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#131120] border-b border-[#2A2542] text-[11.5px] font-medium text-[#9B93BC]">
              <tr>
                <th className="py-3 px-5">Product Type</th>
                <th className="py-3 px-3 text-right">Shoppers Reached</th>
                <th className="py-3 px-3 text-right">Active Browsers</th>
                <th className="py-3 px-3 text-right">Stopping Power</th>
                <th className="py-3 px-3 text-right">Avg Stay</th>
                <th className="py-3 px-3 text-right">Impact Score</th>
                <th className="py-3 px-5">Investment Decision & Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#241F3A] text-[13px]">
              {rankedDisplays.map((z) => (
                <tr key={z.zoneId} className="hover:bg-[#1E1A32]/70 transition-colors">
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: z.color }}
                      />
                      <span className="font-semibold text-[#F5F3FF]">{z.productName}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#D8D3F0]">
                    {z.impressions}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#39FF88] font-medium">
                    {z.engagedStops}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#F5F3FF]">
                    {z.captureRatePercent}%
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#C4BCE2]">
                    {z.avgDwellSeconds.toFixed(1)}s
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-[#B6FF00]">
                    {z.exposureScore}
                    <span className="text-[11px] font-normal text-[#7E76A6]">/100</span>
                  </td>
                  <td className="py-3.5 px-5 max-w-md">
                    <div className={`font-semibold text-[12.5px] ${getVerdictTextClass(z.investmentVerdict)}`}>
                      {z.investmentLabel}
                    </div>
                    <div className="text-[12px] text-[#9B93BC] leading-snug mt-0.5">
                      {z.investmentReason}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Plain-English Metrics Key Footer */}
        <div className="px-5 py-3 bg-[#131120] border-t border-[#2A2542] grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px] text-[#9B93BC]">
          <div>
            <strong className="text-[#E6E1FF] font-medium">Shoppers Reached:</strong> Total people who walked past the section.
          </div>
          <div>
            <strong className="text-[#E6E1FF] font-medium">Active Browsers:</strong> Shoppers who stopped for 3.5+ seconds to look.
          </div>
          <div>
            <strong className="text-[#E6E1FF] font-medium">Stopping Power (%):</strong> Share of passers-by who actually stopped.
          </div>
        </div>
      </div>

      {/* 2. PRIMARY CHARTS WITH EXPLICIT KEYS */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Chart A: Product Type Reach vs. Stopping Power */}
        <div className="bg-[#171525] border border-[#2A2542] rounded-xl p-5 flex flex-col">
          <div className="mb-3">
            <h3 className="font-display text-[15px] font-semibold text-[#F5F3FF]">
              Product Type Reach vs. Stopping Power
            </h3>
            <p className="text-[12.5px] text-[#9B93BC] mt-0.5">
              Compare how many shoppers walk past each product type against how many stop to browse.
            </p>
          </div>

          {/* Explicit Chart Key */}
          <div className="mb-4 px-3.5 py-2.5 bg-[#12101D] border border-[#26213C] rounded-lg flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#D8D3F0]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 rounded-xs bg-[#8B35FF]" />
              Shoppers Reached
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 rounded-xs bg-[#39FF88]" />
              Active Browsers (≥ 3.5s)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 rounded-xs bg-[#B6FF00]" />
              Impact Score (0–100)
            </span>
          </div>

          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rankedDisplays} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#26213C" vertical={false} />
                <XAxis
                  dataKey="productName"
                  tick={{ fontSize: 11, fill: '#A49CC4' }}
                  stroke="#342E52"
                />
                <YAxis tick={{ fontSize: 11, fill: '#A49CC4' }} stroke="#342E52" allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#131120',
                    border: '1px solid #3D3466',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F5F3FF',
                  }}
                />
                <Bar
                  dataKey="impressions"
                  name="Shoppers Reached"
                  fill="#8B35FF"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="engagedStops"
                  name="Active Browsers (≥ 3.5s)"
                  fill="#39FF88"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="exposureScore"
                  name="Impact Score (0–100)"
                  fill="#B6FF00"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 pt-3 border-t border-[#26213C] flex items-start gap-2 text-[12px] text-[#9B93BC]">
            <Info className="w-3.5 h-3.5 text-[#BD5CFF] mt-0.5 shrink-0" />
            <span>
              <strong className="text-[#E6E1FF] font-medium">How to read:</strong> A tall violet bar with a short neon-green bar means shoppers walk right past — invest in stronger signage or eye-level placement.
            </span>
          </div>
        </div>

        {/* Chart B: Store Traffic & Checkout Flow */}
        <div className="bg-[#171525] border border-[#2A2542] rounded-xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="font-display text-[15px] font-semibold text-[#F5F3FF]">
                Store Traffic & Checkout Flow
              </h3>
              <p className="text-[12.5px] text-[#9B93BC] mt-0.5">
                Track store crowding alongside product browsing and checkout queue buildup.
              </p>
            </div>
            <div className="font-mono tabular-nums text-[12px] text-[#B6FF00] whitespace-nowrap">
              Peak {snapshot.peakOccupancy} in store
            </div>
          </div>

          {/* Explicit Chart Key */}
          <div className="mb-4 px-3.5 py-2.5 bg-[#12101D] border border-[#26213C] rounded-lg flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#D8D3F0]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 rounded-xs bg-[#8B35FF]" />
              Visitors in Store
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-[#39FF88] rounded-full" />
              Active Browsers (Total)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-[#B6FF00] rounded-full" />
              Checkout Queue
            </span>
          </div>

          <div className="h-[245px] w-full">
            {snapshot.timeSeries.length < 2 ? (
              <EmptyChartNotice message="Collecting store traffic snapshots (updates every 2 seconds)..." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={snapshot.timeSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#26213C" vertical={false} />
                  <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#A49CC4' }} stroke="#342E52" />
                  <YAxis tick={{ fontSize: 11, fill: '#A49CC4' }} stroke="#342E52" allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131120',
                      border: '1px solid #3D3466',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F5F3FF',
                    }}
                  />
                  <Bar
                    dataKey="occupancy"
                    name="Visitors in Store"
                    fill="#8B35FF"
                    fillOpacity={0.75}
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="engagedStops"
                    name="Active Browsers (Total)"
                    stroke="#39FF88"
                    strokeWidth={2.2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="queueLength"
                    name="Checkout Queue"
                    stroke="#B6FF00"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-[#26213C] flex items-start gap-2 text-[12px] text-[#9B93BC]">
            <Info className="w-3.5 h-3.5 text-[#B6FF00] mt-0.5 shrink-0" />
            <span>
              <strong className="text-[#E6E1FF] font-medium">How to read:</strong> When the electric-lime queue line climbs above 4 shoppers during traffic spikes, open an extra register to prevent walk-outs.
            </span>
          </div>
        </div>
      </div>

      {/* 3. WEEKLY PEAK STAFFING & PROMO WINDOWS MATRIX */}
      <div className="bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#2A2542] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-[#F5F3FF]">
              Weekly Peak Staffing & Promotion Windows
            </h3>
            <p className="text-[12.5px] text-[#9B93BC] mt-0.5">
              Plan promotions, display resets, and extra cashiers around your busiest store hours.
            </p>
          </div>
          {/* Matrix Key */}
          <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#D8D3F0]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#12101D] border border-[#2C2647]" />
              Quiet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#4C2191]" />
              Moderate
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#8B35FF]" />
              Busy
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#39FF88]" />
              Peak Window
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#B6FF00]">
              <span className="w-3 h-3 rounded-xs border border-[#B6FF00] bg-[#2D1A59]" />
              Live Session
            </span>
          </div>
        </div>

        <div className="p-4 overflow-x-auto">
          <table className="w-full text-center border-separate border-spacing-1">
            <thead>
              <tr className="text-[11px] font-mono text-[#9B93BC]">
                <th className="text-left px-2 py-1 font-sans font-medium">Day</th>
                {WEEKLY_MATRIX_HOURS.map((h) => (
                  <th key={h} className="px-1.5 py-1 font-normal">
                    {h}
                  </th>
                ))}
                <th className="text-right px-2 py-1 font-sans font-medium">Daily Total</th>
              </tr>
            </thead>
            <tbody>
              {weeklyMatrix.map((row) => (
                <tr key={row.day}>
                  <td className="text-left px-2 py-1.5 text-[12px] font-medium text-[#D8D3F0]">
                    {row.day}
                  </td>
                  {row.hourly.map((val, idx) => {
                    const ratio = val / maxMatrixCell;
                    const bg =
                      ratio > 0.82
                        ? 'bg-[#39FF88] text-[#101019] font-semibold'
                        : ratio > 0.62
                          ? 'bg-[#8B35FF] text-white font-medium'
                          : ratio > 0.42
                            ? 'bg-[#4C2191] text-[#E6E1FF]'
                            : ratio > 0.25
                              ? 'bg-[#261847] text-[#BDB5DF]'
                              : 'bg-[#12101D] text-[#756C99]';
                    const isLiveCell = row.day === 'Fri' && idx === 4;
                    return (
                      <td
                        key={`${row.day}-${idx}`}
                        title={`${row.day} ${WEEKLY_MATRIX_HOURS[idx]}: ${val} shoppers`}
                        className={`px-1.5 py-2 rounded text-[11.5px] font-mono tabular-nums transition-colors ${bg} ${
                          isLiveCell ? 'ring-1 ring-[#B6FF00]' : ''
                        }`}
                      >
                        {val}
                      </td>
                    );
                  })}
                  <td className="text-right px-2 py-1.5 font-mono tabular-nums text-[12px] text-[#D8D3F0]">
                    {row.rowTotal}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function getVerdictTextClass(verdict: InvestmentVerdict): string {
  switch (verdict) {
    case 'invest':
      return 'text-[#39FF88]';
    case 'optimize':
      return 'text-[#B6FF00]';
    case 'relocate':
      return 'text-[#BD5CFF]';
    default:
      return 'text-[#9B93BC]';
  }
}

function EmptyChartNotice({ message }: { message: string }) {
  return (
    <div className="h-full flex items-center justify-center text-[13px] text-[#9B93BC] border border-dashed border-[#2E284C] rounded-lg">
      {message}
    </div>
  );
}
