import { Show, createSignal } from 'solid-js';
import {
  CODE_ALPHABET,
  MAX_NAME_LENGTH,
  VALID_CODE_PATTERN,
} from '../../shared/game';

type Props = {
  initialCode: string;
  initialName: string;
  busyAction: 'create' | 'join' | null;
  error: string | null;
  onCreate: (name: string) => Promise<void>;
  onJoin: (code: string, name: string) => Promise<void>;
};

export function Lobby(props: Props) {
  const [name, setName] = createSignal(props.initialName);
  const [code, setCode] = createSignal(props.initialCode);
  const [localError, setLocalError] = createSignal<string | null>(null);

  const busy = (): boolean => props.busyAction !== null;

  function normalizedName(): string | null {
    const value = name().trim();
    if (!value) {
      setLocalError('Enter your name.');
      return null;
    }
    if (Array.from(value).length > MAX_NAME_LENGTH) {
      setLocalError(`Names can be at most ${MAX_NAME_LENGTH} characters.`);
      return null;
    }
    return value;
  }

  async function create(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    setLocalError(null);
    const playerName = normalizedName();
    if (!playerName || busy()) {
      return;
    }
    await props.onCreate(playerName);
  }

  async function join(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    setLocalError(null);
    const playerName = normalizedName();
    if (!playerName) {
      return;
    }
    const roomCode = code().trim().toUpperCase();
    if (!VALID_CODE_PATTERN.test(roomCode)) {
      setLocalError('Room codes are four letters. Check the code and try again.');
      return;
    }
    if (busy()) {
      return;
    }
    await props.onJoin(roomCode, playerName);
  }

  return (
    <main class="lobby">
      <section class="lobby-card" aria-labelledby="lobby-heading">
        <div class="lobby-intro">
          <div class="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <p class="eyebrow">A two-player tabletop race</p>
          <h1 id="lobby-heading">Grid race</h1>
          <p class="lede">
            Two players. One shuffled deck. The first to cross out all 100 squares wins.
          </p>
        </div>

        <Show when={props.initialCode}>
          <p class="invite-hint">You are invited to room {props.initialCode}.</p>
        </Show>

        <div class="lobby-form">
          <label for="player-name">Your name</label>
          <input
            id="player-name"
            class="text-input"
            type="text"
            value={name()}
            maxLength={MAX_NAME_LENGTH}
            autocomplete="nickname"
            placeholder="Ada"
            aria-describedby="name-note"
            form="create-room-form"
            onInput={(event) => {
              setName(event.currentTarget.value);
              setLocalError(null);
            }}
          />
          <p id="name-note" class="field-note">
            Up to {MAX_NAME_LENGTH} characters. No account needed.
          </p>

          <form id="create-room-form" class="lobby-action" onSubmit={create}>
            <button type="submit" class="button button-primary" disabled={busy()}>
              {props.busyAction === 'create' ? 'Creating room…' : 'Create room'}
            </button>
          </form>

          <div class="or-rule" aria-hidden="true">
            <span>or join a room</span>
          </div>

          <form class="join-form" onSubmit={join}>
            <label for="room-code">Room code</label>
            <div class="join-row">
              <input
                id="room-code"
                class="text-input code-input"
                type="text"
                value={code()}
                maxLength={4}
                autocomplete="off"
                autocapitalize="characters"
                spellcheck={false}
                placeholder="ABCD"
                aria-describedby="code-note"
                onInput={(event) => {
                  const next = Array.from(event.currentTarget.value.toUpperCase())
                    .filter((character) => CODE_ALPHABET.includes(character))
                    .join('')
                    .slice(0, 4);
                  setCode(next);
                  setLocalError(null);
                }}
              />
              <button type="submit" class="button button-secondary" disabled={busy()}>
                {props.busyAction === 'join' ? 'Joining room…' : 'Join room'}
              </button>
            </div>
            <p id="code-note" class="field-note">
              Use the four-letter code from your friend.
            </p>
          </form>
        </div>

        <Show when={localError() ?? props.error}>
          <p class="alert alert-warm" role="alert">
            {localError() ?? props.error}
          </p>
        </Show>

        <ul class="quick-rules" aria-label="Quick rules">
          <li>Draw one card, then mark that many squares.</li>
          <li>The next card appears as soon as the current one is used.</li>
          <li>First to fill all 100 squares wins.</li>
        </ul>
      </section>
    </main>
  );
}
