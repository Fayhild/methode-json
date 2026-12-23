import type { VocabTranslation } from '../types';
import { formatWeightPct } from '../utils/japanese';

interface TranslationsListProps {
  translations: VocabTranslation[];
  compact?: boolean;
  centered?: boolean;
}

export function TranslationsList({
  translations,
  compact = false,
  centered = false,
}: TranslationsListProps) {
  if (translations.length === 0) {
    return (
      <p
        className={`text-xs italic text-[#858585] ${
          centered ? 'text-center' : ''
        }`}
      >
        Aucune traduction disponible dans le JSON.
      </p>
    );
  }

  return (
    <ol
      className={`space-y-1 ${centered ? 'mx-auto max-w-xl text-left' : ''}`}
      aria-label="Traductions"
    >
      {translations.map((tr) => (
        <li
          key={`${tr.rank}-${tr.en}`}
          className={`flex items-baseline gap-2 ${
            compact ? 'text-xs' : 'text-sm sm:text-base'
          }`}
        >
          <span className="font-mono-ui shrink-0 text-[11px] text-[#6e6e6e]">
            {tr.rank}.
          </span>
          <span className="min-w-0 flex-1 break-normal text-[#d4d4d4]">
            {tr.en}
          </span>
          {typeof tr.approx_weight_pct === 'number' && (
            <span className="font-mono-ui shrink-0 border border-[#3e3e42] bg-[#1e1e1e] px-1.5 py-0.5 text-[10px] text-[#9cdcfe]">
              {formatWeightPct(tr.approx_weight_pct)}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
