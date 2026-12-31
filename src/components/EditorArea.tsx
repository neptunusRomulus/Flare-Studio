import React from 'react';
import TopBar from '@/components/TopBar';
import { BRAND_MARK_INSET_CLASS } from '@/components/brand/BrandMark';
import PlayButton, { type PlayButtonProps } from '@/components/PlayButton';
import EditorCanvas from '@/components/EditorCanvas';
import type { MapObject } from '@/types';

type TopBarProps = {
  toolbarExpanded: boolean;
  containerRef: React.RefObject<HTMLDivElement>;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
  handleUndo: () => void;
  handleRedo: () => void;
  handleZoomIn: () => void;
  handleZoomOut: () => void;
  handleResetZoom: () => void;
  tipsMinimized: boolean;
  setTipsMinimized: (v: boolean) => void;
  setShowHelp: (v: boolean) => void;
  isEnemyTabActive: boolean;
};

type Props = {
  topBarProps: TopBarProps;
  canvasCtx: React.ComponentProps<typeof EditorCanvas>['ctx'];
  bottomToolbarProps: React.ComponentProps<typeof EditorCanvas>['bottomToolbarProps'];
  isDarkMode: boolean;
  overlay?: React.ReactNode;
  /** Floating rounded-square logo menu; inside the map-tab strip or inset from the top-left of the canvas. */
  appMenu?: React.ReactNode;
  /** Green play control; beside the app icon, or inside the map-tab strip beside + when tabs show. */
  play?: PlayButtonProps;
};

const EditorArea: React.FC<Props> = ({ topBarProps, canvasCtx, bottomToolbarProps, isDarkMode, overlay, appMenu, play }) => {
  // With map tabs showing, the logo parks next to the tab strip instead of the canvas corner.
  const logoInTabStrip = Boolean(canvasCtx.mapInitialized && canvasCtx.mapTabs && canvasCtx.mapTabs.tabs.length > 0);

  return (
    <section className="flex-1 min-w-0 flex flex-col relative">
      {(appMenu || play) && !logoInTabStrip ? (
        <div className={`floats-below-window-bar absolute ${BRAND_MARK_INSET_CLASS} z-10 flex items-center gap-2`}>
          {appMenu}
          {play ? <PlayButton {...play} /> : null}
        </div>
      ) : null}

      <TopBar
        toolbarExpanded={topBarProps.toolbarExpanded}
        containerRef={topBarProps.containerRef}
        onMouseEnter={topBarProps.onMouseEnter}
        onMouseLeave={topBarProps.onMouseLeave}
        onFocus={topBarProps.onFocus}
        onBlur={topBarProps.onBlur}
        handleUndo={topBarProps.handleUndo}
        handleRedo={topBarProps.handleRedo}
        handleZoomIn={topBarProps.handleZoomIn}
        handleZoomOut={topBarProps.handleZoomOut}
        handleResetZoom={topBarProps.handleResetZoom}
        tipsMinimized={topBarProps.tipsMinimized}
        setTipsMinimized={topBarProps.setTipsMinimized}
        setShowHelp={topBarProps.setShowHelp}
        isEnemyTabActive={topBarProps.isEnemyTabActive}
      />

      {overlay}
      <EditorCanvas ctx={canvasCtx} bottomToolbarProps={bottomToolbarProps} isDarkMode={isDarkMode} appMenu={logoInTabStrip ? appMenu : undefined} play={logoInTabStrip && play ? <PlayButton {...play} compact /> : undefined} />
    </section>
  );
};

export default EditorArea;
