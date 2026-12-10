// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { requestHelpTopic, subscribeHelpTopic } from './helpRequest';

describe('help topic requests', () => {
  it('delivers the topic to a subscriber and stops after unsubscribe', () => {
    const handler = vi.fn();
    const unsubscribe = subscribeHelpTopic(handler);
    requestHelpTopic('spritesheets');
    expect(handler).toHaveBeenCalledWith('spritesheets');
    unsubscribe();
    requestHelpTopic('spritesheets');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
