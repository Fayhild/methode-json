import { useCallback, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { SourceFile, VocabEntry } from '../types';
import { isKanaOrKanjiWord } from '../utils/japanese';
import { countCountableWords, groupKnownWordsByDeck } from '../utils/vocabState';

interface KnownViewProps {
  knownWords: string[];
  sources: SourceFile[];
  workFiles: Record<string, string[]>;
  metaByWord: Record<string, VocabEntry>;
  metaByDeck: Record<string, Record<string, VocabEntry>>;
  onRestore: (word: string, sourceFilename: string) => void;
  onRestoreDeck: (words: string[], deckLabel: string, sourceFilename: string) => void;
  onRestoreAll: () => void;
  onOpenJisho: (word: string) => void;
}

export function KnownView({
  knownWords,
  sources,
  workFiles,
  metaByWord,
  metaByDeck,
  onRestore,
  onRestoreDeck,
  onRestoreAll,
  onOpenJisho,
}: KnownViewProps) {
  const [search, setSearch] = useState('');
  const [collapsedDecks, setCollapsedDecks] = useState<Set<string>>(() => new Set());
  // Keyed by `${filename}::${word}` so readings stay isolated per deck
  const [revealedWords, setRevealedWords] = useState<Set<string>>(() => new Set());

  const totalCountableKnown = useMemo(
    () => countCountableWords(knownWords, metaByWord),
    [knownWords, metaByWord],
  );

  const grouped = useMemo(
    () => groupKnownWordsByDeck(knownWords, sources, workFiles),
    [knownWords, sources, workFiles],
  );

  const getWordMeta = useCallback(
    (filename: string, word: string): VocabEntry | undefined =>
      metaByDeck[filename]?.[word] ?? metaByWord[word],
    [metaByDeck, metaByWord],
  );

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return grouped.groups
      .map((group) => {
        const deckMeta = metaByDeck[group.filename] ?? metaByWord;
        const visibleWords = !q
          ? group.words
          : group.words.filter((w) => {
              const meta = getWordMeta(group.filename, w);
              const furigana = meta?.furigana ?? '';
              const romaji = meta?.romaji ?? '';
              return (
                w.toLowerCase().includes(q) ||
                furigana.toLowerCase().includes(q) ||
                romaji.toLowerCase().includes(q)
              );
            });
        return {
          ...group,
          totalCountable: countCountableWords(group.words, deckMeta),
          visibleWords,
          visibleCountable: countCountableWords(visibleWords, deckMeta),
        };
      })
      .filter((g) => g.visibleWords.length > 0);
  }, [grouped.groups, search, metaByDeck, metaByWord, getWordMeta]);

  const revealableVisibleKeys = useMemo(() => {
    const keys: string[] = [];
    for (const group of filteredGroups) {
      for (const word of group.visibleWords) {
        const meta = getWordMeta(group.filename, word);
        if (meta?.furigana || meta?.romaji) {
          keys.push(`${group.filename}::${word}`);
        }
      }
    }
    return keys;
  }, [filteredGroups, getWordMeta]);

  const hasRevealableReadings = revealableVisibleKeys.length > 0;
  const allReadingsRevealed =
    hasRevealableReadings &&
    revealableVisibleKeys.every((key) => revealedWords.has(key));

  const handleToggleReading = useCallback((key: string) => {
    setRevealedWords((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  const handleToggleAllReadings = useCallback(() => {
    if (!hasRevealableReadings) return;
    setRevealedWords((prev) => {
      const next = new Set(prev);
      if (allReadingsRevealed) {
        for (const k of revealableVisibleKeys) next.delete(k);
      } else {
        for (const k of revealableVisibleKeys) next.add(k);
      }
      return next;
    });
  }, [hasRevealableReadings, allReadingsRevealed, revealableVisibleKeys]);

  const toggleCollapse = useCallback((filename: string) => {
    setCollapsedDecks((prev) => {
      const next = new Set(prev);
      if (next.has(filename)) {
        next.delete(filename);
      } else {
        next.add(filename);
      }
      return next;
    });
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 pb-20 sm:px-4">
      <div className="mb-4 flex flex-col gap-3 border border-[#3e3e42] bg-[#252526] px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#e4e4e4]">
            Mots acquis (work/known.json)
          </h2>
          <p className="text-xs text-[#89d185]">
            {totalCountableKnown} mot{totalCountableKnown > 1 ? 's' : ''} maîtrisé
            {totalCountableKnown > 1 ? 's' : ''}
            {grouped.sharedWordCount > 0 && (
              <span className="ml-2 text-[#969696]">
                · {grouped.sharedWordCount} acquis dans plusieurs decks
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#858585]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer (mot, furigana, romaji)..."
              aria-label="Filtrer les mots connus"
              className="font-jp min-h-[40px] w-full border border-[#3e3e42] bg-[#1e1e1e] py-1.5 pl-8 pr-8 text-sm text-[#e4e4e4] placeholder-[#6e6e6e] focus:border-[#007acc] focus:outline-none sm:min-h-[34px]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Effacer"
                className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center text-[#858585] hover:text-[#e4e4e4]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleAllReadings}
            disabled={!hasRevealableReadings}
            aria-pressed={allReadingsRevealed}
            title={
              hasRevealableReadings
                ? allReadingsRevealed
                  ? 'Masquer furigana et romaji'
                  : 'Afficher furigana et romaji'
                : 'Aucune lecture (furigana/romaji) disponible'
            }
            className={`flex min-h-[40px] items-center gap-1.5 border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[34px] ${
              allReadingsRevealed && hasRevealableReadings
                ? 'border-[#007acc] bg-[#094771] text-white'
                : 'border-[#3e3e42] bg-[#2d2d30] text-[#cccccc] hover:bg-[#3e3e42]'
            }`}
          >
            {allReadingsRevealed && hasRevealableReadings ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                <span>Tout masquer</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                <span>Tout afficher</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onRestoreAll}
            disabled={knownWords.length === 0}
            className="flex min-h-[40px] items-center gap-1.5 border border-[#3e3e42] bg-[#2d2d30] px-3 text-xs font-medium text-[#f5d061] hover:border-[#cca700] hover:bg-[#3a3000]/60 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[34px]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Tout restaurer</span>
          </button>
        </div>
      </div>

      {filteredGroups.length === 0 ? (
        <div className="py-12 text-center text-sm text-[#858585]">
          {knownWords.length === 0
            ? 'Aucun mot dans known.json pour le moment.'
            : 'Aucun mot connu ne correspond à cette recherche.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGroups.map((group) => {
            const isCollapsed = !search.trim() && collapsedDecks.has(group.filename);
            const hasSearchFilter = Boolean(search.trim());
            const deckCountText =
              hasSearchFilter && group.visibleCountable !== group.totalCountable
                ? `${group.visibleCountable} / ${group.totalCountable}`
                : `${group.totalCountable}`;

            return (
              <section
                key={group.filename}
                aria-label={`Deck ${group.label}`}
                className="border border-[#3e3e42] bg-[#1e1e1e]"
              >
                {/* Deck Tree Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a2d2e] bg-[#252526] px-3 py-2 sm:px-4">
                  <button
                    type="button"
                    onClick={() => toggleCollapse(group.filename)}
                    aria-expanded={!isCollapsed}
                    className="flex min-h-[36px] min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold text-[#e4e4e4] hover:text-white"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#858585]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#858585]" />
                    )}
                    {isCollapsed ? (
                      <Folder className="h-4 w-4 shrink-0 text-[#cca700]" />
                    ) : (
                      <FolderOpen className="h-4 w-4 shrink-0 text-[#cca700]" />
                    )}
                    <span className="truncate">{group.label}</span>
                    <span className="font-mono-ui shrink-0 text-xs font-normal text-[#89d185]">
                      {deckCountText}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onRestoreDeck(group.words, group.label, group.filename)
                    }
                    aria-label={`Restaurer tout le deck ${group.label}`}
                    className="flex min-h-[36px] shrink-0 items-center gap-1.5 border border-[#3e3e42] bg-[#2d2d30] px-2.5 text-xs text-[#cccccc] hover:border-[#007acc] hover:bg-[#094771] hover:text-white sm:min-h-[32px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restaurer ce deck</span>
                  </button>
                </div>

                {/* Deck Words Tree Leaves */}
                {!isCollapsed && (
                  <div className="divide-y divide-[#2a2d2e]">
                    {group.visibleWords.map((word) => {
                      const revealKey = `${group.filename}::${word}`;
                      const meta = getWordMeta(group.filename, word);
                      const furigana = meta?.furigana ?? '';
                      const romaji = meta?.romaji ?? '';
                      const hasReading = Boolean(furigana || romaji);
                      const showReading = hasReading && revealedWords.has(revealKey);
                      const allDeckLabels = grouped.otherDecksByWord[word];
                      const otherLabels = allDeckLabels
                        ? allDeckLabels.filter((lbl) => lbl !== group.label)
                        : [];
                      const isNonCountable = meta
                        ? !meta.isCountable
                        : !isKanaOrKanjiWord(word);

                      return (
                        <div
                          key={`${group.filename}-${word}`}
                          className="flex flex-wrap items-center justify-between gap-2 bg-[#1e1e1e] py-2.5 pl-7 pr-3 hover:bg-[#2a2d2e]/60 sm:flex-nowrap sm:pl-10 sm:pr-4"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => onOpenJisho(word)}
                              title="Copier + ouvrir sur Jisho"
                              className="font-jp flex min-h-[44px] min-w-0 flex-col items-start justify-center text-left text-[#e4e4e4] hover:text-[#9cdcfe] sm:min-h-[36px]"
                            >
                              {showReading && furigana && (
                                <span className="mb-0.5 text-xs font-normal leading-tight text-[#9cdcfe]">
                                  {furigana}
                                </span>
                              )}
                              <span className="break-normal text-xl font-medium sm:text-2xl">
                                {showReading && romaji
                                  ? `${word} - ${romaji}`
                                  : word}
                              </span>
                            </button>

                            {otherLabels.length > 0 && (
                              <span
                                className="shrink-0 border border-[#3e3e42] bg-[#252526] px-1.5 py-0.5 text-[10px] text-[#969696]"
                                title={`Également acquis dans : ${otherLabels.join(', ')}`}
                              >
                                aussi acquis : {otherLabels.join(', ')}
                              </span>
                            )}

                            {isNonCountable && (
                              <span
                                className="sr-only"
                                title="Hors comptage (non kana/kanji)"
                              >
                                hors comptage
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleReading(revealKey)}
                              disabled={!hasReading}
                              aria-pressed={showReading}
                              aria-label={
                                showReading
                                  ? `Masquer la lecture de ${word}`
                                  : `Afficher la lecture de ${word}`
                              }
                              title={
                                !hasReading
                                  ? 'Aucune lecture (furigana/romaji) disponible'
                                  : showReading
                                    ? 'Masquer furigana et romaji'
                                    : 'Afficher furigana et romaji'
                              }
                              className={`flex min-h-[44px] min-w-[44px] items-center justify-center border transition-colors disabled:cursor-not-allowed disabled:opacity-30 sm:min-h-[34px] sm:min-w-[34px] ${
                                showReading
                                  ? 'border-[#3794ff]/70 bg-[#094771]/70 text-[#9cdcfe]'
                                  : 'border-[#3e3e42] bg-[#252526] text-[#858585] hover:bg-[#2d2d30] hover:text-[#cccccc]'
                              }`}
                            >
                              {showReading ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenJisho(word)}
                              title="Ouvrir sur Jisho"
                              aria-label={`Ouvrir ${word} sur Jisho`}
                              className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#3e3e42] bg-[#252526] text-[#858585] hover:bg-[#2d2d30] hover:text-[#9cdcfe] sm:min-h-[34px] sm:min-w-[34px]"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onRestore(word, group.filename)}
                              className="flex min-h-[44px] items-center gap-1.5 border border-[#3e3e42] bg-[#252526] px-3 text-xs text-[#cccccc] hover:border-[#007acc] hover:bg-[#094771] hover:text-white sm:min-h-[34px]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restaurer</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
