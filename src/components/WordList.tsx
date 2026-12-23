import { memo, useEffect, useRef } from 'react';
import {
  Bookmark,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { DisplayedWord, WordActionMode } from '../types';
import { PaginationBar } from './PaginationBar';
import { TranslationsList } from './TranslationsList';

interface WordListProps {
  items: DisplayedWord[];
  activeIndex: number;
  rangeStart: number;
  currentPage: number;
  totalPages: number;
  totalMatchingRaw: number;
  revealedWords: Set<string>;
  shownTranslations: Set<string>;
  wordActionMode: WordActionMode;
  reverseMode: boolean;
  pendingStarsInput: string | null;
  onChangePage: (page: number) => void;
  onToggleReading: (baseWord: string, index: number) => void;
  onSelectIndex: (index: number) => void;
  onWordPrimaryAction: (item: DisplayedWord, index: number) => void;
  onOpenJisho: (baseWord: string, index: number) => void;
  onCopyAiPrompt: (baseWord: string, index: number) => void;
  onAdjustStars: (item: DisplayedWord, delta: 1 | -1, index: number) => void;
  onToggleBookmark: (baseWord: string, index: number) => void;
  onMarkKnown: (baseWord: string, index: number) => void;
}

interface WordRowProps {
  item: DisplayedWord;
  index: number;
  displayNumber: number;
  isActive: boolean;
  isReadingRevealed: boolean;
  isTranslationShown: boolean;
  wordActionMode: WordActionMode;
  reverseMode: boolean;
  pendingStarsInput: string | null;
  onToggleReading: (baseWord: string, index: number) => void;
  onSelectIndex: (index: number) => void;
  onWordPrimaryAction: (item: DisplayedWord, index: number) => void;
  onOpenJisho: (baseWord: string, index: number) => void;
  onCopyAiPrompt: (baseWord: string, index: number) => void;
  onAdjustStars: (item: DisplayedWord, delta: 1 | -1, index: number) => void;
  onToggleBookmark: (baseWord: string, index: number) => void;
  onMarkKnown: (baseWord: string, index: number) => void;
}

const WordRow = memo(function WordRow({
  item,
  index,
  displayNumber,
  isActive,
  isReadingRevealed,
  isTranslationShown,
  wordActionMode,
  reverseMode,
  pendingStarsInput,
  onToggleReading,
  onSelectIndex,
  onWordPrimaryAction,
  onOpenJisho,
  onCopyAiPrompt,
  onAdjustStars,
  onToggleBookmark,
  onMarkKnown,
}: WordRowProps) {
  const starDisplay =
    isActive && pendingStarsInput !== null
      ? `${Number.parseInt(pendingStarsInput, 10)}_`
      : item.stars === 0
        ? '0'
        : item.stars <= 5
          ? '*'.repeat(item.stars)
          : `*×${item.stars}`;
  const hasReading = Boolean(item.furigana || item.romaji);
  const showReading = hasReading && isReadingRevealed;
  const primaryTitle = reverseMode
    ? isReadingRevealed
      ? wordActionMode === 'translations'
        ? 'Masquer le mot japonais (R)'
        : 'Copier le mot et ouvrir sur Jisho (Entrée)'
      : 'Révéler le mot japonais (R)'
    : wordActionMode === 'translations'
      ? isTranslationShown
        ? 'Masquer les traductions (Entrée)'
        : 'Afficher les traductions (Entrée)'
      : 'Copier le mot et ouvrir sur Jisho (Entrée)';

  return (
    <div
      data-word-index={index}
      onClick={() => onSelectIndex(index)}
      className={`group flex flex-wrap items-start justify-between gap-2 border-b border-[#2a2d2e] border-l-4 px-3 py-2.5 transition-colors sm:flex-nowrap sm:items-center sm:px-4 ${
        isActive
          ? 'border-l-[#3794ff] bg-[#094771]/45'
          : 'border-l-transparent hover:bg-[#2a2d2e]/70'
      }`}
    >
      {/* Left: Index + Word (or Reverse Translations) */}
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
        <span className="font-mono-ui mt-1 w-8 shrink-0 text-right text-xs text-[#6e6e6e] sm:mt-0">
          {displayNumber}
        </span>

        <div className="min-w-0 flex-1">
          {reverseMode ? (
            <div className="space-y-2">
              <TranslationsList translations={item.translations} compact />
              {isReadingRevealed ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReading(item.base, index);
                  }}
                  title={primaryTitle}
                  className="font-jp flex min-h-[36px] min-w-0 flex-col items-start justify-center border-t border-[#3e3e42]/70 pt-1.5 text-left text-[#f0f0f0] hover:text-[#9cdcfe] focus:outline-none"
                >
                  {item.furigana && (
                    <span className="mb-0.5 text-xs font-normal leading-tight text-[#9cdcfe]">
                      {item.furigana}
                    </span>
                  )}
                  <span className="max-w-full break-normal text-xl font-medium tracking-wide sm:text-2xl">
                    {item.romaji ? `${item.base} - ${item.romaji}` : item.base}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReading(item.base, index);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 border border-[#3e3e42] bg-[#1e1e1e] px-2.5 text-xs text-[#9cdcfe] hover:border-[#007acc] hover:bg-[#094771]/50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Révéler le mot japonais</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onWordPrimaryAction(item, index);
                }}
                title={primaryTitle}
                className="font-jp flex min-h-[44px] min-w-0 flex-col items-start justify-center text-left text-[#f0f0f0] hover:text-[#9cdcfe] focus:outline-none sm:min-h-[38px]"
              >
                {showReading && item.furigana && (
                  <span className="mb-0.5 text-xs font-normal leading-tight text-[#9cdcfe]">
                    {item.furigana}
                  </span>
                )}
                <span className="max-w-full break-normal text-2xl font-medium tracking-wide sm:text-3xl">
                  {showReading && item.romaji
                    ? `${item.base} - ${item.romaji}`
                    : item.base}
                </span>
              </button>

              {isTranslationShown && (
                <div className="mt-2 border-l-2 border-[#3794ff]/60 bg-[#1e1e1e]/70 px-3 py-2">
                  <TranslationsList translations={item.translations} compact />
                </div>
              )}
            </>
          )}
        </div>

        {item.isBookmarked && (
          <Bookmark
            className="mt-1 h-4 w-4 shrink-0 fill-[#cca700] text-[#cca700] sm:mt-0"
            aria-label="Marqué"
          />
        )}
      </div>

      {/* Right: Discreet Touch-Friendly Controls */}
      <div
        className="flex shrink-0 items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Star Difficulty Controls */}
        <div
          className={`flex items-center border bg-[#1e1e1e] ${
            isActive && pendingStarsInput !== null
              ? 'border-[#3794ff]'
              : 'border-[#3e3e42]'
          }`}
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onAdjustStars(item, -1, index)}
            disabled={item.stars === 0}
            title="Retirer une étoile (-)"
            aria-label={`Retirer une étoile à ${item.base}`}
            className="flex min-h-[44px] min-w-[40px] items-center justify-center text-[#cccccc] hover:bg-[#2d2d30] disabled:opacity-30 sm:min-h-[34px] sm:min-w-[32px]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          <span
            className={`font-mono-ui min-w-[36px] px-1.5 text-center text-xs font-semibold ${
              isActive && pendingStarsInput !== null
                ? 'text-[#9cdcfe]'
                : item.stars > 0
                  ? 'text-[#f5d061]'
                  : 'text-[#6e6e6e]'
            }`}
            title={`${item.stars} étoile(s) — tapez un nombre pour définir directement`}
          >
            {starDisplay}
          </span>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onAdjustStars(item, 1, index)}
            title="Ajouter une étoile (+ ou *)"
            aria-label={`Ajouter une étoile à ${item.base}`}
            className="flex min-h-[44px] min-w-[40px] items-center justify-center text-[#cccccc] hover:bg-[#2d2d30] sm:min-h-[34px] sm:min-w-[32px]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Reading / Reverse Answer Toggle Button */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleReading(item.base, index)}
          disabled={!reverseMode && !hasReading}
          title={
            reverseMode
              ? isReadingRevealed
                ? 'Masquer le mot japonais (R)'
                : 'Révéler le mot japonais (R)'
              : !hasReading
                ? 'Aucune lecture (furigana/romaji) disponible'
                : showReading
                  ? 'Masquer furigana et romaji (R)'
                  : 'Afficher furigana et romaji (R)'
          }
          aria-label={
            reverseMode
              ? isReadingRevealed
                ? `Masquer la réponse pour ${item.base}`
                : `Révéler la réponse pour ${item.base}`
              : showReading
                ? `Masquer la lecture de ${item.base}`
                : `Afficher la lecture de ${item.base}`
          }
          aria-pressed={reverseMode ? isReadingRevealed : showReading}
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center border transition-colors disabled:cursor-not-allowed disabled:opacity-30 sm:min-h-[34px] sm:min-w-[34px] ${
            (reverseMode ? isReadingRevealed : showReading)
              ? 'border-[#3794ff]/70 bg-[#094771]/70 text-[#9cdcfe]'
              : 'border-[#3e3e42] bg-[#252526] text-[#858585] hover:bg-[#2d2d30] hover:text-[#cccccc]'
          }`}
        >
          {(reverseMode ? isReadingRevealed : showReading) ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </button>

        {/* Bookmark Button */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleBookmark(item.base, index)}
          title="Poser / retirer un marque-page (M)"
          aria-label={`Marque-page pour ${item.base}`}
          aria-pressed={item.isBookmarked}
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center border transition-colors sm:min-h-[34px] sm:min-w-[34px] ${
            item.isBookmarked
              ? 'border-[#cca700]/60 bg-[#3a3000]/60 text-[#f5d061]'
              : 'border-[#3e3e42] bg-[#252526] text-[#858585] hover:bg-[#2d2d30] hover:text-[#cccccc]'
          }`}
        >
          <Bookmark
            className={`h-4 w-4 ${item.isBookmarked ? 'fill-current' : ''}`}
          />
        </button>

        {/* AI Prompt Button */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onCopyAiPrompt(item.base, index)}
          title="Copier le prompt IA (I)"
          aria-label={`Copier prompt IA pour ${item.base}`}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#3e3e42] bg-[#252526] text-[#858585] hover:bg-[#2d2d30] hover:text-[#c586c0] sm:min-h-[34px] sm:min-w-[34px]"
        >
          <Sparkles className="h-4 w-4" />
        </button>

        {/* Jisho Lookup Button (always available on the right) */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onOpenJisho(item.base, index)}
          title="Copier + ouvrir sur Jisho"
          aria-label={`Rechercher ${item.base} sur Jisho`}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#3e3e42] bg-[#252526] text-[#858585] hover:bg-[#2d2d30] hover:text-[#9cdcfe] sm:min-h-[34px] sm:min-w-[34px]"
        >
          <ExternalLink className="h-4 w-4" />
        </button>

        {/* Mark Known Button */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onMarkKnown(item.base, index)}
          title="Marquer comme connu → known.json (Shift+Suppr / Ctrl+Suppr)"
          aria-label={`Marquer ${item.base} comme connu`}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#3e3e42] bg-[#252526] text-[#858585] hover:border-[#388a34] hover:bg-[#1d2e1d] hover:text-[#89d185] sm:min-h-[34px] sm:min-w-[34px]"
        >
          <Check className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
});

export function WordList({
  items,
  activeIndex,
  rangeStart,
  currentPage,
  totalPages,
  totalMatchingRaw,
  revealedWords,
  shownTranslations,
  wordActionMode,
  reverseMode,
  pendingStarsInput,
  onChangePage,
  onToggleReading,
  onSelectIndex,
  onWordPrimaryAction,
  onOpenJisho,
  onCopyAiPrompt,
  onAdjustStars,
  onToggleBookmark,
  onMarkKnown,
}: WordListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-word-index="${activeIndex}"]`,
    );
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeIndex]);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-[#858585]">
        Aucun mot ne correspond aux filtres actuels.
      </div>
    );
  }

  return (
    <div className="pb-20">
      <div ref={containerRef} className="mx-auto max-w-6xl">
        {items.map((item, idx) => (
          <WordRow
            key={`${item.originalIndex}-${item.base}`}
            item={item}
            index={idx}
            displayNumber={rangeStart + idx + 1}
            isActive={idx === activeIndex}
            isReadingRevealed={revealedWords.has(item.base)}
            isTranslationShown={shownTranslations.has(item.base)}
            wordActionMode={wordActionMode}
            reverseMode={reverseMode}
            pendingStarsInput={pendingStarsInput}
            onToggleReading={onToggleReading}
            onSelectIndex={onSelectIndex}
            onWordPrimaryAction={onWordPrimaryAction}
            onOpenJisho={onOpenJisho}
            onCopyAiPrompt={onCopyAiPrompt}
            onAdjustStars={onAdjustStars}
            onToggleBookmark={onToggleBookmark}
            onMarkKnown={onMarkKnown}
          />
        ))}
      </div>

      <PaginationBar
        currentPage={currentPage}
        totalPages={totalPages}
        rangeStart={rangeStart}
        itemsOnPage={items.length}
        totalItems={totalMatchingRaw}
        onChangePage={onChangePage}
      />
    </div>
  );
}
