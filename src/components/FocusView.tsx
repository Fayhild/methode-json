import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { DisplayedWord } from '../types';

interface FocusViewProps {
  items: DisplayedWord[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onOpenJisho: (baseWord: string, index: number) => void;
  onCopyAiPrompt: (baseWord: string, index: number) => void;
  onAdjustStars: (item: DisplayedWord, delta: 1 | -1, index: number) => void;
  onToggleBookmark: (baseWord: string, index: number) => void;
  onMarkKnown: (baseWord: string, index: number) => void;
}

export function FocusView({
  items,
  activeIndex,
  onSelectIndex,
  onOpenJisho,
  onCopyAiPrompt,
  onAdjustStars,
  onToggleBookmark,
  onMarkKnown,
}: FocusViewProps) {
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-[#858585]">
        Aucun mot ne correspond aux filtres actuels.
      </div>
    );
  }

  const safeIndex = Math.min(Math.max(0, activeIndex), items.length - 1);
  const item = items[safeIndex]!;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-190px)] max-w-2xl flex-col items-center justify-center px-4 py-8">
      <div className="w-full border border-[#3e3e42] bg-[#252526] p-6 shadow-xl sm:p-10">
        {/* Top Meta Bar */}
        <div className="mb-8 flex items-center justify-between text-xs text-[#858585]">
          <span className="font-mono-ui">
            {safeIndex + 1} / {items.length}
          </span>
          <div className="flex items-center gap-2">
            {item.isBookmarked && (
              <span className="inline-flex items-center gap-1 text-[#f5d061]">
                <Bookmark className="h-3.5 w-3.5 fill-current" />
                <span>Marqué</span>
              </span>
            )}
          </div>
        </div>

        {/* Word Display (Zero Spoiler) */}
        <div className="mb-10 flex justify-center">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onOpenJisho(item.base, safeIndex)}
            title="Copier le mot et ouvrir sur Jisho (Entrée / Espace)"
            className="font-jp break-all text-center text-5xl font-bold leading-snug tracking-wide text-[#f3f3f3] transition-colors hover:text-[#9cdcfe] focus:outline-none sm:text-7xl"
          >
            {item.base}
          </button>
        </div>

        {/* Difficulty Control */}
        <div className="mb-8 flex items-center justify-center gap-3">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onAdjustStars(item, -1, safeIndex)}
            disabled={item.stars === 0}
            aria-label="Retirer une étoile"
            className="flex min-h-[44px] min-w-[48px] items-center justify-center border border-[#3e3e42] bg-[#1e1e1e] text-[#cccccc] hover:bg-[#2d2d30] disabled:opacity-30"
          >
            <Minus className="h-4 w-4" />
          </button>

          <div className="font-mono-ui min-w-[96px] border border-[#3e3e42] bg-[#1e1e1e] px-3 py-2.5 text-center text-sm font-semibold text-[#f5d061]">
            {item.stars === 0 ? (
              <span className="text-[#6e6e6e]">0 *</span>
            ) : item.stars <= 6 ? (
              '*'.repeat(item.stars)
            ) : (
              `* × ${item.stars}`
            )}
          </div>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onAdjustStars(item, 1, safeIndex)}
            aria-label="Ajouter une étoile"
            className="flex min-h-[44px] min-w-[48px] items-center justify-center border border-[#3e3e42] bg-[#1e1e1e] text-[#cccccc] hover:bg-[#2d2d30]"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onOpenJisho(item.base, safeIndex)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#3e3e42] bg-[#1e1e1e] px-3 text-xs text-[#9cdcfe] hover:bg-[#2d2d30]"
          >
            <ExternalLink className="h-4 w-4" />
            <span>Jisho</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onCopyAiPrompt(item.base, safeIndex)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#3e3e42] bg-[#1e1e1e] px-3 text-xs text-[#c586c0] hover:bg-[#2d2d30]"
          >
            <Sparkles className="h-4 w-4" />
            <span>Prompt IA</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onToggleBookmark(item.base, safeIndex)}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 border px-3 text-xs ${
              item.isBookmarked
                ? 'border-[#cca700]/60 bg-[#3a3000]/60 text-[#f5d061]'
                : 'border-[#3e3e42] bg-[#1e1e1e] text-[#cccccc] hover:bg-[#2d2d30]'
            }`}
          >
            <Bookmark
              className={`h-4 w-4 ${item.isBookmarked ? 'fill-current' : ''}`}
            />
            <span>Marquer</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onMarkKnown(item.base, safeIndex)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#388a34]/60 bg-[#1d2e1d]/60 px-3 text-xs font-medium text-[#89d185] hover:bg-[#253b25]"
          >
            <Check className="h-4 w-4" />
            <span>Connu</span>
          </button>
        </div>

        {/* Prev / Next Navigation */}
        <div className="flex items-center justify-between gap-3 border-t border-[#3e3e42] pt-5">
          <button
            type="button"
            onClick={() => onSelectIndex(Math.max(0, safeIndex - 1))}
            disabled={safeIndex === 0}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border border-[#3e3e42] bg-[#2d2d30] px-4 text-xs font-medium text-[#e4e4e4] hover:bg-[#3e3e42] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Précédent</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onSelectIndex(Math.min(items.length - 1, safeIndex + 1))
            }
            disabled={safeIndex >= items.length - 1}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border border-[#3e3e42] bg-[#2d2d30] px-4 text-xs font-medium text-[#e4e4e4] hover:bg-[#3e3e42] disabled:opacity-40"
          >
            <span>Suivant</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
