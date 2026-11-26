import { cardLabel, type Card } from '../../shared/game';

type Props = {
  card: Card;
};

const SYMBOLS: Record<Card['suit'], string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};

const RANKS: Record<number, string> = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
};

export function PlayingCard(props: Props) {
  const symbol = (): string => SYMBOLS[props.card.suit];
  const rank = (): string => RANKS[props.card.rank] ?? String(props.card.rank);
  const red = (): boolean => props.card.suit === 'H' || props.card.suit === 'D';

  return (
    <div
      class={`playing-card ${red() ? 'card-red' : 'card-black'}`}
      role="img"
      aria-label={cardLabel(props.card)}
    >
      <div class="card-corner card-corner-top" aria-hidden="true">
        <span class="card-rank">{rank()}</span>
        <span class="card-suit-small">{symbol()}</span>
      </div>
      <div class="card-center" aria-hidden="true">
        {symbol()}
      </div>
      <div class="card-corner card-corner-bottom" aria-hidden="true">
        <span class="card-rank">{rank()}</span>
        <span class="card-suit-small">{symbol()}</span>
      </div>
    </div>
  );
}
