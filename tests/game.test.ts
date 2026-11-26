import { describe, expect, it } from 'vitest';
import {
  GameError,
  PRESENCE_GRACE_MS,
  TOTAL_SQUARES,
  applyMark,
  buildDeck,
  createRoomState,
  joinRoom,
  removeExpiredAway,
  requestRematch,
  shuffleDeck,
  toPublicState,
  type InternalPlayer,
  type RoomState,
} from '../shared/game';

const PLAYER_ONE = '00000000-0000-4000-8000-000000000001';
const PLAYER_TWO = '00000000-0000-4000-8000-000000000002';

function startedRoom(random: () => number = () => 0.42): RoomState {
  const waiting = createRoomState({
    code: 'ABCD',
    playerId: PLAYER_ONE,
    name: 'Ada',
    now: 1_700_000_000_000,
  });
  return joinRoom(waiting, PLAYER_TWO, 'Ben', random);
}

function player(room: RoomState, playerId: string): InternalPlayer {
  const found = room.players.find((entry) => entry.id === playerId);
  if (!found) {
    throw new Error('Test player is missing');
  }
  return found;
}

function replacePlayer(
  room: RoomState,
  playerId: string,
  nextPlayer: InternalPlayer,
): RoomState {
  return {
    ...room,
    players: room.players.map((entry) => (entry.id === playerId ? nextPlayer : entry)),
  };
}

function finishedRoom(): RoomState {
  let room = startedRoom(() => 0.68);
  for (let index = 0; index < TOTAL_SQUARES; index += 1) {
    room = applyMark(room, PLAYER_ONE, index);
  }
  return room;
}

function expectGameError(action: () => unknown, code: GameError['code']): void {
  try {
    action();
    throw new Error('Expected a GameError');
  } catch (error) {
    expect(error).toBeInstanceOf(GameError);
    expect((error as GameError).code).toBe(code);
  }
}

describe('deck', () => {
  it('contains 40 unique Ace-to-10 cards in four suits', () => {
    const deck = buildDeck();
    expect(deck).toHaveLength(40);
    expect(new Set(deck.map((card) => `${card.suit}-${card.rank}`)).size).toBe(40);

    for (const suit of ['S', 'H', 'D', 'C']) {
      const suited = deck.filter((card) => card.suit === suit);
      expect(suited).toHaveLength(10);
      expect(suited.map((card) => card.rank).sort((a, b) => a - b)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      ]);
    }
  });

  it('shuffles a copy and gives both players the same starting order', () => {
    const original = buildDeck();
    const shuffled = shuffleDeck(original, () => 0.33);
    expect(shuffled).toHaveLength(40);
    expect(shuffled).not.toEqual(original);
    expect(original).toEqual(buildDeck());

    const room = startedRoom(() => 0.33);
    expect(player(room, PLAYER_ONE).card).toEqual(room.deck[0]);
    expect(player(room, PLAYER_TWO).card).toEqual(room.deck[0]);
    expect(player(room, PLAYER_ONE).deckIndex).toBe(0);
    expect(player(room, PLAYER_TWO).deckIndex).toBe(0);
  });
});

describe('marking', () => {
  it('rejects a square that is already marked', () => {
    let room = startedRoom();
    room = applyMark(room, PLAYER_ONE, 7);

    expectGameError(() => applyMark(room, PLAYER_ONE, 7), 'SQUARE_ALREADY_MARKED');
  });

  it('advances the card when its quota is used and never allows a negative quota', () => {
    let room = startedRoom(() => 0.17);
    const initial = player(room, PLAYER_ONE);
    const quota = initial.left;

    for (let index = 0; index < quota; index += 1) {
      room = applyMark(room, PLAYER_ONE, index);
    }

    const advanced = player(room, PLAYER_ONE);
    expect(advanced.marks).toHaveLength(quota);
    expect(advanced.deckIndex).toBe(1);
    expect(advanced.card).toEqual(room.deck[1]);
    expect(advanced.left).toBe(room.deck[1].rank);
    expect(advanced.left).toBeGreaterThan(0);

    const forgedEmptyQuota = replacePlayer(room, PLAYER_ONE, {
      ...advanced,
      left: 0,
    });
    expectGameError(
      () => applyMark(forgedEmptyQuota, PLAYER_ONE, 99),
      'NO_MARKS_LEFT',
    );
  });

  it('ends on the 100th mark and awards the win to that player', () => {
    let room = startedRoom(() => 0.81);
    for (let index = 0; index < TOTAL_SQUARES - 1; index += 1) {
      room = applyMark(room, PLAYER_ONE, index);
    }

    expect(player(room, PLAYER_ONE).marks).toHaveLength(99);
    expect(room.status).toBe('playing');
    expect(room.winnerSlot).toBeNull();

    room = applyMark(room, PLAYER_ONE, 99);

    expect(room.status).toBe('over');
    expect(room.winnerSlot).toBe(0);
    expect(player(room, PLAYER_ONE).marks).toHaveLength(100);
    expect(player(room, PLAYER_TWO).marks).toHaveLength(0);

    expectGameError(() => applyMark(room, PLAYER_TWO, 0), 'NOT_PLAYING');
    expectGameError(() => applyMark(room, PLAYER_ONE, 0), 'NOT_PLAYING');

    const publicState = toPublicState(room);
    expect(publicState.status).toBe('over');
    expect(publicState.winnerSlot).toBe(0);
    expect(publicState.players[0]?.marks).toHaveLength(100);
    expect('deck' in publicState).toBe(false);
    expect('id' in publicState.players[0]).toBe(false);
  });

  it('rejects a player who is not in the room', () => {
    const room = startedRoom();
    expectGameError(
      () => applyMark(room, '99999999-9999-4999-8999-999999999999', 0),
      'NOT_IN_ROOM',
    );
  });
});

describe('rematch', () => {
  it('starts a new game only after both players ask', () => {
    let room = finishedRoom();
    room = requestRematch(room, PLAYER_ONE, () => 0.24);

    expect(room.status).toBe('over');
    expect(player(room, PLAYER_ONE).wantsRematch).toBe(true);
    expect(player(room, PLAYER_TWO).wantsRematch).toBe(false);

    room = requestRematch(room, PLAYER_TWO, () => 0.24);

    expect(room.status).toBe('playing');
    expect(room.winnerSlot).toBeNull();
    expect(room.deck).toHaveLength(40);
    expect(player(room, PLAYER_ONE).marks).toHaveLength(0);
    expect(player(room, PLAYER_TWO).marks).toHaveLength(0);
    expect(player(room, PLAYER_ONE).wantsRematch).toBe(false);
    expect(player(room, PLAYER_TWO).wantsRematch).toBe(false);
    expect(player(room, PLAYER_ONE).card).toEqual(room.deck[0]);
    expect(player(room, PLAYER_TWO).card).toEqual(room.deck[0]);
  });

  it('cannot be requested while the race is still running', () => {
    const room = startedRoom();
    expectGameError(() => requestRematch(room, PLAYER_ONE), 'NOT_OVER');
  });
});

describe('presence', () => {
  it('frees a player seat after the unload grace period', () => {
    const room = startedRoom();
    const away: RoomState = {
      ...room,
      players: room.players.map((entry) =>
        entry.id === PLAYER_TWO
          ? { ...entry, awayAt: 1_000 }
          : entry,
      ),
    };

    const stillHere = removeExpiredAway(away, 1_000 + PRESENCE_GRACE_MS - 1);
    expect(stillHere).toBeNull();

    const cleaned = removeExpiredAway(away, 1_000 + PRESENCE_GRACE_MS);
    expect(cleaned).not.toBeNull();
    expect(cleaned?.status).toBe('waiting');
    expect(cleaned?.players).toHaveLength(1);
    expect(cleaned?.players[0]?.id).toBe(PLAYER_ONE);
    expect(cleaned?.players[0]?.marks).toHaveLength(0);
  });
});
