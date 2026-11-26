import {
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
} from 'solid-js';
import {
  VALID_CODE_PATTERN,
  type PublicState,
  type Slot,
} from '../shared/game';
import { ConnectionBadge } from './components/ConnectionBadge';
import { Game } from './components/Game';
import { Lobby } from './components/Lobby';
import { WaitingRoom } from './components/WaitingRoom';
import {
  ApiClientError,
  createRoom,
  getState,
  joinRoom,
  leaveRoom,
  markSquare,
  requestRematch,
  sendLeaveBeacon,
} from './lib/api';
import {
  clearSeat,
  loadPlayerName,
  loadSeat,
  savePlayerName,
  saveSeat,
  type Seat,
} from './lib/identity';
import {
  subscribeToRoom,
  type LiveStatus,
} from './lib/pusher';
import { createGameStore } from './stores/game';

type View = 'loading' | 'ready' | 'error';

function initialRoomCode(): string {
  const raw = new URLSearchParams(window.location.search).get('room') ?? '';
  const code = raw.trim().toUpperCase();
  return VALID_CODE_PATTERN.test(code) ? code : '';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

function isMissingSeat(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.status === 403 || error.status === 404)
  );
}

function updateRoomUrl(code: string | null): void {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set('room', code);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

export default function App() {
  const invitedCode = initialRoomCode();
  const savedSeat = invitedCode ? loadSeat(invitedCode) : null;

  const [seat, setSeat] = createSignal<Seat | null>(savedSeat);
  const [prefillCode, setPrefillCode] = createSignal(invitedCode);
  const [savedName, setSavedName] = createSignal(loadPlayerName());
  const [view, setView] = createSignal<View>(savedSeat ? 'loading' : 'ready');
  const [fatalError, setFatalError] = createSignal<string | null>(null);
  const [lobbyError, setLobbyError] = createSignal<string | null>(null);
  const [busyAction, setBusyAction] = createSignal<'create' | 'join' | null>(null);
  const [liveStatus, setLiveStatus] = createSignal<LiveStatus>('connecting');
  const [online, setOnline] = createSignal(navigator.onLine);
  const [httpHealthy, setHttpHealthy] = createSignal(true);
  const [hasSeenOpponent, setHasSeenOpponent] = createSignal(false);
  const [rematchBusy, setRematchBusy] = createSignal(false);
  const [notice, setNotice] = createSignal<string | null>(null);

  const game = createGameStore();
  const state = createMemo<PublicState | null>(() => {
    const current = seat();
    return current ? game.displayedState(current.slot) : null;
  });
  const connectionStatus = (): LiveStatus => {
    if (!online()) {
      return 'offline';
    }
    if (!httpHealthy()) {
      return 'reconnecting';
    }
    return liveStatus();
  };

  let toastTimer: number | undefined;
  onCleanup(() => {
    if (toastTimer !== undefined) {
      window.clearTimeout(toastTimer);
    }
  });

  function notify(message: string): void {
    setNotice(message);
    if (toastTimer !== undefined) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => setNotice(null), 5000);
  }

  function ingestState(next: PublicState, slot: Slot): boolean {
    const accepted = game.acceptState(next, slot);
    if (accepted) {
      setHttpHealthy(true);
      setView('ready');
      setFatalError(null);
      if (next.players.length > 1) {
        setHasSeenOpponent(true);
      }
    }
    return accepted;
  }

  async function refresh(options: { initial?: boolean } = {}): Promise<void> {
    const current = seat();
    if (!current) {
      return;
    }

    try {
      const next = await getState(current.code, current.playerId);
      if (seat()?.playerId === current.playerId && seat()?.code === current.code) {
        ingestState(next, current.slot);
      }
    } catch (error) {
      if (seat()?.playerId !== current.playerId) {
        return;
      }

      if (isMissingSeat(error)) {
        clearActiveSeat(errorMessage(error));
        return;
      }

      setHttpHealthy(false);
      if (options.initial) {
        if (game.store.base) {
          setView('ready');
        } else {
          setFatalError(errorMessage(error));
          setView('error');
        }
      }
    }
  }

  function clearActiveSeat(message: string | null): void {
    const current = seat();
    if (current) {
      clearSeat(current.code);
    }
    setSeat(null);
    setView('ready');
    setFatalError(null);
    setLobbyError(message);
    setBusyAction(null);
    setRematchBusy(false);
    setHasSeenOpponent(false);
    setHttpHealthy(true);
    setPrefillCode('');
    game.reset();
    updateRoomUrl(null);
  }

  async function startSession(nextSeat: Seat, name: string): Promise<void> {
    saveSeat(nextSeat);
    savePlayerName(name);
    setSavedName(name);
    setSeat(nextSeat);
    setPrefillCode(nextSeat.code);
    setLobbyError(null);
    setFatalError(null);
    setHasSeenOpponent(false);
    setRematchBusy(false);
    setView('loading');
    game.reset();
    updateRoomUrl(nextSeat.code);
    await refresh({ initial: true });
  }

  async function handleCreate(name: string): Promise<void> {
    if (busyAction()) {
      return;
    }
    setBusyAction('create');
    setLobbyError(null);

    try {
      const created = await createRoom(name);
      await startSession(
        { code: created.code, playerId: created.playerId, slot: created.slot },
        name,
      );
    } catch (error) {
      setLobbyError(errorMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleJoin(code: string, name: string): Promise<void> {
    if (busyAction()) {
      return;
    }
    setBusyAction('join');
    setLobbyError(null);

    try {
      const roomCode = code.trim().toUpperCase();
      const joined = await joinRoom(roomCode, name);
      await startSession({ code: roomCode, playerId: joined.playerId, slot: joined.slot }, name);
    } catch (error) {
      setLobbyError(errorMessage(error));
    } finally {
      setBusyAction(null);
    }
  }

  function handleLeave(): void {
    const current = seat();
    if (!current) {
      return;
    }

    clearSeat(current.code);
    setSeat(null);
    setView('ready');
    setFatalError(null);
    setLobbyError(null);
    setBusyAction(null);
    setRematchBusy(false);
    setHasSeenOpponent(false);
    setHttpHealthy(true);
    setPrefillCode('');
    game.reset();
    updateRoomUrl(null);
    notify('You left the room.');
    void leaveRoom(current.code, current.playerId).catch(() => undefined);
  }

  function handleSeatLost(error: unknown): void {
    clearActiveSeat(errorMessage(error));
  }

  function handleMark(index: number): void {
    const current = seat();
    if (!current || !game.beginMark(index, current.slot)) {
      return;
    }

    void markSquare(current.code, current.playerId, index)
      .then((next) => {
        if (seat()?.playerId === current.playerId) {
          ingestState(next, current.slot);
        }
      })
      .catch((error: unknown) => {
        game.cancelMark(index);
        if (seat()?.playerId !== current.playerId) {
          return;
        }
        if (isMissingSeat(error)) {
          handleSeatLost(error);
          return;
        }
        notify(errorMessage(error));
        void refresh();
      });
  }

  async function handleRematch(): Promise<void> {
    const current = seat();
    if (!current || rematchBusy()) {
      return;
    }

    setRematchBusy(true);
    try {
      const next = await requestRematch(current.code, current.playerId);
      if (seat()?.playerId === current.playerId) {
        ingestState(next, current.slot);
      }
    } catch (error) {
      if (isMissingSeat(error)) {
        handleSeatLost(error);
      } else if (error instanceof ApiClientError && error.status === 409) {
        void refresh();
      } else {
        notify(errorMessage(error));
      }
    } finally {
      setRematchBusy(false);
    }
  }

  async function retry(): Promise<void> {
    setView('loading');
    setFatalError(null);
    await refresh({ initial: true });
  }

  createEffect(
    on(
      () => seat()?.code ?? null,
      (code) => {
        if (!code) {
          return;
        }

        const unsubscribe = subscribeToRoom(code, {
          onState: (next) => {
            const current = seat();
            if (current && current.code === next.code) {
              ingestState(next, current.slot);
            }
          },
          onStatus: setLiveStatus,
          onReconnect: () => {
            void refresh();
          },
        });

        onCleanup(unsubscribe);
      },
    ),
  );

  createEffect(
    on(
      () => seat(),
      (current) => {
        if (!current) {
          return;
        }
        const timer = window.setInterval(() => {
          if (document.visibilityState === 'visible' && navigator.onLine) {
            void refresh();
          }
        }, 6000);
        onCleanup(() => window.clearInterval(timer));
      },
    ),
  );

  onMount(() => {
    if (seat()) {
      void refresh({ initial: true });
    }

    const handleOnline = (): void => {
      setOnline(true);
      void refresh();
    };
    const handleOffline = (): void => {
      setOnline(false);
    };
    const handleVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };
    const handlePageShow = (event: PageTransitionEvent): void => {
      if (event.persisted) {
        void refresh();
      }
    };
    const handlePageHide = (event: PageTransitionEvent): void => {
      if (event.persisted) {
        return;
      }
      const current = seat();
      if (!current) {
        return;
      }
      const sent = sendLeaveBeacon(current.code, current.playerId);
      if (!sent) {
        void fetch('/api/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: current.code,
            playerId: current.playerId,
            grace: true,
          }),
          keepalive: true,
        }).catch(() => undefined);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibility);

    onCleanup(() => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibility);
    });
  });

  return (
    <div class="app-shell">
      <Show when={seat()}>
        {(currentSeat) => (
          <header class="topbar">
            <div class="topbar-brand">
              <span class="brand-mark brand-mark-small" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
              <span>Grid race</span>
            </div>
            <div class="topbar-room">
              <span class="room-chip">
                Room <strong>{currentSeat().code}</strong>
              </span>
              <ConnectionBadge status={connectionStatus()} online={online()} />
            </div>
            <button type="button" class="button button-quiet" onClick={handleLeave}>
              Leave room
            </button>
          </header>
        )}
      </Show>

      <Show
        when={seat()}
        fallback={
          <Lobby
            initialCode={prefillCode()}
            initialName={savedName()}
            busyAction={busyAction()}
            error={lobbyError()}
            onCreate={handleCreate}
            onJoin={handleJoin}
          />
        }
      >
        <Show when={view() === 'loading'}>
          <main class="center-screen">
            <div class="loading-card" role="status" aria-live="polite">
              <span class="spinner" aria-hidden="true" />
              <h1>Loading your game…</h1>
              <p>Getting the latest state of the race.</p>
            </div>
          </main>
        </Show>

        <Show when={view() === 'error'}>
          <main class="center-screen">
            <section class="error-card" aria-labelledby="load-error-heading">
              <p class="eyebrow">Connection trouble</p>
              <h1 id="load-error-heading">Could not load the game</h1>
              <p>{fatalError() ?? 'Check your connection and try again.'}</p>
              <div class="button-row">
                <button type="button" class="button button-primary" onClick={retry}>
                  Try again
                </button>
                <button type="button" class="button button-secondary" onClick={handleLeave}>
                  Back to lobby
                </button>
              </div>
            </section>
          </main>
        </Show>

        <Show when={view() === 'ready' && state()}>
          {(currentState) => (
            <Show
              when={currentState().status === 'waiting'}
              fallback={
                <Game
                  state={currentState()}
                  slot={seat()?.slot ?? 0}
                  rematchBusy={rematchBusy()}
                  onMark={handleMark}
                  onRematch={handleRematch}
                />
              }
            >
              <WaitingRoom
                code={currentState().code}
                slot={seat()?.slot ?? 0}
                state={currentState()}
                hasSeenOpponent={hasSeenOpponent()}
              />
            </Show>
          )}
        </Show>
      </Show>

      <Show when={notice()}>
        <div class="toast" role="alert">
          {notice()}
        </div>
      </Show>
    </div>
  );
}
