
export type PropertyStatus = 'available' | 'sold' | 'reserved' | 'pending';

// ---------- Status filter options ----------
export const STATUS_OPTIONS = [
    { value: 'all', label: 'All' },
    { value: 'available', label: 'Available' },
    { value: 'sold', label: 'Sold' },
    { value: 'reserved', label: 'Reserved' },
    { value: 'pending', label: 'Pending' },
];