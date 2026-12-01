const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "01 Dec 2026". DATE columns (UTC midnight) keep their calendar day; timestamps use Pakistan time. */
export function formatDate(value: Date | string): string {
    const d = new Date(value);
    const isDateOnly = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
    const shown = isDateOnly ? d : new Date(d.getTime() + 5 * 60 * 60 * 1000); // PKT, UTC+5, no daylight saving
    return `${pad(shown.getUTCDate())} ${MONTHS[shown.getUTCMonth()]} ${shown.getUTCFullYear()}`;
}

/** "01 Dec 2026, 10:56 pm" in Pakistan time. */
export function formatDateTime(value: Date | string): string {
    const d = new Date(new Date(value).getTime() + 5 * 60 * 60 * 1000);
    const h = d.getUTCHours();
    return `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${h % 12 || 12}:${pad(d.getUTCMinutes())} ${h < 12 ? 'am' : 'pm'}`;
}
