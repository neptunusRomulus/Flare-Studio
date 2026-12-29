import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup } from '@/components/ui/toggle-group';
import Tooltip from '@/components/ui/tooltip';
import TabItem from '@/components/editor/TabItem';
import { cn } from '@/lib/utils';
import { Check, ChevronLeft, ChevronRight, List, Plus } from 'lucide-react';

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
  /** Floating logo menu; parks just left of the strip and follows it as the strip grows. */
  appMenu?: ReactNode;
  /** Green play control shown beside the logo menu. */
  play?: ReactNode;
};

const SCROLL_EPSILON = 1;

/** Orange map-tab strip, flush under the mapCanvas inner stroke. Square top, rounded bottom. */
export default function CanvasMapTabs({
  tabs = [],
  activeTabId,
  onSwitchTab,
  onOpenMapSettings,
  onCloseTab,
  onCreateNewMap,
  appMenu,
  play,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ left: false, right: false });
  const [allTabsOpen, setAllTabsOpen] = useState(false);
  const layoutKey = tabs.map((tab) => `${tab.id}:${tab.name}`).join('\u0000');

  const updateOverflow = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const next = {
      left: el.scrollLeft > SCROLL_EPSILON,
      right: maxScroll > SCROLL_EPSILON && el.scrollLeft < maxScroll - SCROLL_EPSILON,
    };
    setOverflow((current) => (
      current.left === next.left && current.right === next.right ? current : next
    ));
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateOverflow();
    el.addEventListener('scroll', updateOverflow, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateOverflow);
    observer?.observe(el);
    window.addEventListener('resize', updateOverflow);
    return () => {
      observer?.disconnect();
      el.removeEventListener('scroll', updateOverflow);
      window.removeEventListener('resize', updateOverflow);
    };
  }, [layoutKey, updateOverflow]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeTabId) return;
    const active = Array.from(el.querySelectorAll<HTMLElement>('[data-tab-id]'))
      .find((node) => node.dataset.tabId === activeTabId);
    if (!active) return;
    const viewport = el.getBoundingClientRect();
    const tabRect = active.getBoundingClientRect();
    let delta = 0;
    if (tabRect.left < viewport.left) delta = tabRect.left - viewport.left;
    else if (tabRect.right > viewport.right) delta = tabRect.right - viewport.right;
    if (delta !== 0) el.scrollTo({ left: el.scrollLeft + delta, behavior: 'smooth' });
  }, [activeTabId, layoutKey]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const handleWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      el.scrollLeft += event.deltaY;
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [layoutKey]);

  if (tabs.length === 0) return null;

  const overflowing = overflow.left || overflow.right;
  const scrollTabs = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const amount = Math.max(160, Math.round(el.clientWidth * 0.75));
    el.scrollBy({ left: direction * amount, behavior: 'smooth' });
  };

  return (
    <div className="floats-below-window-bar pointer-events-none absolute top-px left-1/2 z-20 flex -translate-x-1/2 justify-center">
      <div className="pointer-events-auto relative flex h-8 max-w-[min(100%,42rem)] items-center gap-0.5 rounded-none rounded-b-lg bg-orange-600 px-1.5 pb-0.5 shadow-sm">
        {appMenu || play ? (
          <div className="absolute right-full top-2 mr-2 flex items-center gap-2">
            {appMenu}
            {play}
          </div>
        ) : null}
        {overflowing && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => scrollTabs(-1)}
            disabled={!overflow.left}
            className="h-6 w-5 shrink-0 rounded-md p-0 text-orange-50 hover:bg-orange-500 hover:text-white disabled:opacity-40 no-drag"
            aria-label="Scroll map tabs left"
            title="Scroll map tabs left"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
        )}
        <ToggleGroup
          ref={scrollRef}
          type="single"
          value={activeTabId ?? ''}
          onValueChange={(id) => { if (id) onSwitchTab(id); }}
          size="sm"
          className="map-tab-scroll min-w-0 justify-start gap-0.5 overflow-x-auto no-drag"
        >
          {tabs.map((tab) => (
            <TabItem
              key={tab.id}
              tab={tab}
              activeTabId={activeTabId}
              onOpenMapSettings={onOpenMapSettings}
              onCloseEnemyTab={onCloseTab}
            />
          ))}
        </ToggleGroup>
        {overflowing && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => scrollTabs(1)}
            disabled={!overflow.right}
            className="h-6 w-5 shrink-0 rounded-md p-0 text-orange-50 hover:bg-orange-500 hover:text-white disabled:opacity-40 no-drag"
            aria-label="Scroll map tabs right"
            title="Scroll map tabs right"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        )}
        <Popover open={allTabsOpen} onOpenChange={setAllTabsOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6 shrink-0 rounded-md p-0 text-orange-50 hover:bg-orange-500 hover:text-white no-drag"
              aria-label="Show all open tabs"
              title="All open tabs"
            >
              <List className="h-3.5 w-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" side="bottom" className="w-64 p-1">
            <div className="minimal-scroll max-h-72 overflow-y-auto">
              {tabs.map((tab) => {
                const active = tab.id === activeTabId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      onSwitchTab(tab.id);
                      setAllTabsOpen(false);
                    }}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs',
                      active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent hover:text-accent-foreground',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate" title={tab.name}>{tab.name}</span>
                    {tab.tabType === 'enemy' && (
                      <span className="shrink-0 text-[10px] uppercase text-muted-foreground">Enemy</span>
                    )}
                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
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
      </div>
    </div>
  );
}
