import {
  ROOM_TTL_SECONDS,
  clearPlayerAway,
  markPlayerAway,
  removeExpiredAway,
  removePlayer,
  toPublicState,
  type PublicState,
  type RoomState,
} from '../../shared/game.js';
import { ApiError } from './http.js';
import { publishPublicState } from './pusher.js';
import { redis } from './redis.js';

const MAX_MUTATION_ATTEMPTS = 10;

const COMPARE_AND_SET = `
local current = redis.call("GET", KEYS[1])
if not current then
  return 0
end
local ok, room = pcall(cjson.decode, current)
if not ok then
  return -1
end
if tonumber(room.version) ~= tonumber(ARGV[1]) then
  return 0
end
redis.call("SET", KEYS[1], ARGV[2], "EX", tonumber(ARGV[3]))
return 1
`;

export interface MutationOptions {
  actorId?: string;
  requireActor?: boolean;
  clearActorAway?: boolean;
  publish?: boolean;
}

export function roomKey(code: string): string {
  return `grid-race:room:${code}`;
}

function parseRoom(value: unknown): RoomState | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as RoomState;
    } catch {
      throw new ApiError(500, 'The room data could not be read.');
    }
  }

  if (typeof value !== 'object') {
    throw new ApiError(500, 'The room data could not be read.');
  }

  return value as RoomState;
}

export async function loadRoom(code: string): Promise<RoomState | null> {
  const value = await redis.get<RoomState | string>(roomKey(code));
  return parseRoom(value);
}

export async function createRoomIfAbsent(room: RoomState): Promise<boolean> {
  const result = await redis.set(roomKey(room.code), room, {
    nx: true,
    ex: ROOM_TTL_SECONDS,
  });
  return result === 'OK';
}

async function compareAndSet(code: string, expectedVersion: number, room: RoomState): Promise<boolean> {
  const result = await redis.eval(
    COMPARE_AND_SET,
    [roomKey(code)],
    [String(expectedVersion), JSON.stringify(room), String(ROOM_TTL_SECONDS)],
  );

  const value = Number(result);
  if (value === -1) {
    throw new ApiError(500, 'The room data could not be read.');
  }
  return value === 1;
}

function sleep(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 12 + Math.floor(Math.random() * 25));
  });
}

/**
 * Loads a room, applies a pure mutation and saves it with optimistic locking.
 * A version mismatch simply reloads and retries, so concurrent marks and joins
 * are serialised by Redis.
 *
 * Returning null from the mutation means "no game change". Presence cleanup
 * may still be saved.
 */
export async function mutateRoom(
  code: string,
  mutate: (room: RoomState) => RoomState | null,
  options: MutationOptions = {},
): Promise<RoomState> {
  const publish = options.publish ?? true;
  const clearActorAway = options.clearActorAway ?? true;

  for (let attempt = 0; attempt < MAX_MUTATION_ATTEMPTS; attempt += 1) {
    const room = await loadRoom(code);
    if (!room) {
      throw new ApiError(404, 'Room not found. Check the code and try again.');
    }

    if (options.requireActor) {
      const seated = room.players.some((player) => player.id === options.actorId);
      if (!seated) {
        throw new ApiError(403, 'You are not seated in this room.');
      }
    }

    let working = room;
    if (options.actorId) {
      if (clearActorAway) {
        const withoutAway = clearPlayerAway(working, options.actorId);
        if (withoutAway) {
          working = withoutAway;
        }
      }
      const withoutExpired = removeExpiredAway(working, Date.now(), options.actorId);
      if (withoutExpired) {
        working = withoutExpired;
      }
    } else {
      const withoutExpired = removeExpiredAway(working, Date.now());
      if (withoutExpired) {
        working = withoutExpired;
      }
    }

    let next: RoomState | null;
    try {
      next = mutate(working);
    } catch (error) {
      // Do not lose a real seat cleanup just because the requested action failed.
      if (working !== room) {
        const cleanup = { ...working, version: room.version + 1 };
        if (await compareAndSet(code, room.version, cleanup)) {
          if (publish) {
            await publishPublicState(toPublicState(cleanup));
          }
        }
      }
      throw error;
    }

    if (next === null && working === room) {
      return room;
    }

    const committed: RoomState = {
      ...(next ?? working),
      version: room.version + 1,
    };

    if (await compareAndSet(code, room.version, committed)) {
      if (publish) {
        await publishPublicState(toPublicState(committed));
      }
      return committed;
    }

    await sleep();
  }

  throw new ApiError(409, 'The room is busy. Try again.');
}

export async function getRoomForPlayer(code: string, playerId: string): Promise<PublicState> {
  const room = await mutateRoom(code, () => null, {
    actorId: playerId,
    requireActor: true,
  });
  return toPublicState(room);
}

export async function markAway(code: string, playerId: string): Promise<void> {
  await mutateRoom(code, (room) => markPlayerAway(room, playerId, Date.now()), {
    actorId: playerId,
    clearActorAway: false,
    publish: true,
  });
}

export async function leaveRoom(code: string, playerId: string): Promise<void> {
  await mutateRoom(code, (room) => removePlayer(room, playerId), {
    actorId: playerId,
    clearActorAway: false,
  });
}
