/** Change notifications for views, including other open tabs. */
export type Topic = 'resumes' | 'versions' | 'jobs' | 'letters' | 'activity' | 'settings';

type Listener = (topic: Topic, remote: boolean) => void;

const listeners = new Set<Listener>();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('smartresume') : null;
(channel as unknown as { unref?: () => void } | null)?.unref?.();
channel?.addEventListener('message', (event: MessageEvent<Topic>) => listeners.forEach((l) => l(event.data, true)));

export function emitChange(topic: Topic) {
  listeners.forEach((l) => l(topic, false));
  channel?.postMessage(topic);
}

export function onChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
