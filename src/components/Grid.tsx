import { For, createMemo, createSignal } from 'solid-js';
import {
  GRID_COLUMNS,
  GRID_ROWS,
  TOTAL_SQUARES,
  type PublicPlayer,
} from '../../shared/game';

type Props = {
  player: PublicPlayer | null;
  label: string;
  interactive?: boolean;
  blocked?: boolean;
  compact?: boolean;
  onMark?: (index: number) => void;
};

const SQUARES = Array.from({ length: TOTAL_SQUARES }, (_, index) => index);

function squareLabel(index: number, marked: boolean): string {
  const row = Math.floor(index / GRID_COLUMNS) + 1;
  const column = (index % GRID_COLUMNS) + 1;
  return `Row ${row}, column ${column}, ${marked ? 'marked' : 'unmarked'}`;
}

export function Grid(props: Props) {
  const [focusIndex, setFocusIndex] = createSignal(0);
  const refs: Array<HTMLButtonElement | undefined> = [];
  const marked = createMemo(() => new Set(props.player?.marks ?? []));
  const count = (): number => props.player?.marks.length ?? 0;
  const isInteractive = (): boolean => props.interactive === true;
  const isBlocked = (): boolean => props.blocked === true;

  function focusSquare(index: number): void {
    const next = Math.max(0, Math.min(TOTAL_SQUARES - 1, index));
    setFocusIndex(next);
    refs[next]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (!isInteractive()) {
      return;
    }
    const target = event.target as HTMLElement | null;
    const button = target?.closest<HTMLButtonElement>('[data-square]');
    if (!button) {
      return;
    }

    const current = Number(button.dataset.square);
    if (!Number.isInteger(current)) {
      return;
    }

    const row = Math.floor(current / GRID_COLUMNS);
    const column = current % GRID_COLUMNS;
    let next = current;

    switch (event.key) {
      case 'ArrowLeft':
        next = column === 0 ? current : current - 1;
        break;
      case 'ArrowRight':
        next = column === GRID_COLUMNS - 1 ? current : current + 1;
        break;
      case 'ArrowUp':
        next = row === 0 ? current : current - GRID_COLUMNS;
        break;
      case 'ArrowDown':
        next = row === GRID_ROWS - 1 ? current : current + GRID_COLUMNS;
        break;
      case 'Home':
        next = row * GRID_COLUMNS;
        break;
      case 'End':
        next = row * GRID_COLUMNS + GRID_COLUMNS - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    focusSquare(next);
  }

  return (
    <div
      class={`grid-wrap ${props.compact ? 'grid-compact' : ''}`}
      role={isInteractive() ? 'group' : 'img'}
      aria-label={`${props.label}, ${count()} of ${TOTAL_SQUARES} squares marked`}
      aria-describedby={isInteractive() ? 'grid-instructions' : undefined}
    >
      <div class="paper-grid" onKeyDown={handleKeyDown}>
        <For each={SQUARES}>
          {(index) => {
            const isMarked = (): boolean => marked().has(index);
            if (!isInteractive()) {
              return (
                <span
                  class={`grid-cell read-only ${isMarked() ? 'marked' : ''}`}
                  aria-hidden="true"
                />
              );
            }
            return (
              <button
                ref={(element) => {
                  refs[index] = element;
                }}
                type="button"
                class={`grid-cell ${isMarked() ? 'marked' : ''}`}
                data-square={index}
                tabIndex={focusIndex() === index ? 0 : -1}
                aria-label={squareLabel(index, isMarked())}
                aria-disabled={isMarked() || isBlocked()}
                onClick={() => {
                  setFocusIndex(index);
                  if (!isMarked() && !isBlocked()) {
                    props.onMark?.(index);
                  }
                }}
              />
            );
          }}
        </For>
      </div>
    </div>
  );
}
