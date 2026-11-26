import { Show } from 'solid-js';
import { TOTAL_SQUARES, type PublicPlayer } from '../../shared/game';
import { Grid } from './Grid';

type Props = {
  player: PublicPlayer | null;
};

export function OpponentPanel(props: Props) {
  const count = (): number => props.player?.marks.length ?? 0;
  const percent = (): number => Math.round((count() / TOTAL_SQUARES) * 100);

  return (
    <section
      class={`opponent-panel ${props.player ? `sheet-${props.player.slot === 0 ? 'yellow' : 'pink'}` : ''}`}
      aria-labelledby="opponent-heading"
    >
      <Show
        when={props.player}
        fallback={
          <div class="opponent-empty">
            <h2 id="opponent-heading">Opponent</h2>
            <p>Waiting for another player…</p>
          </div>
        }
      >
        {(player) => (
          <>
            <header class="opponent-heading">
              <div>
                <p class="eyebrow">Opponent</p>
                <h2 id="opponent-heading">{player().name}</h2>
              </div>
              <span class="count">{count()} / 100</span>
            </header>
            <div
              class="progress-track"
              role="progressbar"
              aria-label={`${player().name}'s progress`}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={percent()}
            >
              <span class="progress-fill" style={{ width: `${percent()}%` }} />
            </div>
            <Grid player={player()} label={`${player().name}'s grid`} compact />
            <p class="opponent-note">
              {count() >= 100
                ? 'Grid complete'
                : `${player().left} left on their current card`}
            </p>
          </>
        )}
      </Show>
    </section>
  );
}
