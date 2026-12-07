import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export default function CustomSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  searchable = false,
  searchPlaceholder = 'Search...',
  emptyText = 'No matching options',
  ariaLabel,
  className = '',
  buttonClassName = '',
  size = 'md',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef(null);
  const searchInputRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string'
          ? { value: opt, label: opt, searchText: opt.toLowerCase() }
          : {
              value: opt.value,
              label: opt.label ?? String(opt.value),
              searchText: `${opt.label ?? ''} ${opt.value ?? ''} ${opt.searchText ?? ''}`.toLowerCase(),
            }
      ),
    [options]
  );

  const selectedOption = normalizedOptions.find((o) => o.value === value);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((o) => o.searchText.includes(q));
  }, [normalizedOptions, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    if (searchable) {
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [open, searchable]);

  const paddingClass = size === 'sm' ? 'px-sm py-xs text-label-md' : 'px-md py-sm text-body-sm';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`w-full ${paddingClass} rounded-sm border bg-background text-on-surface flex items-center justify-between gap-sm text-left transition-colors duration-state-change focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60 ${
          open ? 'border-primary bg-surface ring-1 ring-primary' : 'border-border hover:border-border-strong'
        } ${buttonClassName}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          className={`w-4 h-4 text-on-surface-muted shrink-0 transition-transform duration-state-change ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-xs min-w-[180px] bg-surface border border-border rounded-sm shadow-lg z-50 overflow-hidden"
        >
          {searchable && (
            <div className="p-xs border-b border-border bg-background">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-on-surface-muted absolute left-sm pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full pl-xl pr-sm py-xs rounded-xs border border-border bg-surface text-body-sm text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>
          )}
          <div className="max-h-60 overflow-y-auto py-xs">
            {filteredOptions.length === 0 ? (
              <div className="px-md py-sm text-body-sm text-on-surface-muted text-center">
                {emptyText}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full px-md py-sm text-left text-body-sm flex items-center justify-between gap-sm transition-colors duration-state-change ${
                      isSelected
                        ? 'bg-primary-soft text-on-primary-soft font-medium'
                        : 'text-on-surface hover:bg-surface-muted'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
