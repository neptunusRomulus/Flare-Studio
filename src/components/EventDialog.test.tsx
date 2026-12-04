// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('@/context/AppContext', () => ({
  useAppContext: () => ({ controls: { currentProjectPath: null }, itemsList: [] }),
}));

import EventDialog from '@/components/EventDialog';

afterEach(cleanup);

describe('EventDialog script window', () => {
  it('titles the script window with the event name, not its scripts/ path', () => {
    render(<EventDialog open onOpenChange={() => {}} eventLocation={null} scriptPath="scripts/open_gate.txt" />);
    expect(screen.getByRole('heading', { name: 'Open Gate' })).toBeTruthy();
    expect(screen.queryByText('scripts/open_gate.txt')).toBeNull();
  });
});
