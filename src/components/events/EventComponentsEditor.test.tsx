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

describe('EventComponentsEditor smart values', () => {
  it('offers all project maps in a searchable picker', () => {
    const onChange = vi.fn();
    render(
      <EventComponentsEditor
        components={[{ key: 'intermap', value: '' }]}
        onChange={onChange}
        maps={['Cave.json', 'Town.txt']}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Choose map 1' }));
    fireEvent.change(screen.getByLabelText('Search maps'), { target: { value: 'cav' } });
    expect(screen.queryByRole('button', { name: /Town/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Cave/ }));
    expect(onChange).toHaveBeenCalledWith([{ key: 'intermap', value: 'maps/Cave.txt' }]);
  });

  it('keeps X and Y when the map changes', () => {
    const onChange = vi.fn();
    render(
      <EventComponentsEditor
        components={[{ key: 'intermap', value: 'maps/Cave.txt,4,5' }]}
        onChange={onChange}
        maps={['Cave.json', 'Town.txt']}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Choose map 1' }));
    fireEvent.click(screen.getByRole('button', { name: /Town/ }));
    expect(onChange).toHaveBeenCalledWith([{ key: 'intermap', value: 'maps/Town.txt,4,5' }]);
  });

  it('offers procgen rules in a searchable picker', () => {
    const onChange = vi.fn();
    render(
      <EventComponentsEditor
        components={[{ key: 'procgen_filename', value: '' }]}
        onChange={onChange}
        procgenRules={['maps/procgen_rules/cave.txt']}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Browse Generates a map 1' }));
    fireEvent.change(screen.getByLabelText('Search procgen files'), { target: { value: 'cave' } });
    fireEvent.click(screen.getByRole('button', { name: /cave/ }));
    expect(onChange).toHaveBeenCalledWith([{ key: 'procgen_filename', value: 'maps/procgen_rules/cave.txt' }]);
  });

  it('edits X and Y on an existing map link without losing the map', () => {
    const onChange = vi.fn();
    render(
      <EventComponentsEditor
        components={[{ key: 'intermap', value: 'maps/Cave.txt,4,5' }]}
        onChange={onChange}
        maps={['Cave.json']}
      />,
    );

    fireEvent.change(screen.getByLabelText('Map X 1'), { target: { value: '9' } });
    expect(onChange).toHaveBeenCalledWith([{ key: 'intermap', value: 'maps/Cave.txt,9,5' }]);
  });

  it('offers random map lists in a searchable picker', () => {
    const onChange = vi.fn();
    render(
      <EventComponentsEditor
        components={[{ key: 'intermap_random', value: '' }]}
        onChange={onChange}
        randomMapLists={['maps/random/lists/cave.txt', 'maps/random/lists/town.txt']}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Choose random map list 1' }));
    fireEvent.change(screen.getByLabelText('Search random map lists'), { target: { value: 'town' } });
    fireEvent.click(screen.getByRole('button', { name: /town/ }));
    expect(onChange).toHaveBeenCalledWith([{ key: 'intermap_random', value: 'maps/random/lists/town.txt' }]);
  });

  it('offers a project file picker without removing free text', () => {
    const onChange = vi.fn();
    render(
      <EventComponentsEditor
        components={[{ key: 'script', value: '' }]}
        onChange={onChange}
        scripts={['scripts/door.txt', 'scripts/intro.txt']}
      />,
    );

    expect(screen.getByRole('button', { name: 'Calls event value 1' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Calls event value 1' }));
    fireEvent.change(screen.getByLabelText('Search events'), { target: { value: 'door' } });
    fireEvent.click(screen.getByRole('button', { name: /Door/ }));
    expect(onChange).toHaveBeenCalledWith([{ key: 'script', value: 'scripts/door.txt' }]);
  });
});
