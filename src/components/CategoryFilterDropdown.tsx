import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import {
  getFamilyCheckState,
  isSingleLeafFamily,
  toggleFamilySelection,
  toggleSubcategorySelection,
  type CategoryFamilyGroup,
} from '../utils/categories';

interface CategoryFilterDropdownProps {
  categoryFamilies: CategoryFamilyGroup[];
  selected: string[];
  onChange: (nextSelected: string[]) => void;
}

interface IndeterminateCheckboxProps {
  checked: boolean;
  indeterminate: boolean;
  ariaLabel: string;
  onChange: () => void;
}

function IndeterminateCheckbox({
  checked,
  indeterminate,
  ariaLabel,
  onChange,
}: IndeterminateCheckboxProps) {
  const ref = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      aria-label={ariaLabel}
      onChange={onChange}
      className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#007acc]"
    />
  );
}

export function CategoryFilterDropdown({
  categoryFamilies,
  selected,
  onChange,
}: CategoryFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [collapsedFamilies, setCollapsedFamilies] = useState<Set<string>>(
    () => new Set(),
  );
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const summaryLabel = useMemo(() => {
    if (selected.length === 0) return 'Toutes';

    const labels: string[] = [];
    const consumed = new Set<string>();

    for (const family of categoryFamilies) {
      const state = getFamilyCheckState(family, selected);
      if (state === 'all') {
        labels.push(family.label);
        consumed.add(family.allValue);
        for (const sub of family.subcategories) consumed.add(sub.value);
      } else if (state === 'some') {
        for (const sub of family.subcategories) {
          if (selected.includes(sub.value)) {
            labels.push(sub.label);
            consumed.add(sub.value);
          }
        }
      }
    }

    if (labels.length === 0) {
      return `${selected.length} sélection${selected.length > 1 ? 's' : ''}`;
    }
    if (labels.length === 1) return labels[0]!;
    if (labels.length === 2) return `${labels[0]}, ${labels[1]}`;
    return `${labels[0]} +${labels.length - 1}`;
  }, [categoryFamilies, selected]);

  const toggleCollapse = (familyId: string) => {
    setCollapsedFamilies((prev) => {
      const next = new Set(prev);
      if (next.has(familyId)) {
        next.delete(familyId);
      } else {
        next.add(familyId);
      }
      return next;
    });
  };

  if (categoryFamilies.length === 0) return null;

  return (
    <div ref={rootRef} className="relative w-full md:w-auto">
      <button
        type="button"
        aria-label="Catégorie"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex min-h-[40px] w-full items-center justify-between gap-2 border px-2.5 py-1 text-left text-xs transition-colors focus:border-[#007acc] focus:outline-none sm:min-h-[32px] md:w-auto md:max-w-[220px] ${
          selected.length > 0
            ? 'border-[#007acc] bg-[#094771]/70 text-white'
            : 'border-[#3e3e42] bg-[#1e1e1e] text-[#e4e4e4] hover:border-[#555555]'
        }`}
      >
        <span className="truncate">{summaryLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#858585] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Filtres de catégories hiérarchiques"
          className="absolute left-0 z-40 mt-1 w-72 max-w-[calc(100vw-2rem)] border border-[#3e3e42] bg-[#252526] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#3e3e42] px-3 py-2 text-[11px] text-[#969696]">
            <span>
              {selected.length === 0
                ? 'Toutes les catégories'
                : `${selected.length} filtre${selected.length > 1 ? 's' : ''} actif${selected.length > 1 ? 's' : ''}`}
            </span>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="inline-flex items-center gap-1 text-[#9cdcfe] hover:text-white"
              >
                <X className="h-3 w-3" />
                <span>Effacer</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto py-1">
            {categoryFamilies.map((family) => {
              const singleLeaf = isSingleLeafFamily(family);
              const checkState = getFamilyCheckState(family, selected);
              const isCollapsed = collapsedFamilies.has(family.id);

              if (singleLeaf) {
                return (
                  <label
                    key={family.id}
                    className="flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-xs text-[#e4e4e4] hover:bg-[#2a2d2e]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <IndeterminateCheckbox
                        checked={checkState === 'all'}
                        indeterminate={false}
                        ariaLabel={family.label}
                        onChange={() =>
                          onChange(toggleFamilySelection(family, selected))
                        }
                      />
                      <span className="truncate font-medium">{family.label}</span>
                    </span>
                    <span className="font-mono-ui shrink-0 text-[11px] text-[#858585]">
                      {family.count}
                    </span>
                  </label>
                );
              }

              return (
                <div key={family.id} className="border-b border-[#2d2d30]/60 last:border-b-0">
                  <div className="flex items-center gap-1 px-1.5 py-1 hover:bg-[#2a2d2e]">
                    <button
                      type="button"
                      onClick={() => toggleCollapse(family.id)}
                      aria-expanded={!isCollapsed}
                      aria-label={
                        isCollapsed
                          ? `Déplier ${family.label}`
                          : `Replier ${family.label}`
                      }
                      className="flex h-6 w-6 shrink-0 items-center justify-center text-[#858585] hover:text-[#e4e4e4]"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <label className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 pr-1.5 text-xs text-[#e4e4e4]">
                      <span className="flex min-w-0 items-center gap-2">
                        <IndeterminateCheckbox
                          checked={checkState === 'all'}
                          indeterminate={checkState === 'some'}
                          ariaLabel={family.label}
                          onChange={() =>
                            onChange(toggleFamilySelection(family, selected))
                          }
                        />
                        <span className="truncate font-medium">{family.label}</span>
                      </span>
                      <span className="font-mono-ui shrink-0 text-[11px] text-[#858585]">
                        {family.count}
                      </span>
                    </label>
                  </div>

                  {!isCollapsed && (
                    <div className="space-y-0.5 pb-1 pl-9 pr-3">
                      {family.subcategories.map((sub) => {
                        const isChecked =
                          selected.includes(family.allValue) ||
                          selected.includes(sub.value);
                        return (
                          <label
                            key={sub.value}
                            className="flex cursor-pointer items-center justify-between gap-2 rounded-none py-1 text-xs text-[#cccccc] hover:bg-[#2a2d2e] hover:text-white"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <IndeterminateCheckbox
                                checked={isChecked}
                                indeterminate={false}
                                ariaLabel={sub.label}
                                onChange={() =>
                                  onChange(
                                    toggleSubcategorySelection(
                                      family,
                                      sub.value,
                                      selected,
                                    ),
                                  )
                                }
                              />
                              <span className="truncate">{sub.label}</span>
                            </span>
                            <span className="font-mono-ui shrink-0 text-[11px] text-[#858585]">
                              {sub.count}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
