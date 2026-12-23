import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface DarkSelectOption<T extends string> {
  value: T;
  label: string;
}

interface DarkSelectProps<T extends string> {
  value: T;
  options: Array<DarkSelectOption<T>>;
  ariaLabel: string;
  disabled?: boolean;
  onChange: (value: T) => void;
}

export function DarkSelect<T extends string>({
  value,
  options,
  ariaLabel,
  disabled = false,
  onChange,
}: DarkSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const selectedOption = options[selectedIndex];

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

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      if (!prev) setHighlightedIndex(selectedIndex);
      return !prev;
    });
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setHighlightedIndex(selectedIndex);
        setOpen(true);
      } else {
        setHighlightedIndex((prev) => Math.min(options.length - 1, prev + 1));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setHighlightedIndex(selectedIndex);
        setOpen(true);
      } else {
        setHighlightedIndex((prev) => Math.max(0, prev - 1));
      }
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      e.stopPropagation();
      const opt = options[highlightedIndex];
      if (opt) onChange(opt.value);
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative w-full md:w-auto">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={handleToggle}
        onKeyDown={handleTriggerKeyDown}
        className="flex min-h-[40px] w-full items-center justify-between gap-2 border border-[#3e3e42] bg-[#1e1e1e] px-2.5 py-1 text-left text-xs text-[#e4e4e4] transition-colors hover:border-[#555555] focus:border-[#007acc] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[32px] md:w-auto"
      >
        <span className="truncate">{selectedOption?.label ?? ''}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#858585] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 z-40 mt-1 max-h-64 min-w-full overflow-y-auto border border-[#3e3e42] bg-[#252526] py-1 shadow-2xl sm:min-w-[180px]"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightedIndex;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex cursor-pointer items-center justify-between gap-3 px-2.5 py-1.5 text-xs transition-colors ${
                  isSelected
                    ? 'bg-[#094771] text-white'
                    : isHighlighted
                      ? 'bg-[#2a2d2e] text-[#f0f0f0]'
                      : 'text-[#cccccc]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#9cdcfe]" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
