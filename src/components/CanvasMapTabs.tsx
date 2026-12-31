import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup } from '@/components/ui/toggle-group';
import Tooltip from '@/components/ui/tooltip';
import TabItem from '@/components/editor/TabItem';
import { cn } from '@/lib/utils';
import { Check, Plus } from 'lucide-react';

type TabEntry = {
  id: string;
  name: string;
  tabType?: 'map' | 'enemy';
};

type Props = {
  tabs: TabEntry[];
  activeTabId: string | null;
  onSwitchTab: (tabId: string) => void;
  onOpenMapSettings: () => void;
  onCloseTab: (tabId: string) => void;
  onCreateNewMap: () => void;
  /** Tab currently loading after a click; shown active with a spinner. */
  switchingTabId?: string | null;
  /** Hover prefetch for a same-project tab. */
  onPrefetchTab?: (tabId: string) => void;
  /** Floating logo menu; sits at the far left inside the strip. */
  appMenu?: ReactNode;
  /** Green play control shown inside the strip next to the create-map button. */
  play?: ReactNode;
};

/** Orange map-tab strip, flush under the mapCanvas inner stroke. Square top, rounded bottom. */
export default function CanvasMapTabs({
  tabs = [],
  activeTabId,
  onSwitchTab,
  onOpenMapSettings,
  onCloseTab,
  onCreateNewMap,
  switchingTabId,
  onPrefetchTab,
  appMenu,
  play,
}: Props) {
  const [allTabsOpen, setAllTabsOpen] = useState(false);

  if (tabs.length === 0) return null;

  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  const shownTab = (switchingTabId && tabs.find((tab) => tab.id === switchingTabId)) || activeTab;
  const highlightedTabId = switchingTabId ?? activeTabId;

  return (
    <div className="floats-below-window-bar pointer-events-none absolute top-px left-1/2 z-20 flex -translate-x-1/2 justify-center">
      <div className="map-tab-strip pointer-events-auto relative flex h-8 max-w-[min(100%,42rem)] items-center gap-0.5 rounded-none rounded-b-lg bg-orange-600 px-1.5 pb-0.5 shadow-sm">
        {appMenu ? <div className="flex shrink-0 items-center pt-1">{appMenu}</div> : null}
        <ToggleGroup
          type="single"
          value={highlightedTabId ?? ''}
          onValueChange={(id) => { if (id) onSwitchTab(id); }}
          size="sm"
          className="min-w-0 justify-start gap-0.5 no-drag"
        >
          {shownTab && (
            <Popover open={allTabsOpen} onOpenChange={setAllTabsOpen}>
              <PopoverTrigger asChild>
                <TabItem
                  key={shownTab.id}
                  tab={shownTab}
                  activeTabId={switchingTabId ? null : activeTabId}
                  onOpenMapSettings={onOpenMapSettings}
                  onCloseEnemyTab={onCloseTab}
                  loading={shownTab.id === switchingTabId}
                  onPrefetch={onPrefetchTab}
                  listOpen={allTabsOpen}
                />
              </PopoverTrigger>
              <PopoverContent align="start" side="bottom" className="w-64 p-1" aria-label="Open maps">
                <div className="minimal-scroll max-h-72 overflow-y-auto" role="listbox" aria-label="Open maps">
                  {tabs.map((tab) => {
                    const active = tab.id === activeTabId;
                    const loading = tab.id === switchingTabId;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => onPrefetchTab?.(tab.id)}
                        onClick={() => {
                          onSwitchTab(tab.id);
                          setAllTabsOpen(false);
                        }}
                        aria-current={active ? 'true' : undefined}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs',
                          active || loading ? 'bg-accent text-accent-foreground' : 'hover:bg-accent hover:text-accent-foreground',
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate" title={tab.name}>{tab.name}</span>
                        {tab.tabType === 'enemy' && (
                          <span className="shrink-0 text-[10px] uppercase text-muted-foreground">Enemy</span>
                        )}
                        {loading ? <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          )}
        </ToggleGroup>
        <Tooltip content="Create a new map" side="bottom">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCreateNewMap}
            className="h-6 w-6 shrink-0 rounded-md p-0 text-orange-50 hover:bg-orange-500 hover:text-white no-drag"
            aria-label="Create new map"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </Tooltip>
        {play ? <div className="ml-0.5 flex shrink-0 items-center">{play}</div> : null}
      </div>
    </div>
  );
}
