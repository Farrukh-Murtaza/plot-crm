import type React from 'react';
import { Select, type SelectOption } from './Select';

export type AsyncSelectOption = SelectOption;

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

/** A dropdown that searches the server as you type: the same look and keys as every other Select. */
export const AsyncSelect = ({ placeholder = 'Search and select...', ...props }: AsyncSelectProps) => (
    <Select placeholder={placeholder} {...props} />
);
