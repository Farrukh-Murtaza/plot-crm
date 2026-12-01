// Helper functions
export const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-PK', {
        style: 'currency',
        currency: 'PKR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(amount);
};

export const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-PK', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    });
};
/** Suggested receipt number, e.g. "R-261201-4821". The server rejects duplicates. */
export const newReceiptNo = (prefix = 'R') => {
    const d = new Date();
    const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `${prefix || 'R'}-${ymd}-${Math.floor(1000 + Math.random() * 9000)}`;
};

/** Today as YYYY-MM-DD in the user's own time zone (toISOString would use UTC). */
export const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
