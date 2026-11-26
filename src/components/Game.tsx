import { Show } from 'solid-js';
import type { PublicState, Slot } from '../../shared/game';
import { Grid } from './Grid';
import { OpponentPanel } from './OpponentPanel';
import { PlayingCard } from './PlayingCard';

type Props = {
  state: PublicState;
  slot: Slot;
  rematchBusy: boolean;
  onMark: (index: number) => void;
  onRematch: () => void;
};

export function Game(props: Props) {
  const mine = () => props.state.players.find((player) => player.slot === props.slot) ?? null;
  const opponent = () =>
    props.state.players.find((player) => player.slot !== props.slot) ?? null;
  const winner = () =>
    props.state.winnerSlot === null
      ? null
      : props.state.players.find((player) => player.slot === props.state.winnerSlot) ?? null;
  const youWon = (): boolean =>
    props.state.status === 'over' && props.state.winnerSlot === props.slot;
  const over = (): boolean => props.state.status === 'over';
  const myMarks = (): number => mine()?.marks.length ?? 0;
  const left = (): number => mine()?.left ?? 0;
  const card = () => mine()?.card ?? null;
  const blocked = (): boolean => over() || left() <= 0 || !card();
  const squareWord = (): string => (card()?.rank === 1 ? 'square' : 'squares');
  const rematchLabel = (): string =>
    props.rematchBusy || mine()?.wantsRematch ? 'Waiting for opponent…' : 'Play again';

  return (
    <div class="game">
      <Show when={over()}>
        <section class="end-panel" aria-labelledby="end-heading">
          <p class="eyebrow">Race finished</p>
          <h2 id="end-heading" aria-live="polite">
            {youWon() ? 'You won!' : winner() ? `${winner()?.name} won` : 'Game over'}
          </h2>
          <p>
            {youWon()
              ? 'You covered all 100 squares first.'
              : winner()
                ? `${winner()?.name} covered all 100 squares first.`
                : 'This game has ended.'}
          </p>
          <Show when={opponent()?.wantsRematch && !mine()?.wantsRematch}>
            <p class="rematch-note">{opponent()?.name} wants a rematch.</p>
          </Show>
          <button
            type="button"
            class="button button-primary"
            disabled={props.rematchBusy || mine()?.wantsRematch === true}
            aria-busy={props.rematchBusy}
            onClick={props.onRematch}
          >
            {rematchLabel()}
          </button>
        </section>
      </Show>

      <div class="game-layout">
        <section class="board-area" aria-labelledby="my-sheet-heading">
          <header class="section-heading">
            <div>
              <p class="eyebrow">Player {props.slot + 1}</p>
              <h2 id="my-sheet-heading">Your sheet</h2>
            </div>
            <span class="count">{myMarks()} / 100</span>
          </header>
          <div class={`paper-sheet sheet-${props.slot === 0 ? 'yellow' : 'pink'}`}>
            <Grid
              player={mine()}
              label="Your grid"
              interactive
              blocked={blocked()}
              onMark={props.onMark}
            />
          </div>
          <p id="grid-instructions" class="grid-help">
            Use arrow keys to move between squares. Press Enter or Space to mark one.
          </p>
        </section>

        <aside class="game-side">
          <section class="turn-card" aria-labelledby="turn-heading">
            <Show
              when={card()}
              fallback={
                <div class="card-back" role="img" aria-label="No card yet">
                  <span>…</span>
                </div>
              }
            >
              {(currentCard) => <PlayingCard card={currentCard()} />}
            </Show>
            <div class="turn-copy" aria-live="polite">
              <p class="eyebrow">Your card</p>
              <Show
                when={card()}
                fallback={
                  <>
                    <h2 id="turn-heading">No card yet</h2>
                    <p>Waiting for the race to begin.</p>
                  </>
                }
              >
                {(currentCard) => (
                  <>
                    <h2 id="turn-heading">
                      {over()
                        ? 'Race finished'
                        : left() > 0
                          ? `Mark ${currentCard().rank} ${squareWord()}`
                          : 'Revealing your next card…'}
                    </h2>
                    <p>
                      {over()
                        ? 'The result is above.'
                        : left() > 0
                          ? `${left()} left on this card`
                          : 'Just a moment.'}
                    </p>
                  </>
                )}
              </Show>
            </div>
          </section>

          <OpponentPanel player={opponent()} />
        </aside>
      </div>
    </div>
  );
}
