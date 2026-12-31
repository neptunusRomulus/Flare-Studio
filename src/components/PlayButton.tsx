import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import Tooltip from '@/components/ui/tooltip';
import type { FlareLaunchMode } from '@/hooks/useFlareEngine';
import {
  getPlayButtonMode,
  subscribePlayButtonMode,
  type PlayButtonMode,
} from '@/editor/playButtonSettings';
import { Play } from 'lucide-react';

export type PlayButtonProps = {
  isRunning: boolean;
  lastError: string | null;
  hasProject: boolean;
  hasMap: boolean;
  warnings?: string[];
  onLaunch: (mode: FlareLaunchMode) => void;
  /** Shorter control that fits inside the map-tab strip next to the create-map button. */
  compact?: boolean;
};

/** Green play control. Plays the open map, or opens the Flare main menu when Engine Settings says so. */
export default function PlayButton({ isRunning, lastError, hasProject, hasMap, warnings = [], onLaunch, compact = false }: PlayButtonProps) {
  const [mode, setMode] = useState<PlayButtonMode>(() => getPlayButtonMode());
  const [warningOpen, setWarningOpen] = useState(false);

  useEffect(() => subscribePlayButtonMode(() => setMode(getPlayButtonMode())), []);

  const isMainMenu = mode === 'main-menu';
  const canPlayMap = hasProject && hasMap && !isRunning;
  const playLabel = isMainMenu ? 'Play New Game (Main Menu)' : 'Play Current Map';
  const playClass = isRunning
    ? 'text-orange-400 cursor-wait'
    : 'text-green-500 hover:text-green-400 dark:text-green-400 dark:hover:text-green-300';

  const handlePlay = () => {
    if (isRunning) return;
    if (isMainMenu) {
      if (!hasProject) return;
      onLaunch('main-menu');
      return;
    }
    if (!canPlayMap) return;
    if (warnings.length > 0) {
      setWarningOpen(true);
      return;
    }
    onLaunch('current-map');
  };

  const playAnyway = () => {
    setWarningOpen(false);
    onLaunch('current-map');
  };

  const tooltip = isRunning ? 'Flare engine is running' : lastError ? `${playLabel}: ${lastError}` : playLabel;

  return (
    <div className={`flex items-center no-drag ${compact ? 'relative' : ''}`}>
      <Tooltip content={tooltip} side="bottom">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={isRunning}
          onClick={handlePlay}
          aria-label={isRunning ? 'Flare engine is running' : playLabel}
          className={`${compact ? 'h-6 w-6' : 'h-8 w-8'} rounded-none bg-transparent p-0 shadow-none hover:bg-transparent ${playClass}`}
        >
          {isRunning ? (
            <span className="h-2 w-2 rounded-full bg-orange-400 animate-pulse" />
          ) : (
            <Play className={`${compact ? 'h-4 w-4' : 'h-5 w-5'} icon-fill`} />
          )}
        </Button>
      </Tooltip>
      {!isMainMenu && warnings.length > 0 && !isRunning ? (
        <Popover open={warningOpen} onOpenChange={setWarningOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Play warnings"
              className={`${compact ? 'absolute top-1/2 left-full mt-0.5 ml-2 h-6 w-6 -translate-y-1/2' : 'h-8 w-7'} no-click-effect shrink-0 rounded-none bg-transparent p-0 shadow-none hover:bg-transparent text-yellow-400 hover:text-yellow-300`}
            >
              <svg viewBox="0 0 24 24" className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} icon-fill`} aria-hidden="true" focusable="false">
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0ZM11 9a1 1 0 0 1 2 0v3.5a1 1 0 0 1-2 0V9Zm1 6.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z"
                />
              </svg>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" side="bottom" className="w-80 p-2">
            <div className="px-1 pb-1 text-xs font-medium">Enemy setup issues in this map</div>
            <ul className="space-y-1 px-1 pb-2 text-xs text-muted-foreground">
              {warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
            <div className="flex justify-end gap-1.5">
              <Button type="button" size="sm" variant="ghost" onClick={() => setWarningOpen(false)}>Cancel</Button>
              <Button type="button" size="sm" onClick={playAnyway}>Play anyway</Button>
            </div>
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
