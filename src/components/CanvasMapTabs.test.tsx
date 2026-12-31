import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CanvasMapTabs from './CanvasMapTabs';

const noop = () => {};
const tabs = [{ id: 'map-a', name: 'Map A' }];

const render = (appMenu?: React.ReactNode, play?: React.ReactNode) => renderToStaticMarkup(
  <CanvasMapTabs
    tabs={tabs}
    activeTabId="map-a"
    onSwitchTab={noop}
    onOpenMapSettings={noop}
    onCloseTab={noop}
    onCreateNewMap={noop}
    appMenu={appMenu}
    play={play}
  />,
);

describe('canvas map tabs', () => {
  it('keeps the logo menu at the far left inside the strip, before the current map tab', () => {
    const html = render(<span data-testid="logo">logo</span>);
    expect(html).not.toContain('right-full');
    expect(html.indexOf('data-testid="logo"')).toBeGreaterThan(html.indexOf('bg-orange-600'));
    expect(html.indexOf('data-testid="logo"')).toBeLessThan(html.indexOf('data-tab-id'));
  });

  it('keeps the play control inside the strip next to the create-map button', () => {
    const html = render(<span data-testid="logo">logo</span>, <span data-testid="play">play</span>);
    const logo = html.indexOf('data-testid="logo"');
    const play = html.indexOf('data-testid="play"');
    const createMap = html.indexOf('Create new map');
    expect(logo).toBeGreaterThan(-1);
    expect(play).toBeGreaterThan(createMap);
    expect(play).toBeGreaterThan(logo);
    expect(html).not.toContain('right-full');
  });

  it('renders the play control inside the strip even without a logo menu', () => {
    const html = render(undefined, <span data-testid="play">play</span>);
    expect(html).not.toContain('right-full');
    expect(html.indexOf('data-testid="play"')).toBeGreaterThan(html.indexOf('Create new map'));
  });

  it('renders no logo slot when there is no menu to show', () => {
    const html = render();
    expect(html).not.toContain('right-full');
  });

  it('yields to the window-control reveal bar so the strip is not covered', () => {
    expect(render()).toContain('floats-below-window-bar');
  });
});
