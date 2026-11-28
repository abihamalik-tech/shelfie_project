import {
  BarChart3,
  Camera,
  Hexagon,
  Layers,
  Sparkles,
  Video,
} from 'lucide-react';
import type { NavTab, StoreCameraPreset, VideoSourceMode } from '../types/shopwatch';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  presets: StoreCameraPreset[];
  activePreset: StoreCameraPreset;
  onSelectPreset: (storeId: string) => void;
  sourceMode: VideoSourceMode;
  unacknowledgedAlerts: number;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  description: string;
  icon: typeof Video;
}> = [
  {
    id: 'monitor',
    label: 'Live Scanner',
    description: 'Feed, minimap & heatmap',
    icon: Video,
  },
  {
    id: 'zones',
    label: 'Product Zones',
    description: 'Product types & thresholds',
    icon: Hexagon,
  },
  {
    id: 'analytics',
    label: 'Analytics',
    description: 'Impact, keys & peak hours',
    icon: BarChart3,
  },
  {
    id: 'insights',
    label: 'AI Insights',
    description: 'Sales advisor & Q&A',
    icon: Sparkles,
  },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  presets,
  activePreset,
  onSelectPreset,
  sourceMode,
  unacknowledgedAlerts,
}: SidebarProps) {
  return (
    <aside className="w-[256px] shrink-0 bg-[#131120] border-r border-[#26213C] flex flex-col justify-between min-h-screen select-none">
      <div>
        {/* Brand Wordmark */}
        <div className="h-16 px-5 border-b border-[#26213C] flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#8B35FF] to-[#39FF88] p-[1px] shrink-0 shadow-[0_0_16px_rgba(139,53,255,0.3)]">
            <div className="w-full h-full rounded-[7px] bg-[#171525] flex items-center justify-center">
              <Layers className="w-4 h-4 text-[#B6FF00]" strokeWidth={2.2} />
            </div>
          </div>
          <span className="font-display text-[18px] font-bold tracking-tight text-[#F5F3FF] whitespace-nowrap">
            Shelfie
          </span>
        </div>

        {/* Store / Camera Switcher */}
        <div className="px-4 py-4 border-b border-[#26213C]">
          <label
            htmlFor="store-camera-select"
            className="block text-[12px] font-medium text-[#A49CC4] mb-1.5"
          >
            Store Camera
          </label>
          <div className="relative">
            <Camera className="w-3.5 h-3.5 text-[#8B35FF] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="store-camera-select"
              value={activePreset.storeId}
              onChange={(e) => onSelectPreset(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-[13px] font-medium text-[#F5F3FF] bg-[#171525] border border-[#2C2647] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8B35FF]/35 focus:border-[#8B35FF] transition-colors cursor-pointer"
            >
              {presets.map((p) => (
                <option key={p.storeId} value={p.storeId} className="bg-[#171525] text-[#F5F3FF]">
                  {p.storeName} ({p.cameraId})
                </option>
              ))}
            </select>
          </div>
          <p className="mt-2 text-[12px] text-[#8E86B0] leading-snug">
            {activePreset.location}
          </p>
        </div>

        {/* Primary Workspace Navigation */}
        <nav aria-label="Workspace navigation" className="px-3 py-4 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B35FF] ${
                  active
                    ? 'bg-gradient-to-r from-[#8B35FF]/20 via-[#8B35FF]/10 to-transparent text-[#F5F3FF] border border-[#8B35FF]/45 shadow-[0_0_20px_rgba(139,53,255,0.14)]'
                    : 'text-[#9B93BC] hover:bg-[#1A172B] hover:text-[#F5F3FF] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#B6FF00]' : 'text-[#78709E]'}`}
                    strokeWidth={2}
                  />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium leading-tight whitespace-nowrap">
                      {item.label}
                    </div>
                    <div
                      className={`text-[11.5px] leading-tight mt-0.5 truncate ${
                        active ? 'text-[#C6BFE4]' : 'text-[#746B99]'
                      }`}
                    >
                      {item.description}
                    </div>
                  </div>
                </div>
                {item.id === 'monitor' && unacknowledgedAlerts > 0 && (
                  <span className="text-[11px] font-mono tabular-nums font-semibold shrink-0 ml-2 text-[#B6FF00]">
                    {unacknowledgedAlerts}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Privacy & Feed Info */}
      <div className="px-5 py-4 border-t border-[#26213C] text-[12px] text-[#8E86B0] space-y-1.5">
        <div className="font-medium text-[#E4DFFF]">Privacy-First Vision</div>
        <p className="leading-relaxed">
          Anonymous shopper paths only. No facial recognition or personal identifiers stored.
        </p>
        <div className="pt-1 text-[11.5px] font-mono text-[#7C74A3]">
          Source:{' '}
          <span className="text-[#39FF88]">
            {sourceMode === 'simulation'
              ? 'Sample CCTV'
              : sourceMode === 'upload'
                ? 'Uploaded Clip'
                : 'Live Webcam'}
          </span>
        </div>
      </div>
    </aside>
  );
}
