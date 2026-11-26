import Pusher from 'pusher-js';
import type { PublicState } from '../../shared/game';

export type LiveStatus = 'connected' | 'connecting' | 'reconnecting' | 'polling' | 'offline';

type SubscriptionHandlers = {
  onState: (state: PublicState) => void;
  onStatus: (status: LiveStatus) => void;
  onReconnect: () => void;
};

let pusher: Pusher | null = null;

function getPusher(): Pusher | null {
  if (pusher) {
    return pusher;
  }

  const key = import.meta.env.VITE_PUSHER_KEY;
  const cluster = import.meta.env.VITE_PUSHER_CLUSTER;
  if (!key || !cluster) {
    return null;
  }

  try {
    pusher = new Pusher(key, {
      cluster,
      forceTLS: true,
    });
    return pusher;
  } catch (error) {
    console.error('Could not start Pusher', error);
    return null;
  }
}

export function subscribeToRoom(code: string, handlers: SubscriptionHandlers): () => void {
  const client = getPusher();
  if (!client) {
    handlers.onStatus('polling');
    return () => undefined;
  }

  const channelName = `room-${code}`;
  const channel = client.subscribe(channelName);
  handlers.onStatus(client.connection.state === 'connected' ? 'connected' : 'connecting');

  const handleState = (state: PublicState): void => {
    if (state && typeof state.version === 'number' && state.code === code) {
      handlers.onState(state);
    }
  };

  const connected = (): void => {
    handlers.onStatus('connected');
    handlers.onReconnect();
  };

  const stateChange = (states: { current: string }): void => {
    switch (states.current) {
      case 'connected':
        handlers.onStatus('connected');
        break;
      case 'connecting':
        handlers.onStatus('connecting');
        break;
      case 'disconnected':
        handlers.onStatus('reconnecting');
        break;
      case 'unavailable':
      case 'failed':
        handlers.onStatus('polling');
        break;
      default:
        handlers.onStatus('connecting');
    }
  };

  channel.bind('state', handleState);
  client.connection.bind('connected', connected);
  client.connection.bind('state_change', stateChange);

  if (client.connection.state === 'connected') {
    handlers.onReconnect();
  }

  return () => {
    channel.unbind('state', handleState);
    client.connection.unbind('connected', connected);
    client.connection.unbind('state_change', stateChange);
    client.unsubscribe(channelName);
  };
}
