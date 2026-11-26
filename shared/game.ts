/**
 * Pure game rules shared by the browser and the serverless functions.
 * Nothing in this file touches Redis, Pusher, the DOM, or Node APIs.
 */

export const GRID_COLUMNS = 10;
export const GRID_ROWS = 10;
export const TOTAL_SQUARES = GRID_COLUMNS * GRID_ROWS;
export const MAX_NAME_LENGTH = 16;
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
export const ROOM_TTL_SECONDS = 2 * 60 * 60;
export const PRESENCE_GRACE_MS = 30_000;
export const VALID_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;

export const SUITS = ['S', 'H', 'D', 'C'] as const;
export type Suit = (typeof SUITS)[number];

export type Card = {
  rank: number;
  suit: Suit;
};

export type Slot = 0 | 1;
export type GameStatus = 'waiting' | 'playing' | 'over';
export type RandomSource = () => number;

export type PublicPlayer = {
  slot: Slot;
  name: string;
  marks: number[];
  card: Card | null;
  left: number;
  wantsRematch: boolean;
};

export type PublicState = {
  code: string;
  version: number;
  status: GameStatus;
  winnerSlot: Slot | null;
  players: PublicPlayer[];
};

export type InternalPlayer = PublicPlayer & {
  id: string;
  deckIndex: number;
  awayAt: number | null;
};

export type RoomState = {
  code: string;
  version: number;
  status: GameStatus;
  winnerSlot: Slot | null;
  deck: Card[];
  players: InternalPlayer[];
  createdAt: number;
};

export type GameErrorCode =
  | 'ROOM_FULL'
  | 'NOT_IN_ROOM'
  | 'ALREADY_IN_ROOM'
  | 'NOT_PLAYING'
  | 'INVALID_INDEX'
  | 'SQUARE_ALREADY_MARKED'
  | 'NO_MARKS_LEFT'
  | 'NOT_OVER'
  | 'PLAYERS_REQUIRED'
  | 'DECK_EXHAUSTED';

export class GameError extends Error {
  readonly code: GameErrorCode;

  constructor(code: GameErrorCode, message: string) {
    super(message);
    this.name = 'GameError';
    this.code = code;
  }
}

const SUIT_NAMES: Record<Suit, string> = {
  S: 'spades',
  H: 'hearts',
  D: 'diamonds',
  C: 'clubs',
};

export function cardLabel(card: Card): string {
  const rank = card.rank === 1 ? 'Ace' : String(card.rank);
  return `${rank} of ${SUIT_NAMES[card.suit]}`;
}

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 10; rank += 1) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

/** Returns a shuffled copy. The original deck is not mutated. */
export function shuffleDeck(deck: readonly Card[], random: RandomSource = Math.random): Card[] {
  const result = deck.map((card) => ({ ...card }));
  for (let index = result.length - 1; index > 0; index -= 1) {
    const roll = Math.min(0.999999999, Math.max(0, random()));
    const swapWith = Math.floor(roll * (index + 1));
    const current = result[index];
    result[index] = result[swapWith];
    result[swapWith] = current;
  }
  return result;
}

function makePlayer(slot: Slot, id: string, name: string): InternalPlayer {
  return {
    id,
    slot,
    name,
    marks: [],
    card: null,
    left: 0,
    wantsRematch: false,
    deckIndex: 0,
    awayAt: null,
  };
}

function sortPlayers(players: InternalPlayer[]): InternalPlayer[] {
  return [...players].sort((left, right) => left.slot - right.slot);
}

export function createRoomState(input: {
  code: string;
  playerId: string;
  name: string;
  now?: number;
}): RoomState {
  return {
    code: input.code,
    version: 1,
    status: 'waiting',
    winnerSlot: null,
    deck: [],
    players: [makePlayer(0, input.playerId, input.name)],
    createdAt: input.now ?? Date.now(),
  };
}

export function startGame(room: RoomState, random: RandomSource = Math.random): RoomState {
  if (room.players.length !== 2) {
    throw new GameError('PLAYERS_REQUIRED', 'A game needs two players.');
  }

  const deck = shuffleDeck(buildDeck(), random);
  const firstCard = deck[0];
  const players = sortPlayers(room.players).map((player) => ({
    ...player,
    marks: [],
    card: { ...firstCard },
    left: firstCard.rank,
    wantsRematch: false,
    deckIndex: 0,
  }));

  return {
    ...room,
    status: 'playing',
    winnerSlot: null,
    deck,
    players,
  };
}

/**
 * Adds a player to the first free seat. The second player starts a fresh game.
 * If a seat was vacated, the remaining player is reset for the new race.
 */
export function joinRoom(
  room: RoomState,
  playerId: string,
  name: string,
  random: RandomSource = Math.random,
): RoomState {
  if (room.players.some((player) => player.id === playerId)) {
    throw new GameError('ALREADY_IN_ROOM', 'You are already in this room.');
  }
  if (room.players.length >= 2) {
    throw new GameError('ROOM_FULL', 'This room already has two players.');
  }

  const slot: Slot = room.players.some((player) => player.slot === 0) ? 1 : 0;
  const newPlayer = makePlayer(slot, playerId, name);

  if (room.players.length === 0) {
    return {
      ...room,
      status: 'waiting',
      winnerSlot: null,
      deck: [],
      players: [newPlayer],
    };
  }

  const existing = room.players[0];
  const resetExisting: InternalPlayer = {
    ...existing,
    marks: [],
    card: null,
    left: 0,
    wantsRematch: false,
    deckIndex: 0,
  };

  const waitingRoom: RoomState = {
    ...room,
    status: 'waiting',
    winnerSlot: null,
    deck: [],
    players: sortPlayers([resetExisting, newPlayer]),
  };

  return startGame(waitingRoom, random);
}

/**
 * Applies one mark for a player. The card advances as soon as its quota has
 * been used. The game ends immediately on the 100th mark.
 */
export function applyMark(room: RoomState, playerId: string, index: number): RoomState {
  const playerIndex = room.players.findIndex((player) => player.id === playerId);
  if (playerIndex === -1) {
    throw new GameError('NOT_IN_ROOM', 'You are not seated in this room.');
  }
  if (room.status !== 'playing') {
    throw new GameError('NOT_PLAYING', 'This game is not in progress.');
  }
  if (!Number.isInteger(index) || index < 0 || index >= TOTAL_SQUARES) {
    throw new GameError('INVALID_INDEX', 'Choose a square from 1 to 100.');
  }

  const player = room.players[playerIndex];
  if (player.marks.includes(index)) {
    throw new GameError('SQUARE_ALREADY_MARKED', 'That square is already marked.');
  }
  if (player.left <= 0 || !player.card) {
    throw new GameError('NO_MARKS_LEFT', 'Your current card has no marks left.');
  }

  const marks = [...player.marks, index];
  let updatedPlayer: InternalPlayer = {
    ...player,
    marks,
    left: player.left - 1,
  };

  if (marks.length === TOTAL_SQUARES) {
    updatedPlayer = {
      ...updatedPlayer,
      left: Math.max(0, updatedPlayer.left),
    };

    return {
      ...room,
      status: 'over',
      winnerSlot: player.slot,
      players: room.players.map((entry, entryIndex) =>
        entryIndex === playerIndex ? updatedPlayer : entry,
      ),
    };
  }

  if (updatedPlayer.left === 0) {
    const nextIndex = player.deckIndex + 1;
    const nextCard = room.deck[nextIndex];
    if (!nextCard) {
      throw new GameError('DECK_EXHAUSTED', 'The deck is empty. The room cannot continue.');
    }
    updatedPlayer = {
      ...updatedPlayer,
      deckIndex: nextIndex,
      card: { ...nextCard },
      left: nextCard.rank,
    };
  }

  return {
    ...room,
    players: room.players.map((entry, entryIndex) =>
      entryIndex === playerIndex ? updatedPlayer : entry,
    ),
  };
}

/** Both players must ask for a rematch before a new game starts. */
export function requestRematch(
  room: RoomState,
  playerId: string,
  random: RandomSource = Math.random,
): RoomState {
  if (room.status !== 'over') {
    throw new GameError('NOT_OVER', 'The game is still in progress.');
  }

  const player = room.players.find((entry) => entry.id === playerId);
  if (!player) {
    throw new GameError('NOT_IN_ROOM', 'You are not seated in this room.');
  }
  if (player.wantsRematch) {
    return room;
  }

  const asked: RoomState = {
    ...room,
    players: room.players.map((entry) =>
      entry.id === playerId ? { ...entry, wantsRematch: true } : entry,
    ),
  };

  if (asked.players.every((entry) => entry.wantsRematch)) {
    return startGame(asked, random);
  }
  return asked;
}

/**
 * Removes a player and resets the remaining player to a waiting room.
 * Returns null when the player is not present.
 */
export function removePlayer(room: RoomState, playerId: string): RoomState | null {
  if (!room.players.some((player) => player.id === playerId)) {
    return null;
  }

  const remaining = room.players
    .filter((player) => player.id !== playerId)
    .map((player) => ({
      ...player,
      marks: [],
      card: null,
      left: 0,
      wantsRematch: false,
      deckIndex: 0,
    }));

  return {
    ...room,
    status: 'waiting',
    winnerSlot: null,
    deck: [],
    players: sortPlayers(remaining),
  };
}

export function markPlayerAway(room: RoomState, playerId: string, now: number): RoomState | null {
  const player = room.players.find((entry) => entry.id === playerId);
  if (!player) {
    return null;
  }
  return {
    ...room,
    players: room.players.map((entry) =>
      entry.id === playerId ? { ...entry, awayAt: now } : entry,
    ),
  };
}

export function clearPlayerAway(room: RoomState, playerId: string): RoomState | null {
  const player = room.players.find((entry) => entry.id === playerId);
  if (!player || player.awayAt === null) {
    return null;
  }
  return {
    ...room,
    players: room.players.map((entry) =>
      entry.id === playerId ? { ...entry, awayAt: null } : entry,
    ),
  };
}

/** Removes players whose unload grace period has expired. */
export function removeExpiredAway(
  room: RoomState,
  now: number,
  exceptPlayerId?: string,
): RoomState | null {
  const expired = room.players.filter(
    (player) =>
      player.id !== exceptPlayerId &&
      player.awayAt !== null &&
      now - player.awayAt >= PRESENCE_GRACE_MS,
  );
  if (expired.length === 0) {
    return null;
  }

  let updated = room;
  for (const player of expired) {
    updated = removePlayer(updated, player.id) ?? updated;
  }
  return updated;
}

/** Strips private data (deck order, identities, presence details). */
export function toPublicState(room: RoomState): PublicState {
  return {
    code: room.code,
    version: room.version,
    status: room.status,
    winnerSlot: room.winnerSlot,
    players: sortPlayers(room.players).map((player) => ({
      slot: player.slot,
      name: player.name,
      marks: [...player.marks].sort((left, right) => left - right),
      card: player.card ? { ...player.card } : null,
      left: player.left,
      wantsRematch: player.wantsRematch,
    })),
  };
}
