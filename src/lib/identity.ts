import type { Slot } from '../../shared/game';

const SEAT_PREFIX = 'grid-race:seat:';
const NAME_KEY = 'grid-race:name';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Seat = {
  code: string;
  playerId: string;
  slot: Slot;
};

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSeat(code: string): Seat | null {
  const store = storage();
  if (!store) {
    return null;
  }

  try {
    const value = store.getItem(`${SEAT_PREFIX}${code.toUpperCase()}`);
    if (!value) {
      return null;
    }
    const parsed = JSON.parse(value) as Partial<Seat>;
    if (
      typeof parsed.code !== 'string' ||
      typeof parsed.playerId !== 'string' ||
      !UUID_PATTERN.test(parsed.playerId) ||
      (parsed.slot !== 0 && parsed.slot !== 1) ||
      parsed.code !== code.toUpperCase()
    ) {
      return null;
    }
    return {
      code: parsed.code,
      playerId: parsed.playerId,
      slot: parsed.slot,
    };
  } catch {
    return null;
  }
}

export function saveSeat(seat: Seat): void {
  try {
    storage()?.setItem(`${SEAT_PREFIX}${seat.code}`, JSON.stringify(seat));
  } catch {
    // A blocked localStorage must not stop a player from playing.
  }
}

export function clearSeat(code: string): void {
  try {
    storage()?.removeItem(`${SEAT_PREFIX}${code}`);
  } catch {
    // A blocked localStorage must not stop a player from leaving.
  }
}

export function loadPlayerName(): string {
  try {
    return storage()?.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    storage()?.setItem(NAME_KEY, name);
  } catch {
    // A blocked localStorage must not stop a player from playing.
  }
}
