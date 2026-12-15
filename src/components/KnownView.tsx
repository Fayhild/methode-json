import { useMemo, useState } from 'react';
import { ExternalLink, RotateCcw, Search, X } from 'lucide-react';

interface KnownViewProps {
  knownWords: string[];
  onRestore: (word: string) => void;
  onOpenJisho: (word: string) => void;
}

export function KnownView({
  knownWords,
  onRestore,
  onOpenJisho,
}: KnownViewProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return knownWords;
    return knownWords.filter((w) => w.toLowerCase().includes(q));
  }, [knownWords, search]);

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 pb-20 sm:px-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-[#3e3e42] bg-[#252526] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#e4e4e4]">
            Mots acquis (work/known.json)
          </h2>
          <p className="text-xs text-[#89d185]">
            {knownWords.length} mot{knownWords.length > 1 ? 's' : ''} maîtrisé
            {knownWords.length > 1 ? 's' : ''}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#858585]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer les mots connus..."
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
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-[#858585]">
          {knownWords.length === 0
            ? 'Aucun mot dans known.json pour le moment.'
            : 'Aucun mot connu ne correspond à cette recherche.'}
        </div>
      ) : (
        <div className="divide-y divide-[#2a2d2e] border border-[#3e3e42]">
          {filtered.map((word, idx) => (
            <div
              key={`${word}-${idx}`}
              className="flex items-center justify-between gap-3 bg-[#1e1e1e] px-3 py-2.5 hover:bg-[#2a2d2e]/60 sm:px-4"
            >
              <button
                type="button"
                onClick={() => onOpenJisho(word)}
                title="Copier + ouvrir sur Jisho"
                className="font-jp min-h-[44px] truncate text-left text-xl font-medium text-[#e4e4e4] hover:text-[#9cdcfe] sm:min-h-[36px] sm:text-2xl"
              >
                {word}
              </button>

              <div className="flex shrink-0 items-center gap-1.5">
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
                  onClick={() => onRestore(word)}
                  className="flex min-h-[44px] items-center gap-1.5 border border-[#3e3e42] bg-[#252526] px-3 text-xs text-[#cccccc] hover:border-[#007acc] hover:bg-[#094771] hover:text-white sm:min-h-[34px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restaurer</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
