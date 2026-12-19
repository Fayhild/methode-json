import { useState, type RefObject } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  BatchLimit,
  CategoryFilter,
  FilterState,
  ScriptFilter,
  SortOrder,
  StatusFilter,
} from '../types';
import type { CategoryFamilyGroup } from '../utils/categories';

interface FilterToolbarProps {
  filter: FilterState;
  displayedCount: number;
  totalMatchingBeforeBatch: number;
  totalInList: number;
  categoryFamilies: CategoryFamilyGroup[];
  hasRevealableReadings: boolean;
  allReadingsRevealed: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onUpdateFilter: (patch: Partial<FilterState>) => void;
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
  searchInputRef,
  onUpdateFilter,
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
    filter.category !== 'all' ||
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
              placeholder="Rechercher un mot, furigana ou romaji..."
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

          {/* Sort Order */}
          <label className="flex items-center gap-1.5 text-xs text-[#969696]">
            <span className="shrink-0">Tri :</span>
            <select
              value={filter.sort}
              disabled={filter.shuffle}
              onChange={(e) =>
                onUpdateFilter({ sort: e.target.value as SortOrder })
              }
              aria-label="Ordre de tri"
              className="min-h-[40px] w-full border border-[#3e3e42] bg-[#1e1e1e] px-2 py-1 text-xs text-[#e4e4e4] focus:border-[#007acc] focus:outline-none disabled:opacity-50 sm:min-h-[32px] md:w-auto"
            >
              <option value="original">Ordre d’origine</option>
              <option value="length_asc">Caractères (croissant)</option>
              <option value="length_desc">Caractères (décroissant)</option>
              <option value="stars_desc">Difficulté (* ↓)</option>
              <option value="stars_asc">Difficulté (* ↑)</option>
            </select>
          </label>

          {/* Script Filter */}
          <label className="flex items-center gap-1.5 text-xs text-[#969696]">
            <span className="shrink-0">Écriture :</span>
            <select
              value={filter.script}
              onChange={(e) =>
                onUpdateFilter({ script: e.target.value as ScriptFilter })
              }
              aria-label="Système d'écriture"
              className="min-h-[40px] w-full border border-[#3e3e42] bg-[#1e1e1e] px-2 py-1 text-xs text-[#e4e4e4] focus:border-[#007acc] focus:outline-none sm:min-h-[32px] md:w-auto"
            >
              <option value="all">Tous</option>
              <option value="kanji">Kanji pur</option>
              <option value="hiragana">Hiragana pur</option>
              <option value="katakana">Katakana pur</option>
              <option value="mixed">Mixte</option>
            </select>
          </label>

          {/* Status Filter */}
          <label className="flex items-center gap-1.5 text-xs text-[#969696]">
            <span className="shrink-0">Statut :</span>
            <select
              value={filter.status}
              onChange={(e) =>
                onUpdateFilter({ status: e.target.value as StatusFilter })
              }
              aria-label="Statut"
              className="min-h-[40px] w-full border border-[#3e3e42] bg-[#1e1e1e] px-2 py-1 text-xs text-[#e4e4e4] focus:border-[#007acc] focus:outline-none sm:min-h-[32px] md:w-auto"
            >
              <option value="all">Tous</option>
              <option value="unstarred">Sans étoile (0*)</option>
              <option value="hard">Difficiles (1* et +)</option>
              <option value="very_hard">Très difficiles (3* et +)</option>
              <option value="bookmarked">Marque-pages uniquement</option>
            </select>
          </label>

          {/* Category Family Filter */}
          {categoryFamilies.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-[#969696]">
              <span className="shrink-0">Catégorie :</span>
              <select
                value={filter.category}
                onChange={(e) =>
                  onUpdateFilter({ category: e.target.value as CategoryFilter })
                }
                aria-label="Catégorie"
                className="min-h-[40px] w-full border border-[#3e3e42] bg-[#1e1e1e] px-2 py-1 text-xs text-[#e4e4e4] focus:border-[#007acc] focus:outline-none sm:min-h-[32px] md:w-auto"
              >
                <option value="all">Toutes</option>
                {categoryFamilies.map((family) => {
                  if (family.id === 'uncategorized') {
                    return (
                      <option key={family.id} value={family.allValue}>
                        {family.label} ({family.count})
                      </option>
                    );
                  }
                  const hasSingleSameNameSub =
                    family.subcategories.length === 1 &&
                    family.subcategories[0]?.label.toLowerCase() ===
                      family.label.toLowerCase().replace(/s$/, '');
                  if (
                    family.subcategories.length === 0 ||
                    hasSingleSameNameSub
                  ) {
                    return (
                      <option key={family.id} value={family.allValue}>
                        {family.label} ({family.count})
                      </option>
                    );
                  }
                  return (
                    <optgroup key={family.id} label={family.label}>
                      <option value={family.allValue}>
                        {family.allLabel} ({family.count})
                      </option>
                      {family.subcategories.map((sub) => (
                        <option key={sub.value} value={sub.value}>
                          ↳ {sub.label} ({sub.count})
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </label>
          )}

          {/* Batch Selector */}
          <label className="flex items-center gap-1.5 text-xs text-[#969696]">
            <span className="shrink-0">Lot :</span>
            <select
              value={String(filter.batchLimit)}
              onChange={(e) => {
                const v = e.target.value;
                const batchLimit: BatchLimit =
                  v === 'all' ? 'all' : (Number(v) as 15 | 30 | 50);
                onUpdateFilter({ batchLimit, batchPage: 1 });
              }}
              aria-label="Taille du lot"
              className="min-h-[40px] w-full border border-[#3e3e42] bg-[#1e1e1e] px-2 py-1 text-xs text-[#e4e4e4] focus:border-[#007acc] focus:outline-none sm:min-h-[32px] md:w-auto"
            >
              <option value="all">Tout</option>
              <option value="15">15 mots</option>
              <option value="30">30 mots</option>
              <option value="50">50 mots</option>
            </select>
          </label>

          {/* Global Toggle: Coupled Furigana + Romaji */}
          <button
            type="button"
            onClick={onToggleAllReadings}
            disabled={!hasRevealableReadings}
            aria-pressed={allReadingsRevealed}
            title={
              hasRevealableReadings
                ? allReadingsRevealed
                  ? 'Masquer furigana et romaji pour tous les mots affichés'
                  : 'Afficher furigana et romaji pour tous les mots affichés'
                : 'Aucune lecture (furigana/romaji) disponible dans cette vue'
            }
            className={`flex min-h-[40px] items-center justify-center gap-1.5 border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[32px] ${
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
