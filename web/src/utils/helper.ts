// Helper functions
export const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-PK', {
        style: 'currency',
        currency: 'PKR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(amount);
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * "01 Dec 2026" everywhere in the app. A plain date ("2026-12-01") or a DATE
 * column from the API (UTC midnight) keeps its calendar day in any time zone;
 * other timestamps show the local day.
 */
export const formatDate = (date: string | Date | null | undefined): string => {
    if (!date) return '—';
    if (typeof date === 'string') {
        const plain = date.match(/^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z)?$/);
        if (plain) return `${plain[3]} ${MONTHS[Number(plain[2]) - 1]} ${plain[1]}`;
    }
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return String(date);
    return `${pad2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/** "01 Dec 2026, 10:56 pm" in the viewer's local time. */
export const formatDateTime = (date: string | Date): string => {
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return String(date);
    const h = d.getHours();
    return `${formatDate(d)}, ${h % 12 || 12}:${pad2(d.getMinutes())} ${h < 12 ? 'am' : 'pm'}`;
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
