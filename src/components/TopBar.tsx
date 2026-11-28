import { FileSpreadsheet, Upload } from 'lucide-react';
import type { NavTab, StoreCameraPreset } from '../types/shopwatch';

interface TopBarProps {
  activeTab: NavTab;
  activePreset: StoreCameraPreset;
  onTriggerUpload: () => void;
  onOpenSheetsExport: () => void;
}

const TAB_TITLES: Record<NavTab, string> = {
  monitor: 'Live Store Scanner',
  zones: 'Product Type Zones',
  analytics: 'Sales & Exposure Analytics',
  insights: 'AI Sales Advisor',
};

export function TopBar({
  activeTab,
  activePreset,
  onTriggerUpload,
  onOpenSheetsExport,
}: TopBarProps) {
  return (
    <header className="h-16 bg-[#131120]/95 backdrop-blur-sm border-b border-[#26213C] px-6 flex items-center justify-between gap-8 shrink-0">
      <div className="flex items-center gap-2.5 text-[13.5px] min-w-0">
        <span className="text-[#9B93BC] whitespace-nowrap shrink-0">{activePreset.storeName}</span>
        <span className="text-[#453D69]" aria-hidden="true">/</span>
        <h1 className="font-display text-[15px] font-bold text-[#F5F3FF] tracking-[-0.01em] truncate">
          {TAB_TITLES[activeTab]}
        </h1>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenSheetsExport}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-[13px] font-medium text-[#39FF88] bg-[#39FF88]/10 border border-[#39FF88]/30 rounded-lg hover:bg-[#39FF88]/18 hover:border-[#39FF88]/50 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF88]"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Export to Sheets
        </button>
        <button
          type="button"
          onClick={onTriggerUpload}
          className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#101019] bg-[#B6FF00] rounded-lg hover:bg-[#C6FF33] shadow-[0_0_18px_rgba(182,255,0,0.2)] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B6FF00]"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload Video
        </button>
      </div>
    </header>
  );
}
