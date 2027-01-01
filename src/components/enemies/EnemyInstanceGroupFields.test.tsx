// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EnemyInstanceGroupFields from './EnemyInstanceGroupFields';

function renderFields(values: Record<string, string>, onChange = vi.fn()) {
  render(
    <EnemyInstanceGroupFields
      values={values}
      fallbackLevel="1"
      fallbackNumber="1"
      presetCategory="goblin"
      onChange={onChange}
    />,
  );
  return onChange;
}

describe('EnemyInstanceGroupFields', () => {
  it('shows a placement level override, group size, chance and category', () => {
    renderFields({ map_level: '3,7', number: '2,4', chance: '35', category: 'beast' });
    expect(screen.getByLabelText('Enemy instance level Level')).toHaveValue(3);
    expect(screen.getByLabelText('Enemy instance level Max')).toHaveValue(7);
    expect(screen.getByLabelText('Enemy instance group size Count')).toHaveValue(2);
    expect(screen.getByLabelText('Enemy instance group size Max')).toHaveValue(4);
    expect(screen.getByLabelText('Enemy instance spawn chance')).toHaveValue(35);
    expect(screen.getByLabelText('Enemy instance category')).toHaveValue('beast');
  });

  it('writes range, chance and category properties', () => {
    const onChange = renderFields({ map_level: '3', number: '2' });
    fireEvent.change(screen.getByLabelText('Enemy instance level Max'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Enemy instance group size Max'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Enemy instance spawn chance'), { target: { value: '35' } });
    fireEvent.change(screen.getByLabelText('Enemy instance category'), { target: { value: 'beast' } });
    expect(onChange).toHaveBeenCalledWith('map_level', '3,7');
    expect(onChange).toHaveBeenCalledWith('number', '2,4');
    expect(onChange).toHaveBeenCalledWith('chance', '35');
    expect(onChange).toHaveBeenCalledWith('category', 'beast');
  });

  it('clears an override when its field is emptied', () => {
    const onChange = renderFields({ category: 'beast' });
    fireEvent.change(screen.getByLabelText('Enemy instance category'), { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith('category', null);
  });

  it('clamps spawn chance on blur and canonicalizes ranges', () => {
    const onChange = renderFields({ map_level: '3', number: '2', chance: '150' });
    fireEvent.blur(screen.getByLabelText('Enemy instance spawn chance'));
    expect(onChange).toHaveBeenCalledWith('chance', '100');
  });
});
