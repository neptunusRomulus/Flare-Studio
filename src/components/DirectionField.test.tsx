// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import DirectionField from './DirectionField';

afterEach(cleanup);

describe('DirectionField', () => {
  it('writes Flare direction numbers', () => {
    const onChange = vi.fn();
    render(<DirectionField value="" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Facing north' }));
    expect(onChange).toHaveBeenLastCalledWith('3');

    fireEvent.click(screen.getByRole('button', { name: 'Facing southwest' }));
    expect(onChange).toHaveBeenLastCalledWith('0');

    fireEvent.click(screen.getByRole('button', { name: 'Facing southeast' }));
    expect(onChange).toHaveBeenLastCalledWith('6');
  });

  it('selects a direction written as a compass name', () => {
    render(<DirectionField value="NW" onChange={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Facing northwest' })).toHaveAttribute('aria-pressed', 'true');
  });
});
