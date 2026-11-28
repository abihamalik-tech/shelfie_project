import {
  BarChart3,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Lock,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { AnalyticsSnapshot } from '../types/shopwatch';
import {
  copyGoogleSheetsTableToClipboard,
  downloadBrandedSheetsWorkbook,
  downloadExecutiveChartPng,
} from '../utils/sheetsExporter';

interface SheetsExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  snapshot: AnalyticsSnapshot;
  weeklyMatrix: Array<{ day: string; hourly: number[]; rowTotal: number }>;
}

export function SheetsExportModal({
  isOpen,
  onClose,
  snapshot,
  weeklyMatrix,
}: SheetsExportModalProps) {
  const [downloadedWorkbook, setDownloadedWorkbook] = useState(false);
  const [copiedTable, setCopiedTable] = useState(false);
  const [downloadedChart, setDownloadedChart] = useState(false);

  if (!isOpen) return null;

  const handleDownloadWorkbook = () => {
    downloadBrandedSheetsWorkbook(snapshot, weeklyMatrix);
    setDownloadedWorkbook(true);
    setTimeout(() => setDownloadedWorkbook(false), 3000);
  };

  const handleCopyForSheets = async () => {
    try {
      await copyGoogleSheetsTableToClipboard(snapshot);
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 3500);
    } catch {
      // Clipboard fallback ignored silently if blocked
    }
  };

  const handleDownloadChart = () => {
    downloadExecutiveChartPng(snapshot);
    setDownloadedChart(true);
    setTimeout(() => setDownloadedChart(false), 3000);
  };

  const ranked = [...snapshot.zones].sort((a, b) => b.exposureScore - a.exposureScore);
  const topDisplay = ranked[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090812]/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-export-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[640px] bg-[#171525] border border-[#342C57] rounded-xl shadow-[0_0_40px_rgba(139,53,255,0.18)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2A2542] flex items-start justify-between gap-4">
          <div>
            <h2
              id="sheets-export-title"
              className="font-display text-[17px] font-bold text-[#F5F3FF] tracking-tight"
            >
              Export to Google Sheets & Executive Graph
            </h2>
            <p className="text-[13px] text-[#9B93BC] mt-0.5">
              Share product type performance and investment verdicts with store leadership.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 text-[#9B93BC] hover:text-[#F5F3FF] rounded-lg hover:bg-[#221E38] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Data Snapshot Preview Strip */}
        <div className="px-6 py-3 bg-[#131120] border-b border-[#2A2542] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#D8D3F0]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#F5F3FF]">{snapshot.storeName}</span>
            <span className="text-[#4E4573]" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{snapshot.totalEntries} visitors</span>
            <span className="text-[#4E4573]" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{snapshot.totalEngagedStops} active browsers</span>
          </div>
          {topDisplay && (
            <span className="text-[#39FF88] font-medium truncate">
              Top Type: {topDisplay.productName} ({topDisplay.exposureScore}/100)
            </span>
          )}
        </div>

        {/* 3 Zero-Login Export Options */}
        <div className="p-6 space-y-3.5">
          {/* Option 1 */}
          <div className="p-4 bg-[#12101D] border border-[#2A2542] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F5F3FF]">
                <FileSpreadsheet className="w-4 h-4 text-[#39FF88] shrink-0" />
                <span>Google Sheets Workbook (.xlsx)</span>
              </div>
              <p className="text-[12.5px] text-[#9B93BC] leading-snug">
                4 clean tabs: Executive Summary, Product Type Performance, Traffic Timeline, and Peak Hours Schedule.
              </p>
              <p className="text-[11.5px] text-[#7D75A6]">
                In Google Sheets: click <span className="text-[#D8D3F0]">File → Import → Upload</span> to open & chart.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadWorkbook}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold text-[#101019] bg-[#39FF88] hover:bg-[#5BFF9E] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {downloadedWorkbook ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Downloaded
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  Download .xlsx
                </>
              )}
            </button>
          </div>

          {/* Option 2 */}
          <div className="p-4 bg-[#12101D] border border-[#2A2542] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F5F3FF]">
                <Copy className="w-4 h-4 text-[#BD5CFF] shrink-0" />
                <span>Copy Chart-Ready Table for Google Sheets</span>
              </div>
              <p className="text-[12.5px] text-[#9B93BC] leading-snug">
                Copies clean columns (Product Type, Shoppers Reached, Active Browsers, Stopping Power %, Verdict).
              </p>
              <p className="text-[11.5px] text-[#7D75A6]">
                Paste into any Sheet (<span className="text-[#D8D3F0]">Ctrl/Cmd+V</span>), then click{' '}
                <span className="text-[#D8D3F0]">Insert → Chart</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyForSheets()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[12.5px] font-medium text-white bg-[#8B35FF] hover:bg-[#9E52FF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedTable ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied Table
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy for Sheet
                </>
              )}
            </button>
          </div>

          {/* Option 3 */}
          <div className="p-4 bg-[#12101D] border border-[#2A2542] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F5F3FF]">
                <BarChart3 className="w-4 h-4 text-[#B6FF00] shrink-0" />
                <span>Branded Executive Graph Image (.png)</span>
              </div>
              <p className="text-[12.5px] text-[#9B93BC] leading-snug">
                High-resolution chart comparing Product Type Reach vs. Stopping Power with Investment Verdicts & Key.
              </p>
              <p className="text-[11.5px] text-[#7D75A6]">
                Drop straight into Google Sheets (<span className="text-[#D8D3F0]">Insert → Image</span>) or sales pitch decks.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadChart}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold text-[#101019] bg-[#B6FF00] hover:bg-[#C6FF33] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {downloadedChart ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Saved PNG
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  Save Graph PNG
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer Security Note */}
        <div className="px-6 py-3.5 bg-[#131120] border-t border-[#2A2542] flex items-center gap-2 text-[12px] text-[#9B93BC]">
          <Lock className="w-3.5 h-3.5 text-[#39FF88] shrink-0" />
          <span>Safe local export — no Google account login or OAuth permissions required.</span>
        </div>
      </div>
    </div>
  );
}
