import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  rangeStart: number;
  itemsOnPage: number;
  totalItems: number;
  onChangePage: (page: number) => void;
}

export function PaginationBar({
  currentPage,
  totalPages,
  rangeStart,
  itemsOnPage,
  totalItems,
  onChangePage,
}: PaginationBarProps) {
  if (totalPages <= 1) return null;

  const startNum = totalItems === 0 ? 0 : rangeStart + 1;
  const endNum = rangeStart + itemsOnPage;

  return (
    <nav
      aria-label="Pagination des lots"
      className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-[#3e3e42] bg-[#252526]/90 px-3 py-2.5 sm:px-4"
    >
      <span className="font-mono-ui text-xs text-[#969696]">
        Lot {startNum}–{endNum} sur {totalItems}
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChangePage(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          aria-label="Page précédente"
          className="flex min-h-[40px] items-center gap-1 border border-[#3e3e42] bg-[#2d2d30] px-3 text-xs font-medium text-[#e4e4e4] hover:bg-[#3e3e42] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[32px]"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Précédent</span>
        </button>

        <span className="font-mono-ui min-w-[78px] text-center text-xs text-[#cccccc]">
          Page {currentPage} / {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onChangePage(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          aria-label="Page suivante"
          className="flex min-h-[40px] items-center gap-1 border border-[#3e3e42] bg-[#2d2d30] px-3 text-xs font-medium text-[#e4e4e4] hover:bg-[#3e3e42] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[32px]"
        >
          <span>Suivant</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}
