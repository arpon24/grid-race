import { For, Show, createSignal, onCleanup } from 'solid-js';
import type { PublicState, Slot } from '../../shared/game';

type Props = {
  code: string;
  slot: Slot;
  state: PublicState | null;
  hasSeenOpponent: boolean;
};

const SEAT_COLORS = ['yellow', 'pink'] as const;

function fallbackCopy(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(textarea);
  return copied;
}

export function WaitingRoom(props: Props) {
  const [copied, setCopied] = createSignal(false);
  const [copyFailed, setCopyFailed] = createSignal(false);
  let resetTimer: number | undefined;

  onCleanup(() => {
    if (resetTimer !== undefined) {
      window.clearTimeout(resetTimer);
    }
  });

  const players = (): PublicState['players'] => props.state?.players ?? [];
  const other = () => players().find((player) => player.slot !== props.slot) ?? null;
  const inviteLink = (): string =>
    `${window.location.origin}${window.location.pathname}?room=${props.code}`;

  const statusText = (): string => {
    if (other()) {
      return 'Player found. Starting the race…';
    }
    if (props.hasSeenOpponent) {
      return 'Your opponent left. Waiting for someone new…';
    }
    return 'Waiting for a second player…';
  };

  async function copyInvite(): Promise<void> {
    setCopyFailed(false);
    setCopied(false);
    let ok = false;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteLink());
        ok = true;
      } else {
        ok = fallbackCopy(inviteLink());
      }
    } catch {
      ok = fallbackCopy(inviteLink());
    }

    if (!ok) {
      setCopyFailed(true);
      return;
    }

    setCopied(true);
    if (resetTimer !== undefined) {
      window.clearTimeout(resetTimer);
    }
    resetTimer = window.setTimeout(() => setCopied(false), 3500);
  }

  return (
    <main class="waiting">
      <section class="waiting-card" aria-labelledby="waiting-heading">
        <p class="eyebrow">Room ready</p>
        <h1 id="waiting-heading">Waiting room</h1>
        <p class="room-code" aria-label={`Room code ${props.code}`}>
          {props.code}
        </p>

        <p class="waiting-status" role="status" aria-live="polite">
          {statusText()}
        </p>

        <Show when={props.hasSeenOpponent && !other()}>
          <p class="alert alert-warm">
            Your opponent left. Share the invite link to start a new game.
          </p>
        </Show>

        <div class="seat-list" aria-label="Players in this room">
          <For each={[0, 1] as const}>
            {(seatSlot) => {
              const player = () => players().find((entry) => entry.slot === seatSlot) ?? null;
              return (
                <div class={`seat-card seat-${SEAT_COLORS[seatSlot]}`}>
                  <span class="seat-color" aria-hidden="true" />
                  <div>
                    <p class="eyebrow">Player {seatSlot + 1}</p>
                    <p class="seat-name">
                      <Show when={player()} fallback="Open seat">
                        {player()?.name}
                      </Show>
                      <Show when={seatSlot === props.slot}>
                        <span class="you-tag">You</span>
                      </Show>
                    </p>
                  </div>
                </div>
              );
            }}
          </For>
        </div>

        <div class="invite-block">
          <label for="invite-link">Invite link</label>
          <div class="invite-row">
            <input
              id="invite-link"
              class="text-input"
              type="text"
              value={inviteLink()}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
            <button type="button" class="button button-primary" onClick={copyInvite}>
              Copy invite link
            </button>
          </div>
          <p class="field-note">Send this link to a friend. They can join from their own device.</p>
          <p class="copy-status" role="status" aria-live="polite">
            <Show when={copied()}>Invite link copied.</Show>
            <Show when={copyFailed()}>
              Could not copy the link. Select it and copy manually.
            </Show>
          </p>
        </div>
      </section>
    </main>
  );
}
