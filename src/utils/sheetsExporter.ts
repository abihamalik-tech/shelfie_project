import * as XLSX from 'xlsx';
import { WEEKLY_MATRIX_HOURS } from '../data/storePresets';
import type { AnalyticsSnapshot } from '../types/shopwatch';

/**
 * Generates a branded, multi-tab Google Sheets & Excel compatible .xlsx workbook
 * containing high-value, sales-readable retail investment intelligence by Product Type.
 * Zero OAuth or cloud sign-in required — imports cleanly into Google Sheets (File -> Import).
 */
export function downloadBrandedSheetsWorkbook(
  snapshot: AnalyticsSnapshot,
  weeklyMatrix: Array<{ day: string; hourly: number[]; rowTotal: number }>
) {
  const wb = XLSX.utils.book_new();
  const ranked = [...snapshot.zones].sort((a, b) => b.exposureScore - a.exposureScore);
  const topDisplay = ranked[0];
  const overallStopRate =
    snapshot.zones.reduce((a, z) => a + z.impressions, 0) > 0
      ? Math.round(
          (snapshot.zones.reduce((a, z) => a + z.engagedStops, 0) /
            snapshot.zones.reduce((a, z) => a + z.impressions, 0)) *
            100
        )
      : 0;

  // TAB 1: Executive Investment Summary
  const summaryRows: Array<Array<string | number>> = [
    ['SHELFIE RETAIL INTELLIGENCE — EXECUTIVE SALES & INVESTMENT REPORT'],
    ['Store Location', snapshot.storeName, 'Report Date', new Date().toLocaleDateString()],
    ['Observation Window', `${Math.round(snapshot.elapsedSeconds)} seconds`, 'Camera', snapshot.cameraId],
    [],
    ['KEY COMMERCIAL METRICS', 'VALUE', 'SALES MEANING'],
    ['Store Footfall (Visitors)', snapshot.totalEntries, 'Total shoppers who entered the store during this window'],
    ['Active Browsers (Stopped >= 3.5s)', snapshot.totalEngagedStops, 'Shoppers who paused to inspect a product category'],
    ['Average Stopping Power', `${overallStopRate}%`, 'Share of passers-by who actually stopped at a section'],
    ['Top Product Type', topDisplay ? topDisplay.productName : 'N/A', 'Highest shopper attention and commercial investment priority'],
    ['Peak Store Crowding', `${snapshot.peakOccupancy} / ${snapshot.maxCapacity}`, 'Highest simultaneous shoppers inside store'],
    ['Peak Checkout Wait', `~${snapshot.estQueueWaitSeconds} sec (${snapshot.peakQueueLength} waiting)`, snapshot.estQueueWaitSeconds >= 40 ? 'Walk-out risk — open extra register at peaks' : 'Healthy checkout flow'],
    [],
    ['WHERE TO INVEST — ACTION PLAN', 'RECOMMENDED DECISION', 'RATIONALE'],
    ...ranked.map((z, idx) => [
      `#${idx + 1} ${z.productName}`,
      z.investmentLabel,
      z.investmentReason,
    ]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 34 }, { wch: 28 }, { wch: 56 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

  // TAB 2: Product Type Performance (Chart-Ready for Google Sheets Insert -> Chart)
  const displayRows: Array<Array<string | number>> = [
    [
      'Product Type',
      'Shoppers Reached',
      'Active Browsers',
      'Stopping Power (%)',
      'Avg Time at Display (s)',
      'Impact Score (0-100)',
      'Investment Verdict',
    ],
    ...ranked.map((z) => [
      z.productName,
      z.impressions,
      z.engagedStops,
      z.captureRatePercent,
      z.avgDwellSeconds,
      z.exposureScore,
      z.investmentLabel,
    ]),
  ];
  const wsDisplays = XLSX.utils.aoa_to_sheet(displayRows);
  wsDisplays['!cols'] = [
    { wch: 26 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 20 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDisplays, 'Product Type Performance');

  // TAB 3: Traffic & Queue Timeline (Chart-Ready Time Series)
  const timelineRows: Array<Array<string | number>> = [
    ['Time', 'Visitors in Store', 'Cumulative Entries', 'Active Browsers', 'Checkout Queue', 'Est. Checkout Wait (s)'],
    ...snapshot.timeSeries.map((pt) => [
      pt.timeLabel,
      pt.occupancy,
      pt.entries,
      pt.engagedStops,
      pt.queueLength,
      pt.estWaitSeconds,
    ]),
  ];
  const wsTimeline = XLSX.utils.aoa_to_sheet(timelineRows);
  wsTimeline['!cols'] = [{ wch: 12 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsTimeline, 'Traffic Timeline');

  // TAB 4: Weekly Peak Staffing & Promo Windows
  const matrixRows: Array<Array<string | number>> = [
    ['Day', ...WEEKLY_MATRIX_HOURS, 'Daily Total'],
    ...weeklyMatrix.map((row) => [row.day, ...row.hourly, row.rowTotal]),
  ];
  const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
  wsMatrix['!cols'] = [{ wch: 10 }, ...WEEKLY_MATRIX_HOURS.map(() => ({ wch: 9 })), { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Peak Hours Schedule');

  const safeStore = snapshot.storeName.replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(wb, `Shelfie_${safeStore}_Sales_Report.xlsx`);
}

/**
 * Copies a clean, tab-separated Product Type Performance table directly to the user's clipboard
 * so they can paste straight into Google Sheets (Ctrl/Cmd+V) and click Insert -> Chart.
 */
export async function copyGoogleSheetsTableToClipboard(snapshot: AnalyticsSnapshot): Promise<void> {
  const ranked = [...snapshot.zones].sort((a, b) => b.exposureScore - a.exposureScore);
  const headers = [
    'Product Type',
    'Shoppers Reached',
    'Active Browsers',
    'Stopping Power (%)',
    'Avg Time (s)',
    'Impact Score (0-100)',
    'Investment Verdict',
  ];
  const lines = [
    headers.join('\t'),
    ...ranked.map((z) =>
      [
        z.productName,
        z.impressions,
        z.engagedStops,
        z.captureRatePercent,
        z.avgDwellSeconds,
        z.exposureScore,
        z.investmentLabel,
      ].join('\t')
    ),
  ];
  await navigator.clipboard.writeText(lines.join('\n'));
}

/**
 * Renders a crisp, branded high-DPI executive graph PNG of Product Type Reach vs. Stopping Power
 * styled in Shelfie's midnight-purple, electric green, and violet visual language.
 */
export function downloadExecutiveChartPng(snapshot: AnalyticsSnapshot) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const ranked = [...snapshot.zones].sort((a, b) => b.exposureScore - a.exposureScore);

  // Deep midnight-purple background
  ctx.fillStyle = '#101019';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Dark charcoal-purple surface card
  ctx.fillStyle = '#171525';
  ctx.fillRect(36, 36, 1128, 608);
  ctx.strokeStyle = '#2E284C';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 1128, 608);

  // Branded Header
  ctx.fillStyle = '#B6FF00';
  ctx.fillRect(68, 68, 8, 38);
  ctx.fillStyle = '#F5F3FF';
  ctx.font = '700 24px "Inter", system-ui, sans-serif';
  ctx.fillText('Shelfie — Product Type Reach vs. Stopping Power', 92, 92);

  ctx.fillStyle = '#A7A0C8';
  ctx.font = '400 14px "Inter", system-ui, sans-serif';
  ctx.fillText(
    `${snapshot.storeName}  ·  ${snapshot.totalEntries} Store Visitors  ·  ${snapshot.totalEngagedStops} Active Browsers  ·  ${new Date().toLocaleDateString()}`,
    92,
    118
  );

  // Chart Key / Legend
  const legendY = 156;
  const drawLegend = (x: number, color: string, label: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, legendY - 10, 14, 14);
    ctx.fillStyle = '#D8D3F0';
    ctx.font = '500 13px "Inter", system-ui, sans-serif';
    ctx.fillText(label, x + 22, legendY + 2);
  };
  drawLegend(68, '#8B35FF', 'Shoppers Reached (Walked Past)');
  drawLegend(360, '#39FF88', 'Active Browsers (Stopped >= 3.5s)');
  drawLegend(660, '#B6FF00', 'Impact Score (0–100)');

  // Horizontal Bar Chart Area
  const startY = 205;
  const rowH = Math.min(96, Math.floor(370 / Math.max(1, ranked.length)));
  const maxVal = Math.max(10, ...ranked.map((z) => Math.max(z.impressions, z.exposureScore)));
  const chartX = 310;
  const chartW = 550;

  ranked.forEach((z, idx) => {
    const y = startY + idx * rowH;

    if (idx > 0) {
      ctx.strokeStyle = '#282342';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(68, y - 12);
      ctx.lineTo(1132, y - 12);
      ctx.stroke();
    }

    // Left product type label
    ctx.fillStyle = '#F5F3FF';
    ctx.font = '600 15px "Inter", system-ui, sans-serif';
    ctx.fillText(
      z.productName.length > 24 ? `${z.productName.slice(0, 23)}…` : z.productName,
      68,
      y + 18
    );
    ctx.fillStyle = '#A7A0C8';
    ctx.font = '400 12.5px "Inter", system-ui, sans-serif';
    ctx.fillText(`${z.captureRatePercent}% Stop Rate · Avg ${z.avgDwellSeconds.toFixed(1)}s`, 68, y + 38);

    // Bars
    const drawBar = (offsetY: number, val: number, color: string, suffix: string) => {
      const w = Math.max(6, (val / maxVal) * chartW);
      ctx.fillStyle = color;
      ctx.fillRect(chartX, y + offsetY, w, 13);
      ctx.fillStyle = '#E8E4FA';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(`${val}${suffix}`, chartX + w + 10, y + offsetY + 11);
    };

    drawBar(0, z.impressions, '#8B35FF', ' reached');
    drawBar(19, z.engagedStops, '#39FF88', ' stopped');
    drawBar(38, z.exposureScore, '#B6FF00', '/100');

    // Right Investment Verdict
    ctx.fillStyle =
      z.investmentVerdict === 'invest'
        ? '#39FF88'
        : z.investmentVerdict === 'optimize'
          ? '#B6FF00'
          : z.investmentVerdict === 'relocate'
            ? '#BD5CFF'
            : '#A7A0C8';
    ctx.font = '700 13.5px "Inter", system-ui, sans-serif';
    ctx.fillText(z.investmentLabel, 930, y + 22);

    ctx.fillStyle = '#A7A0C8';
    ctx.font = '400 11.5px "Inter", system-ui, sans-serif';
    ctx.fillText(`Avg stay: ${z.avgDwellSeconds.toFixed(1)}s`, 930, y + 40);
  });

  // Footer
  ctx.fillStyle = '#7C74A3';
  ctx.font = '400 12px "Inter", system-ui, sans-serif';
  ctx.fillText(
    'Generated by Shelfie Retail Intelligence · Anonymous computer vision metrics (no facial recognition or personal data).',
    68,
    616
  );

  const link = document.createElement('a');
  link.download = `Shelfie_${snapshot.storeId}_Executive_Chart.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
