import React, { useState, useEffect, useCallback } from 'react';
import { ChevronDown, Check, Search, X, Loader2 } from 'lucide-react';

export interface AsyncSelectOption {
    value: string;
    label: string;
}

interface AsyncSelectProps {
    label?: string;
    error?: string;
    helperText?: string;
    value: string;
    onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
    placeholder?: string;
    icon?: React.ElementType;
    required?: boolean;
    disabled?: boolean;
    className?: string;
    id?: string;
    name?: string;
    loadOptions: (searchTerm: string) => Promise<AsyncSelectOption[]>;
    debounceDelay?: number;
    minSearchLength?: number;
    initialOptions?: AsyncSelectOption[];
}

export const AsyncSelect: React.FC<AsyncSelectProps> = ({
    label,
    error,
    helperText,
    value,
    onChange,
    placeholder = 'Search and select...',
    icon: Icon,
    required = false,
    disabled = false,
    className = '',
    id,
    name,
    loadOptions,
    debounceDelay = 300,
    minSearchLength = 2,
    initialOptions = [],
}) => {
    const inputId = id || name || 'async-select-field';

    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [options, setOptions] = useState<AsyncSelectOption[]>(initialOptions);
    const [loading, setLoading] = useState(false);

    // ✅ Derive selected label — no extra state, no effect
    const selectedLabel =
        options.find((opt) => opt.value === value)?.label ??
        initialOptions.find((opt) => opt.value === value)?.label ??
        '';

    // ✅ Fetch options (debounced externally via searchTerm effect)
    const fetchOptions = useCallback(
        async (search: string) => {
            if (search.length < minSearchLength) {
                setOptions(initialOptions);
                return;
            }

            setLoading(true);
            try {
                const results = await loadOptions(search);
                setOptions(results);
            } catch (err) {
                console.error('Error loading options:', err);
                setOptions([]);
            } finally {
                setLoading(false);
            }
        },
        [loadOptions, initialOptions, minSearchLength]
    );

    // ✅ Debounce the search term
    useEffect(() => {
        const timer = setTimeout(() => {
            fetchOptions(searchTerm);
        }, debounceDelay);

        return () => clearTimeout(timer);
    }, [searchTerm, fetchOptions, debounceDelay]);

    // ✅ Helpers to emit change events
    const emitChange = (newValue: string) => {
        const syntheticEvent = {
            target: { value: newValue, name: name || '', id: inputId },
        } as React.ChangeEvent<HTMLSelectElement>;
        onChange(syntheticEvent);
    };

    const handleSelect = (option: AsyncSelectOption) => {
        emitChange(option.value);
        setSearchTerm('');
        setIsOpen(false);
    };

    const handleClear = (e: React.MouseEvent) => {
        e.stopPropagation();
        emitChange('');
        setSearchTerm('');
    };

    const validationError =
        error || (required && !value ? 'This field is required' : '');

    return (
        <div className="space-y-1.5">
            {/* Label */}
            {label && (
                <label
                    htmlFor={inputId}
                    className="block text-sm font-medium text-foreground mb-1"
                >
                    {label}
                    {required && (
                        <span className="text-danger ml-1">*</span>
                    )}
                </label>
            )}

            <div className="relative">
                {/* Icon */}
                {Icon && (
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none z-10">
                        <Icon className="w-5 h-5 text-muted-foreground" />
                    </div>
                )}

                {/* Trigger Button */}
                <button
                    type="button"
                    id={inputId}
                    onClick={() => setIsOpen((o) => !o)}
                    disabled={disabled}
                    className={`
                        w-full
                        ${Icon ? 'pl-10' : 'px-4'}
                        pr-10 py-3
                        bg-input
                        border-2
                        ${validationError
                            ? 'border-danger'
                            : 'border-border'
                        }
                        rounded-xl
                        focus:ring-2 focus:ring-ring focus:border-primary
                        outline-none transition
                        text-left
                        text-foreground
                        disabled:opacity-50 disabled:cursor-not-allowed
                        flex items-center justify-between
                        ${className}
                    `}
                    aria-invalid={!!validationError}
                    aria-haspopup="listbox"
                    aria-expanded={isOpen}
                >
                    <span
                        className={
                            selectedLabel
                                ? 'text-foreground'
                                : 'text-muted-foreground'
                        }
                    >
                        {selectedLabel || placeholder}
                    </span>

                    {value && (
                        <span
                            role="button"
                            tabIndex={-1}
                            onClick={handleClear}
                            className="p-0.5 hover:bg-muted rounded-full transition"
                            aria-label="Clear selection"
                        >
                            <X className="w-4 h-4 text-muted-foreground" />
                        </span>
                    )}

                    <ChevronDown
                        className={`w-5 h-5 text-muted-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''
                            }`}
                    />
                </button>

                {/* Dropdown */}
                {isOpen && !disabled && (
                    <div className="absolute z-50 w-full mt-2 bg-card border border-border rounded-xl shadow-lg overflow-hidden">
                        {/* Search Input */}
                        <div className="p-2 border-b border-border">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                <input
                                    type="text"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder="Search..."
                                    className="w-full pl-9 pr-3 py-1.5 bg-muted border border-border rounded-lg text-sm text-foreground focus:ring-2 focus:ring-ring focus:border-primary outline-none transition"
                                    autoFocus
                                />
                            </div>
                        </div>

                        {/* Options List */}
                        <div className="max-h-60 overflow-y-auto" role="listbox">
                            {loading ? (
                                <div className="flex items-center justify-center p-4">
                                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                                    <span className="ml-2 text-sm text-muted-foreground">
                                        Loading...
                                    </span>
                                </div>
                            ) : options.length === 0 ? (
                                <div className="p-4 text-sm text-muted-foreground text-center">
                                    No options found
                                </div>
                            ) : (
                                options.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        role="option"
                                        aria-selected={value === option.value}
                                        onClick={() => handleSelect(option)}
                                        className={`
                                            w-full px-4 py-2 text-sm text-left
                                            hover:bg-muted transition
                                            flex items-center justify-between
                                            ${value === option.value
                                                ? 'bg-primary/10'
                                                : ''
                                            }
                                        `}
                                    >
                                        <span className="text-foreground">
                                            {option.label}
                                        </span>
                                        {value === option.value && (
                                            <Check className="w-4 h-4 text-primary" />
                                        )}
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Error Message */}
            {validationError && (
                <p
                    id={`${inputId}-error`}
                    className="text-sm text-danger"
                >
                    {validationError}
                </p>
            )}

            {/* Helper Text */}
            {helperText && !validationError && (
                <p
                    id={`${inputId}-helper`}
                    className="text-sm text-muted-foreground"
                >
                    {helperText}
                </p>
            )}
        </div>
    );
};

AsyncSelect.displayName = 'AsyncSelect';