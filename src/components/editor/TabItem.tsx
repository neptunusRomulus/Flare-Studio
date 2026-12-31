import { forwardRef, type HTMLAttributes } from 'react';
import { Button } from '@/components/ui/button';
import { ToggleGroupItem } from '@/components/ui/toggle-group';
import Tooltip from '@/components/ui/tooltip';
import { ChevronDown, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type TabEntry = { id: string; name: string; tabType?: 'map' | 'enemy' };

type Props = {
  tab: TabEntry;
  activeTabId: string | null;
  onOpenMapSettings: () => void;
  onCloseEnemyTab: (tabId: string) => void;
  /** True while this tab's map is still loading (spinner shown, click ignored). */
  loading?: boolean;
  onPrefetch?: (tabId: string) => void;
  /** True while the open-maps list is showing under this tab. */
  listOpen?: boolean;
} & HTMLAttributes<HTMLDivElement>;

const TabItem = forwardRef<HTMLDivElement, Props>(function TabItem({
  tab,
  activeTabId,
  onOpenMapSettings,
  onCloseEnemyTab,
  loading,
  onPrefetch,
  listOpen,
  className,
  onMouseEnter,
  ...triggerProps
}, ref) {
  const active = tab.id === activeTabId;
  return (
    <div
      ref={ref}
      {...triggerProps}
      className={cn('flex w-32 shrink-0 items-center', className)}
      data-tab-id={tab.id}
      onMouseEnter={(event) => {
        onPrefetch?.(tab.id);
        onMouseEnter?.(event);
      }}
    >
      <ToggleGroupItem
        value={tab.id}
        size="sm"
        title={`${tab.name} — show all open maps`}
        aria-label={tab.name}
        aria-haspopup="listbox"
        aria-expanded={Boolean(listOpen)}
        className={cn(
          'h-6 min-w-0 flex-1 gap-1 rounded-md px-2 text-xs font-medium shadow-none no-drag',
          'bg-transparent text-orange-50 hover:bg-orange-500 hover:text-white',
          'data-[state=on]:bg-orange-800 data-[state=on]:text-white data-[state=on]:hover:bg-orange-800 data-[state=on]:hover:text-white',
          'focus-visible:ring-orange-300 focus-visible:ring-offset-0 dark:focus-visible:ring-orange-200',
        )}
      >
        {loading ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden /> : null}
        <span className="truncate">{tab.name}</span>
        <ChevronDown
          className={cn('h-3 w-3 shrink-0 transition-transform', listOpen && 'rotate-180')}
          aria-hidden
        />
      </ToggleGroupItem>
      {active && tab.tabType !== 'enemy' && (
        <Tooltip content="Edit Map Settings" side="bottom">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={(event) => { event.stopPropagation(); onOpenMapSettings(); }}
            className="h-5 w-5 shrink-0 rounded-md p-0 text-orange-50 hover:bg-orange-500 hover:text-white"
            aria-label="Edit Map Settings"
          >
            <svg viewBox="0 0 24 24" className="h-3 w-3 icon-fill" aria-hidden="true" focusable="false">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58ZM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6Z"
              />
            </svg>
          </Button>
        </Tooltip>
      )}
      {tab.tabType === 'enemy' && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={(event) => { event.stopPropagation(); onCloseEnemyTab(tab.id); }}
          className="h-5 w-5 shrink-0 rounded-md p-0 text-orange-50 hover:bg-orange-500 hover:text-white"
          aria-label="Close enemy tab"
          title="Close"
        >
          <X className="h-3 w-3" />
        </Button>
      )}
    </div>
  );
});

export default TabItem;
