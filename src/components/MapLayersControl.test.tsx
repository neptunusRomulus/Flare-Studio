// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import MapLayersControl from './MapLayersControl';
import type { TileLayer } from '@/types';

afterEach(cleanup);

const layers = [
  { id: 1, name: 'Ground', type: 'background', data: [], visible: true, transparency: 1 },
  { id: 2, name: 'Constructor-like', type: 'constructor', data: [], visible: true, transparency: 1 },
  { id: 3, name: 'Prototype-like', type: '__proto__', data: [], visible: true, transparency: 1 },
  { id: 4, name: 'snowtop', type: 'snowtop', data: [], visible: true, transparency: 1 },
] as unknown as TileLayer[];

describe('MapLayersControl', () => {
  it('labels crafted prototype-like layer types safely and keeps every tile layer selectable', () => {
    const onSelectLayer = vi.fn();
    render(
      <MapLayersControl
        layers={layers}
        activeLayerId={4}
        onSelectLayer={onSelectLayer}
        onToggleVisibility={() => {}}
      />,
    );
    expect(screen.getByText('Ground')).toBeTruthy();
    expect(screen.getByText('Constructor-like')).toBeTruthy();
    expect(screen.getByText('Prototype-like')).toBeTruthy();
    expect(screen.getByText('snowtop')).toBeTruthy();
    expect(screen.getAllByTitle('snowtop').length).toBeGreaterThan(0);
  });
});
