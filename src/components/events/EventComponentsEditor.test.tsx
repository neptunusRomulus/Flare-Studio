// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import EventComponentsEditor from '@/components/events/EventComponentsEditor';

afterEach(cleanup);

describe('EventComponentsEditor', () => {
  it('shows a supported component as a card with an inline value', () => {
    const onChange = vi.fn();
    render(<EventComponentsEditor components={[{ key: 'reward_xp', value: '100' }]} onChange={onChange} />);

    expect(screen.getByText('Rewards XP')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Rewards XP value 1'), { target: { value: '250' } });
    expect(onChange).toHaveBeenCalledWith([{ key: 'reward_xp', value: '250' }]);
  });

  it('renders boolean components as a switch and writes an explicit false', () => {
    const onChange = vi.fn();
    render(<EventComponentsEditor components={[{ key: 'stash', value: 'true' }]} onChange={onChange} />);

    const toggle = screen.getByRole('switch', { name: 'Opens the stash 1' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith([{ key: 'stash', value: 'false' }]);
  });

  it('offers every component in a searchable card grid, not a key datalist', () => {
    const onChange = vi.fn();
    render(<EventComponentsEditor components={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Add component' }));
    expect(screen.getByRole('button', { name: /Rewards XP/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Spawns an enemy/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Shows a cutscene/ })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search components'), { target: { value: 'spawn' } });
    expect(screen.queryByRole('button', { name: /Rewards XP/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Spawns an enemy/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Spawns an enemy/ }));
    expect(onChange).toHaveBeenCalledWith([{ key: 'spawn', value: '' }]);
  });

  it('hides a single-use component that the step already has but keeps repeatable ones', () => {
    render(
      <EventComponentsEditor
        components={[{ key: 'music', value: 'music/cave.ogg' }, { key: 'msg', value: 'Hello' }]}
        onChange={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add component' }));
    expect(screen.queryByRole('button', { name: /^Changes music/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Shows a message/ })).toBeTruthy();
  });

  it('keeps an unknown component editable as a raw key and value card', () => {
    const onChange = vi.fn();
    render(<EventComponentsEditor components={[{ key: 'legacy_thing', value: 'x' }]} onChange={onChange} />);

    expect(screen.getByText('Custom component')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Event component key 1'), { target: { value: 'other_thing' } });
    expect(onChange).toHaveBeenCalledWith([{ key: 'other_thing', value: 'x' }]);
  });

  it('adds a blank custom card from the picker for a new raw key', () => {
    const onChange = vi.fn();
    render(<EventComponentsEditor components={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Add component' }));
    fireEvent.click(screen.getByRole('button', { name: /Custom component/ }));
    expect(onChange).toHaveBeenCalledWith([{ key: '', value: '' }]);
  });
});
