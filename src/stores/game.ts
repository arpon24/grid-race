import { createStore } from 'solid-js/store';
import type { PublicPlayer, PublicState, Slot } from '../../shared/game';

type GameStoreState = {
  base: PublicState | null;
  pendingMarks: number[];
};

function findPlayer(state: PublicState | null, slot: Slot): PublicPlayer | null {
  return state?.players.find((player) => player.slot === slot) ?? null;
}

export function createGameStore() {
  const [store, setStore] = createStore<GameStoreState>({
    base: null,
    pendingMarks: [],
  });

  function acceptState(next: PublicState, slot: Slot): boolean {
    if (store.base && next.version < store.base.version) {
      return false;
    }

    const mine = findPlayer(next, slot);
    const confirmed = new Set(mine?.marks ?? []);
    const remaining =
      next.status === 'playing'
        ? store.pendingMarks.filter((index) => !confirmed.has(index))
        : [];

    setStore({
      base: next,
      pendingMarks: remaining,
    });
    return true;
  }

  function reset(): void {
    setStore({ base: null, pendingMarks: [] });
  }

  function displayedState(slot: Slot): PublicState | null {
    if (!store.base) {
      return null;
    }

    const mine = findPlayer(store.base, slot);
    if (!mine) {
      return store.base;
    }

    const confirmed = new Set(mine.marks);
    const optimistic = store.pendingMarks.filter((index) => !confirmed.has(index));
    if (optimistic.length === 0) {
      return store.base;
    }

    const marks = [...mine.marks, ...optimistic].sort((left, right) => left - right);
    const displayedMine: PublicPlayer = {
      ...mine,
      marks,
      left: Math.max(0, mine.left - optimistic.length),
    };

    return {
      ...store.base,
      players: store.base.players.map((player) =>
        player.slot === slot ? displayedMine : player,
      ),
    };
  }

  function beginMark(index: number, slot: Slot): boolean {
    const state = displayedState(slot);
    const mine = findPlayer(state, slot);
    if (
      !state ||
      state.status !== 'playing' ||
      !mine ||
      !mine.card ||
      mine.left <= 0 ||
      index < 0 ||
      index > 99 ||
      mine.marks.includes(index) ||
      store.pendingMarks.includes(index)
    ) {
      return false;
    }

    setStore('pendingMarks', (marks) => [...marks, index]);
    return true;
  }

  function cancelMark(index: number): void {
    setStore('pendingMarks', (marks) => marks.filter((entry) => entry !== index));
  }

  function wantsRematch(slot: Slot): boolean {
    return findPlayer(store.base, slot)?.wantsRematch ?? false;
  }

  return {
    store,
    acceptState,
    reset,
    displayedState,
    beginMark,
    cancelMark,
    wantsRematch,
  };
}

export type GameStore = ReturnType<typeof createGameStore>;
