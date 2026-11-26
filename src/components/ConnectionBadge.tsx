import { Show } from 'solid-js';
import type { LiveStatus } from '../lib/pusher';

type Props = {
  status: LiveStatus;
  online: boolean;
};

const LABELS: Record<LiveStatus, string> = {
  connected: 'Live',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  polling: 'Polling',
  offline: 'Offline',
};

export function ConnectionBadge(props: Props) {
  const status = (): LiveStatus => (props.online ? props.status : 'offline');

  return (
    <span
      class={`connection-badge connection-${status()}`}
      role="status"
      title={
        status() === 'polling'
          ? 'Live updates are unavailable. The game is refreshing every few seconds.'
          : undefined
      }
    >
      <span class="connection-dot" aria-hidden="true" />
      <Show when={status() === 'polling'} fallback={LABELS[status()]}>
        Polling
      </Show>
    </span>
  );
}
