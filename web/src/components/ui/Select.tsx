import React, { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

interface SelectOption {
    value: string;
    label: string;
}

interface SelectProps {
    label?: string;
    error?: string;
    helperText?: string;
    options: readonly SelectOption[];
    value: string;
    /** Called like a native select's change: e.target.value / e.target.name. */
    onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
    /** Text shown when nothing is chosen; also listed first so the choice can be cleared. "" = no empty choice. */
    placeholder?: string;
    icon?: React.ElementType;
    required?: boolean;
    disabled?: boolean;
    className?: string;
    /** For tight grid cells: no "selected" tick, and the text stops before the arrow. */
    compact?: boolean;
    id?: string;
    name?: string;
    'aria-label'?: string;
}

/** Lists this long or longer get a search box at the top. */
const SEARCH_FROM = 7;

const matches = (label: string, query: string) => {
    const text = label.toLowerCase();
    return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => text.includes(w));
};

/** The label with the searched words in bold. */
const Highlight = ({ text, query }: { text: string; query: string }) => {
    const words = query.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!words.length) return <>{text}</>;
    const parts = text.split(new RegExp(`(${words.join('|')})`, 'gi'));
    return <>{parts.map((p, i) => (i % 2 ? <mark key={i} className="bg-transparent font-semibold text-primary">{p}</mark> : p))}</>;
};

/**
 * A dropdown you can type into: click (or just start typing) to open, type to
 * narrow the list, arrows + Enter to choose, Esc to close. Same props as the
 * old native select, so the forms using it don't change.
 */
export const Select = forwardRef<HTMLButtonElement, SelectProps>(({
    label,
    error,
    helperText,
    options,
    value,
    onChange,
    placeholder = 'Select an option',
    icon: Icon,
    required = false,
    disabled = false,
    className = '',
    compact = false,
    id,
    name,
    'aria-label': ariaLabel,
}, ref) => {
    // Unique per field: a shared fallback id would point every label at the first field on the page.
    const autoId = useId();
    const inputId = id || name || autoId;
    const listId = `${inputId}-list`;

    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const popRef = useRef<HTMLDivElement>(null);

    const setTrigger = useCallback((el: HTMLButtonElement | null) => {
        triggerRef.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
    }, [ref]);

    const all = useMemo(
        () => (placeholder ? [{ value: '', label: placeholder }, ...options] : [...options]),
        [options, placeholder],
    );
    const shown = useMemo(() => (query ? all.filter((o) => o.value !== '' && matches(o.label, query)) : all), [all, query]);
    const selected = options.find((o) => o.value === value);
    const searchable = options.length >= SEARCH_FROM;

    const displayError = error || (required && !value ? 'This field is required' : '');

    // The list is drawn on <body> (so modals and scrolling tables don't clip it), placed under the field.
    const place = useCallback(() => {
        const r = triggerRef.current?.getBoundingClientRect();
        if (!r) return;
        const below = window.innerHeight - r.bottom - 8;
        const above = r.top - 8;
        const width = Math.min(Math.max(r.width, compact ? 260 : 0), window.innerWidth - 16);
        const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
        // Open upwards only when there is clearly more room above.
        if (below < 240 && above > below) setPos({ left, width, bottom: window.innerHeight - r.top + 4, maxHeight: Math.min(above, 360) });
        else setPos({ left, width, top: r.bottom + 4, maxHeight: Math.min(below, 360) });
    }, [compact]);

    const openList = (typed = '') => {
        if (disabled) return;
        setQuery(typed);
        const i = all.findIndex((o) => o.value === value);
        setActive(typed ? 0 : Math.max(i, 0));
        place();
        setOpen(true);
    };

    const close = useCallback((focusTrigger = true) => {
        setOpen(false);
        setQuery('');
        if (focusTrigger) triggerRef.current?.focus();
    }, []);

    const choose = (opt: SelectOption) => {
        close();
        if (opt.value === value) return;
        const target = { value: opt.value, name: name ?? '', type: 'select-one', id: inputId } as unknown as HTMLSelectElement;
        onChange({ target, currentTarget: target } as React.ChangeEvent<HTMLSelectElement>);
    };

    // Follow the field while the page or a modal scrolls; close on a click outside.
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            const t = e.target as Node;
            if (!popRef.current?.contains(t) && !triggerRef.current?.contains(t)) close(false);
        };
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        document.addEventListener('mousedown', onDown);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
            document.removeEventListener('mousedown', onDown);
        };
    }, [open, place, close]);

    useLayoutEffect(() => {
        if (open) (searchable ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
    }, [open, searchable]);

    // Keep the highlighted option in view.
    useEffect(() => {
        if (open) listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [active, open]);

    const onListKey = (e: React.KeyboardEvent) => {
        const last = shown.length - 1;
        if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, last)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
        else if (e.key === 'PageDown') { e.preventDefault(); setActive((a) => Math.min(a + 8, last)); }
        else if (e.key === 'PageUp') { e.preventDefault(); setActive((a) => Math.max(a - 8, 0)); }
        else if (e.key === 'Enter') { e.preventDefault(); const o = shown[active]; if (o) choose(o); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
        else if (e.key === 'Tab') close(false);
        else if (!searchable && (e.key === 'Home' || e.key === 'End')) { e.preventDefault(); setActive(e.key === 'Home' ? 0 : last); }
        else if (!searchable && e.key.length === 1 && /\S/.test(e.key)) {
            // Short lists: jump to the next option starting with the typed letter.
            const k = e.key.toLowerCase();
            for (let step = 1; step <= shown.length; step++) {
                const i = (active + step) % shown.length;
                if (shown[i]!.label.toLowerCase().startsWith(k)) { setActive(i); break; }
            }
        }
    };

    const onTriggerKey = (e: React.KeyboardEvent) => {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openList(); }
        else if (searchable && e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
            // Start typing on a closed field: open it already searching for that letter.
            e.preventDefault();
            openList(e.key);
        }
    };

    const popup = open && pos && createPortal(
        <div
            ref={popRef}
            style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
            className={`z-[70] flex overflow-hidden rounded-xl border border-border bg-surface shadow-xl ${pos.bottom != null ? 'flex-col-reverse' : 'flex-col'}`}
            onKeyDown={onListKey}
        >
            {searchable && (
                <div className={`relative shrink-0 p-2 ${pos.bottom != null ? 'border-t' : 'border-b'} border-border`}>
                    <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                        ref={searchRef}
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
                        placeholder="Type to search…"
                        aria-label="Search options"
                        aria-controls={listId}
                        aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
                        className="w-full rounded-lg bg-input py-2 pl-8 pr-3 text-base text-foreground outline-none focus:ring-2 focus:ring-ring sm:text-sm"
                        autoComplete="off"
                        spellCheck={false}
                    />
                </div>
            )}
            <ul
                ref={listRef}
                id={listId}
                role="listbox"
                tabIndex={-1}
                aria-label={label ?? ariaLabel}
                aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
                className="min-h-0 flex-1 overflow-y-auto p-1 outline-none"
            >
                {shown.map((o, i) => {
                    const isSel = o.value === value && o.value !== '';
                    return (
                        <li
                            key={o.value || '__empty'}
                            id={`${listId}-${i}`}
                            data-i={i}
                            role="option"
                            aria-selected={isSel}
                            onMouseMove={() => active !== i && setActive(i)}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => choose(o)}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm
                                ${i === active ? 'bg-muted' : ''}
                                ${isSel ? 'font-medium text-primary' : o.value === '' ? 'text-muted-foreground' : 'text-foreground'}`}
                        >
                            <span className="min-w-0 flex-1 break-words"><Highlight text={o.label} query={query} /></span>
                            {isSel && <Check className="size-4 shrink-0 text-primary" />}
                        </li>
                    );
                })}
                {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No match for “{query}”</li>}
            </ul>
        </div>,
        document.body,
    );

    return (
        <div className="space-y-1.5">
            {label && (
                <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-foreground">
                    {label}
                    {required && <span className="ml-1 text-red-500 dark:text-red-400">*</span>}
                </label>
            )}

            <div className="relative">
                {Icon && (
                    <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3">
                        <Icon className="h-5 w-5 text-gray-400 dark:text-neutral-500" />
                    </div>
                )}

                <button
                    ref={setTrigger}
                    id={inputId}
                    type="button"
                    role="combobox"
                    aria-haspopup="listbox"
                    aria-expanded={open}
                    aria-controls={open ? listId : undefined}
                    aria-label={label ? undefined : ariaLabel}
                    aria-invalid={!!displayError}
                    aria-describedby={displayError ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined}
                    disabled={disabled}
                    onClick={() => (open ? close() : openList())}
                    onKeyDown={onTriggerKey}
                    className={`
                        flex w-full items-center rounded-xl border-2 bg-input py-2 text-left outline-none transition
                        ${displayError ? 'border-danger' : open ? 'border-primary ring-2 ring-ring' : 'border-border'}
                        focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring
                        disabled:cursor-not-allowed disabled:opacity-60
                        ${Icon ? 'pl-10 pr-10' : compact ? 'pl-2 pr-8' : 'pl-3 pr-14'}
                        ${className}
                    `}
                >
                    <span className={`block min-w-0 flex-1 truncate ${selected ? 'text-foreground' : 'text-muted-foreground'}`}>
                        {selected?.label ?? (placeholder || ' ')}
                    </span>
                </button>

                {/* Lets the browser's own "please fill in this field" check still stop the form. */}
                {required && (
                    <input
                        tabIndex={-1}
                        aria-hidden
                        required
                        value={value}
                        onChange={() => {}}
                        onFocus={() => triggerRef.current?.focus()}
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
                    />
                )}

                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
                    <ChevronDown className={`h-5 w-5 text-gray-400 transition-transform duration-200 dark:text-neutral-500 ${open ? 'rotate-180' : ''}`} />
                </div>

                {selected && !compact && (
                    <div className="pointer-events-none absolute inset-y-0 right-8 flex items-center pr-2">
                        <Check className="h-4 w-4 text-primary" />
                    </div>
                )}
            </div>

            {displayError && (
                <p id={`${inputId}-error`} className="text-sm text-red-500 dark:text-red-400">
                    {displayError}
                </p>
            )}

            {helperText && !displayError && (
                <p id={`${inputId}-helper`} className="text-sm text-gray-500 dark:text-neutral-400">
                    {helperText}
                </p>
            )}

            {popup}
        </div>
    );
});

Select.displayName = 'Select';
