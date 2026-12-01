import Pusher from 'pusher';
import type { PublicState } from '../../shared/game.js';

let client: Pusher | null | undefined;

function createClient(): Pusher | null {
  const appId = process.env.PUSHER_APP_ID;
  const key = process.env.PUSHER_KEY;
  const secret = process.env.PUSHER_SECRET;
  const cluster = process.env.PUSHER_CLUSTER;

  if (!appId || !key || !secret || !cluster) {
    console.warn(
      'Pusher environment variables are incomplete. Live updates are disabled; clients will poll.',
    );
    return null;
  }

  return new Pusher({
    appId,
    key,
    secret,
    cluster,
    useTLS: true,
  });
}

export function getPusher(): Pusher | null {
  if (client === undefined) {
    client = createClient();
  }
  return client;
}

export function roomChannel(code: string): string {
  return `room-${code}`;
}

export async function publishPublicState(state: PublicState): Promise<void> {
  const pusher = getPusher();
  if (!pusher) {
    return;
  }

  try {
    await pusher.trigger(roomChannel(state.code), 'state', state);
  } catch (error) {
    // The canonical state is already saved. Clients can recover with GET /api/state.
    console.error('Could not publish room state', error);
  }
}
