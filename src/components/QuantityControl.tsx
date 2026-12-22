interface Props {
  quantity: number;
  onAdjust: (delta: number) => void;
  compact?: boolean;
}

export default function QuantityControl({ quantity, onAdjust, compact = false }: Props) {
  const btn = compact ? 'h-8 w-8 text-lg' : 'h-12 w-12 text-2xl';
  return (
    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => onAdjust(-1)}
        disabled={quantity <= 0}
        className={`flex items-center justify-center rounded-full bg-stone-800 font-medium text-stone-200 transition active:scale-90 disabled:opacity-30 ${btn}`}
        aria-label="Fjern én flaske"
      >
        &minus;
      </button>
      <span className={`min-w-[2.5ch] text-center font-semibold tabular-nums ${compact ? 'text-base' : 'text-2xl'}`}>
        {quantity}
      </span>
      <button
        type="button"
        onClick={() => onAdjust(1)}
        className={`flex items-center justify-center rounded-full bg-wine font-medium text-white transition active:scale-90 ${btn}`}
        aria-label="Legg til én flaske"
      >
        +
      </button>
    </div>
  );
}