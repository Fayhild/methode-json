import type { VocabTranslation } from '../types';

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
        className={`text-sm italic text-[#858585] ${
          centered ? 'text-center' : ''
        }`}
      >
        Aucune traduction disponible dans le JSON.
      </p>
    );
  }

  return (
    <ol
      className={`space-y-1.5 ${centered ? 'mx-auto max-w-xl text-left' : ''}`}
      aria-label="Traductions"
    >
      {translations.map((tr) => (
        <li
          key={`${tr.rank}-${tr.en}`}
          className={`flex items-baseline gap-2.5 leading-snug ${
            compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
          }`}
        >
          <span
            className={`font-mono-ui shrink-0 text-[#6e6e6e] ${
              compact ? 'text-sm' : 'text-base'
            }`}
          >
            {tr.rank}.
          </span>
          <span className="min-w-0 flex-1 break-normal text-[#e4e4e4]">
            {tr.en}
          </span>
        </li>
      ))}
    </ol>
  );
}
