import { useState, type RefObject } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Languages,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  BatchLimit,
  FilterState,
  ScriptFilter,
  SortOrder,
  StatusFilter,
  WordActionMode,
} from '../types';
import type { CategoryFamilyGroup } from '../utils/categories';
import { CategoryFilterDropdown } from './CategoryFilterDropdown';
import { DarkSelect, type DarkSelectOption } from './DarkSelect';

const SORT_OPTIONS: Array<DarkSelectOption<SortOrder>> = [
  { value: 'original', label: 'Ordre d’origine' },
  { value: 'length_asc', label: 'Caractères (croissant)' },
  { value: 'length_desc', label: 'Caractères (décroissant)' },
  { value: 'stars_desc', label: 'Difficulté (* ↓)' },
  { value: 'stars_asc', label: 'Difficulté (* ↑)' },
];

const SCRIPT_OPTIONS: Array<DarkSelectOption<ScriptFilter>> = [
  { value: 'all', label: 'Tous' },
  { value: 'kanji', label: 'Kanji pur' },
  { value: 'hiragana', label: 'Hiragana pur' },
  { value: 'katakana', label: 'Katakana pur' },
  { value: 'mixed', label: 'Mixte' },
];

const STATUS_OPTIONS: Array<DarkSelectOption<StatusFilter>> = [
  { value: 'all', label: 'Tous' },
  { value: 'unstarred', label: 'Sans étoile (0*)' },
  { value: 'hard', label: 'Difficiles (1* et +)' },
  { value: 'very_hard', label: 'Très difficiles (3* et +)' },
  { value: 'bookmarked', label: 'Marque-pages uniquement' },
];

const BATCH_OPTIONS: Array<DarkSelectOption<string>> = [
  { value: 'all', label: 'Tout' },
  { value: '15', label: '15 mots' },
  { value: '30', label: '30 mots' },
  { value: '50', label: '50 mots' },
];

interface FilterToolbarProps {
  filter: FilterState;
  displayedCount: number;
  totalMatchingBeforeBatch: number;
  totalInList: number;
  categoryFamilies: CategoryFamilyGroup[];
  hasRevealableReadings: boolean;
  allReadingsRevealed: boolean;
  wordActionMode: WordActionMode;
  reverseMode: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onUpdateFilter: (patch: Partial<FilterState>) => void;
  onChangeWordActionMode: (mode: WordActionMode) => void;
  onToggleReverseMode: () => void;
  onToggleShuffle: () => void;
  onReshuffle: () => void;
  onResetFilters: () => void;
  onToggleAllReadings: () => void;
}

export function FilterToolbar({
  filter,
  displayedCount,
  totalMatchingBeforeBatch,
  totalInList,
  categoryFamilies,
  hasRevealableReadings,
  allReadingsRevealed,
  wordActionMode,
  reverseMode,
  searchInputRef,
  onUpdateFilter,
  onChangeWordActionMode,
  onToggleReverseMode,
  onToggleShuffle,
  onReshuffle,
  onResetFilters,
  onToggleAllReadings,
}: FilterToolbarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const hasNonDefault =
    filter.search !== '' ||
    filter.shuffle ||
    filter.sort !== 'original' ||
    filter.script !== 'all' ||
    filter.status !== 'all' ||
    filter.categories.length > 0 ||
    filter.batchLimit !== 'all';

  return (
    <section
      aria-label="Filtres et tri"
      className="border-b border-[#3e3e42] bg-[#252526]/95"
    >
      <div className="mx-auto max-w-6xl px-3 py-2 sm:px-4">
        {/* Top Row: Search + Count + Mobile Collapse Toggle */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#858585]" />
            <input
              ref={searchInputRef}
              type="text"
              value={filter.search}
              onChange={(e) => onUpdateFilter({ search: e.target.value })}
              placeholder="Rechercher un mot, furigana, romaji ou traduction... (/)"
              aria-label="Rechercher un mot, furigana ou romaji"
              className="font-jp min-h-[40px] w-full border border-[#3e3e42] bg-[#1e1e1e] py-1.5 pl-8 pr-8 text-sm text-[#e4e4e4] placeholder-[#6e6e6e] focus:border-[#007acc] focus:outline-none sm:min-h-[34px]"
            />
            {filter.search && (
              <button
                type="button"
                onClick={() => onUpdateFilter({ search: '' })}
                aria-label="Effacer la recherche"
                className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center text-[#858585] hover:text-[#e4e4e4]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <span className="font-mono-ui shrink-0 text-xs text-[#969696]">
            {displayedCount === totalInList
              ? `${displayedCount} mots`
              : filter.batchLimit !== 'all' &&
                  totalMatchingBeforeBatch > displayedCount
                ? `${displayedCount} / ${totalMatchingBeforeBatch} (${totalInList})`
                : `${displayedCount} / ${totalInList}`}
          </span>

          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="flex min-h-[40px] items-center gap-1.5 border border-[#3e3e42] bg-[#2d2d30] px-2.5 text-xs text-[#cccccc] md:hidden"
            aria-expanded={mobileExpanded}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filtres</span>
            {hasNonDefault && (
              <span className="h-1.5 w-1.5 rounded-full bg-[#3794ff]" />
            )}
            {mobileExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Filter Controls Row (Always visible on md+, collapsible on mobile) */}
        <div
          className={`${
            mobileExpanded ? 'mt-2.5 grid' : 'hidden'
          } grid-cols-1 gap-2 sm:grid-cols-2 md:mt-2 md:flex md:flex-wrap md:items-center`}
        >
          {/* Shuffle + Reshuffle */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-pressed={filter.shuffle}
              className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 border px-2.5 text-xs font-medium transition-colors sm:min-h-[32px] md:flex-initial ${
                filter.shuffle
                  ? 'border-[#007acc] bg-[#094771] text-white'
                  : 'border-[#3e3e42] bg-[#2d2d30] text-[#cccccc] hover:bg-[#3e3e42]'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Aléatoire</span>
            </button>
            <button
              type="button"
              onClick={onReshuffle}
              title="Re-mélanger la liste"
              aria-label="Re-mélanger la liste"
              className="flex min-h-[40px] items-center justify-center gap-1 border border-[#3e3e42] bg-[#2d2d30] px-2.5 text-xs text-[#cccccc] hover:bg-[#3e3e42] sm:min-h-[32px]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="md:hidden">Re-mélanger</span>
            </button>
          </div>

          {/* Sort Order (Custom Dark Select) */}
          <div className="flex items-center gap-1.5 text-xs text-[#969696]">
            <span className="shrink-0">Tri :</span>
            <DarkSelect
              value={filter.sort}
              options={SORT_OPTIONS}
              disabled={filter.shuffle}
              ariaLabel="Ordre de tri"
              onChange={(sort) => onUpdateFilter({ sort })}
            />
          </div>

          {/* Script Filter (Custom Dark Select) */}
          <div className="flex items-center gap-1.5 text-xs text-[#969696]">
            <span className="shrink-0">Écriture :</span>
            <DarkSelect
              value={filter.script}
              options={SCRIPT_OPTIONS}
              ariaLabel="Système d'écriture"
              onChange={(script) => onUpdateFilter({ script })}
            />
          </div>

          {/* Status Filter (Custom Dark Select) */}
          <div className="flex items-center gap-1.5 text-xs text-[#969696]">
            <span className="shrink-0">Statut :</span>
            <DarkSelect
              value={filter.status}
              options={STATUS_OPTIONS}
              ariaLabel="Statut"
              onChange={(status) => onUpdateFilter({ status })}
            />
          </div>

          {/* Category Hierarchical Checkbox Dropdown */}
          {categoryFamilies.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-[#969696]">
              <span className="shrink-0">Catégorie :</span>
              <CategoryFilterDropdown
                categoryFamilies={categoryFamilies}
                selected={filter.categories}
                onChange={(categories) => onUpdateFilter({ categories })}
              />
            </div>
          )}

          {/* Batch Selector (Custom Dark Select) */}
          <div className="flex items-center gap-1.5 text-xs text-[#969696]">
            <span className="shrink-0">Lot :</span>
            <DarkSelect
              value={String(filter.batchLimit)}
              options={BATCH_OPTIONS}
              ariaLabel="Taille du lot"
              onChange={(v) => {
                const batchLimit: BatchLimit =
                  v === 'all' ? 'all' : (Number(v) as 15 | 30 | 50);
                onUpdateFilter({ batchLimit, batchPage: 1 });
              }}
            />
          </div>

          {/* Click / Enter Action Mode Toggle: Jisho vs Translations */}
          <div
            className="flex items-center gap-1.5 text-xs text-[#969696]"
            role="group"
            aria-label="Action au clic et Entrée sur un mot"
          >
            <span className="shrink-0">Clic/Entrée :</span>
            <div className="flex flex-1 border border-[#3e3e42] bg-[#1e1e1e] md:flex-initial">
              <button
                type="button"
                aria-pressed={wordActionMode === 'jisho'}
                onClick={() => onChangeWordActionMode('jisho')}
                title="Clic ou Entrée ouvre la fiche Jisho"
                className={`flex min-h-[40px] flex-1 items-center justify-center gap-1 px-2 text-xs font-medium transition-colors sm:min-h-[30px] md:flex-initial ${
                  wordActionMode === 'jisho'
                    ? 'bg-[#094771] text-white'
                    : 'text-[#969696] hover:bg-[#2d2d30] hover:text-[#e4e4e4]'
                }`}
              >
                <ExternalLink className="h-3 w-3" />
                <span>Jisho</span>
              </button>
              <button
                type="button"
                aria-pressed={wordActionMode === 'translations'}
                onClick={() => onChangeWordActionMode('translations')}
                title="Clic ou Entrée affiche les traductions du JSON"
                className={`flex min-h-[40px] flex-1 items-center justify-center gap-1 border-l border-[#3e3e42] px-2 text-xs font-medium transition-colors sm:min-h-[30px] md:flex-initial ${
                  wordActionMode === 'translations'
                    ? 'bg-[#094771] text-white'
                    : 'text-[#969696] hover:bg-[#2d2d30] hover:text-[#e4e4e4]'
                }`}
              >
                <Languages className="h-3 w-3" />
                <span>Traductions</span>
              </button>
            </div>
          </div>

          {/* Reverse Mode Toggle */}
          <button
            type="button"
            onClick={onToggleReverseMode}
            aria-pressed={reverseMode}
            title="Mode Reverse : afficher les traductions en premier et retrouver le mot japonais (V)"
            className={`flex min-h-[40px] items-center justify-center gap-1.5 border px-2.5 text-xs font-medium transition-colors sm:min-h-[32px] ${
              reverseMode
                ? 'border-[#3794ff] bg-[#094771] text-white'
                : 'border-[#3e3e42] bg-[#2d2d30] text-[#cccccc] hover:bg-[#3e3e42]'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Reverse</span>
          </button>

          {/* Global Toggle: Coupled Furigana + Romaji (or Japanese words in Reverse mode) */}
          <button
            type="button"
            onClick={onToggleAllReadings}
            disabled={!reverseMode && !hasRevealableReadings}
            aria-pressed={allReadingsRevealed}
            title={
              reverseMode
                ? allReadingsRevealed
                  ? 'Masquer tous les mots japonais affichés'
                  : 'Révéler tous les mots japonais affichés'
                : hasRevealableReadings
                  ? allReadingsRevealed
                    ? 'Masquer furigana et romaji pour tous les mots affichés'
                    : 'Afficher furigana et romaji pour tous les mots affichés'
                  : 'Aucune lecture (furigana/romaji) disponible dans cette vue'
            }
            className={`flex min-h-[40px] items-center justify-center gap-1.5 border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[32px] ${
              allReadingsRevealed && (reverseMode || hasRevealableReadings)
                ? 'border-[#007acc] bg-[#094771] text-white'
                : 'border-[#3e3e42] bg-[#2d2d30] text-[#cccccc] hover:bg-[#3e3e42]'
            }`}
          >
            {allReadingsRevealed && (reverseMode || hasRevealableReadings) ? (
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

          {hasNonDefault && (
            <button
              type="button"
              onClick={onResetFilters}
              className="min-h-[40px] border border-[#3e3e42] bg-[#2d2d30] px-2.5 text-xs text-[#cccccc] hover:bg-[#3e3e42] sm:min-h-[32px]"
            >
              Réinitialiser
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
