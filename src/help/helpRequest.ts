/** Open the Help dialog on a specific article from anywhere (no prop drilling). */
export const HELP_TOPIC_EVENT = 'flare:open-help-topic';

export function requestHelpTopic(topic: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<string>(HELP_TOPIC_EVENT, { detail: topic }));
}

export function subscribeHelpTopic(handler: (topic: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const topic = (event as CustomEvent<string>).detail;
    if (typeof topic === 'string' && topic) handler(topic);
  };
  window.addEventListener(HELP_TOPIC_EVENT, listener);
  return () => window.removeEventListener(HELP_TOPIC_EVENT, listener);
}
