interface Props {
  rating?: number;
  onChange?: (rating: number) => void;
  size?: 'sm' | 'md';
}

export default function RatingStars({ rating = 0, onChange, size = 'md' }: Props) {
  const starSize = size === 'sm' ? 'text-lg' : 'text-2xl';
  return (
    <div className="flex gap-0.5" onClick={(e) => e.stopPropagation()}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= rating;
        if (onChange) {
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n === rating ? 0 : n)}
              className={`${starSize} leading-none transition ${filled ? 'text-amber-400' : 'text-stone-600'}`}
              aria-label={`Sett ${n} ${n === 1 ? 'stjerne' : 'stjerner'}`}
            >
              ★
            </button>
          );
        }
        return (
          <span key={n} className={`${starSize} leading-none ${filled ? 'text-amber-400' : 'text-stone-700'}`}>
            ★
          </span>
        );
      })}
    </div>
  );
}