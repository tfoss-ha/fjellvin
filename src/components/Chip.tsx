import type { ReactNode } from 'react';

/** Chip for filtrering (brukt i Viner og Historikk). */
export default function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex-shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
        active ? 'bg-wine text-white' : 'bg-stone-800 text-stone-300'
      }`}
    >
      {children}
    </button>
  );
}