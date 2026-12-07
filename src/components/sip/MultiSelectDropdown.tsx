import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface MultiSelectOption {
  value: string;
  label: string;
}

interface MultiSelectDropdownProps {
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  allLabel: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  accentColor?: 'slate' | 'blue' | 'emerald' | 'indigo' | 'amber' | 'purple';
  buttonClassName?: string;
  menuWidthClass?: string;
  title?: string;
}

const ACCENT_STYLES: Record<NonNullable<MultiSelectDropdownProps['accentColor']>, { active: string; badge: string; check: string }> = {
  slate: {
    active: 'bg-blue-50 border-blue-400 text-blue-900',
    badge: 'bg-blue-600 text-white',
    check: 'bg-blue-600 border-blue-600 text-white',
  },
  blue: {
    active: 'bg-blue-50 border-blue-400 text-blue-900',
    badge: 'bg-blue-600 text-white',
    check: 'bg-blue-600 border-blue-600 text-white',
  },
  emerald: {
    active: 'bg-emerald-50 border-emerald-400 text-emerald-900',
    badge: 'bg-emerald-600 text-white',
    check: 'bg-emerald-600 border-emerald-600 text-white',
  },
  indigo: {
    active: 'bg-indigo-50 border-indigo-400 text-indigo-900',
    badge: 'bg-indigo-600 text-white',
    check: 'bg-indigo-600 border-indigo-600 text-white',
  },
  amber: {
    active: 'bg-amber-50 border-amber-400 text-amber-900',
    badge: 'bg-amber-600 text-white',
    check: 'bg-amber-600 border-amber-600 text-white',
  },
  purple: {
    active: 'bg-purple-100 border-purple-400 text-purple-950',
    badge: 'bg-purple-600 text-white',
    check: 'bg-purple-600 border-purple-600 text-white',
  },
};

export const MultiSelectDropdown: React.FC<MultiSelectDropdownProps> = ({
  options,
  selected,
  onChange,
  allLabel,
  searchable,
  searchPlaceholder = 'Buscar...',
  accentColor = 'blue',
  buttonClassName = '',
  menuWidthClass = 'min-w-[230px] max-w-[320px]',
  title,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showSearch = searchable ?? options.length >= 10;
  const styles = ACCENT_STYLES[accentColor] || ACCENT_STYLES.blue;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (open && showSearch) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else if (!open) {
      setQuery('');
    }
  }, [open, showSearch]);

  const optionLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of options) {
      map.set(opt.value, opt.label);
    }
    return map;
  }, [options]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q)
    );
  }, [options, query]);

  const toggleValue = (val: string) => {
    if (selected.includes(val)) {
      onChange(selected.filter((v) => v !== val));
    } else {
      onChange([...selected, val]);
    }
  };

  const selectedLabels = selected.map((v) => optionLabelMap.get(v) || v);
  const displayText =
    selected.length === 0
      ? allLabel
      : selected.length === 1
      ? selectedLabels[0]
      : `${selected.length} selec.`;

  const tooltipText =
    selected.length > 0
      ? `${title ? title + ': ' : ''}${selectedLabels.join(', ')}`
      : title || allLabel;

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={tooltipText}
        className={`flex items-center justify-between gap-1.5 border rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer select-none ${
          selected.length > 0
            ? styles.active
            : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
        } ${buttonClassName}`}
      >
        <span className="truncate max-w-[175px] text-left">{displayText}</span>
        <span className="flex items-center gap-1 flex-shrink-0">
          {selected.length > 1 && (
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${styles.badge}`}>
              {selected.length}
            </span>
          )}
          {selected.length > 0 && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              title="Limpiar selección"
              className="p-0.5 rounded hover:bg-black/10 text-current opacity-70 hover:opacity-100"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>

      {open && (
        <div
          className={`absolute left-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden ${menuWidthClass}`}
        >
          {showSearch && (
            <div className="p-2 border-b border-slate-100 bg-slate-50/70">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full bg-white border border-slate-300 rounded-lg pl-7 pr-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          )}

          <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => onChange([])}
              className={`font-semibold cursor-pointer ${
                selected.length === 0 ? 'text-blue-700 font-bold' : 'text-slate-600 hover:text-blue-700'
              }`}
            >
              Todos / Limpiar
            </button>
            {filteredOptions.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const visibleVals = filteredOptions.map((o) => o.value);
                  const merged = Array.from(new Set([...selected, ...visibleVals]));
                  onChange(merged);
                }}
                className="text-slate-500 hover:text-blue-700 font-semibold cursor-pointer"
              >
                + Marcar visibles
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-400 text-center">Sin coincidencias</div>
            ) : (
              filteredOptions.map((opt) => {
                const isChecked = selected.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleValue(opt.value)}
                    className={`w-full px-2.5 py-1.5 text-left text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                      isChecked
                        ? 'bg-blue-50/70 text-slate-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                        isChecked ? styles.check : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MultiSelectDropdown;
