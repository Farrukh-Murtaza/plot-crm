/**
 * Helpers for the bulk entry grids: reading rows pasted from Excel / Google
 * Sheets (tab-separated) and matching typed names to accounts, payees, plots.
 */

const MONEY = /^\d{1,12}(\.\d{1,2})?$/;

/** Rows and cells of tab-separated text, blank lines dropped. */
export const parseTsv = (text: string) =>
    text
        .replace(/\r/g, '')
        .split('\n')
        .filter((line) => line.trim())
        .map((line) => line.split('\t').map((c) => c.trim()));

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y: number, m: number, d: number) => {
    if (y < 100) y += 2000;
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/**
 * A date as YYYY-MM-DD, or null. Reads 2026-12-08, 08/12/2026 and 8-12-26
 * (day first, as written in Pakistan), 08 Dec 2026 and 8-Dec-26.
 */
export const parseDate = (raw: string): string | null => {
    const s = raw.trim().toLowerCase();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (m) return iso(+m[1]!, +m[2]!, +m[3]!);
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
    if (m) return iso(+m[3]!, +m[2]!, +m[1]!);
    m = /^(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s-]+(\d{2}|\d{4})$/.exec(s);
    if (m && MONTHS.includes(m[2]!)) return iso(+m[3]!, MONTHS.indexOf(m[2]!) + 1, +m[1]!);
    m = /^([a-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
    if (m && MONTHS.includes(m[1]!)) return iso(+m[3]!, MONTHS.indexOf(m[1]!) + 1, +m[2]!);
    return null;
};

/** An amount like "1,50,000", "Rs. 2500" or "2500.50" as a plain decimal string, or null. */
export const parseAmount = (raw: string): string | null => {
    const s = raw.replace(/^(rs\.?|pkr)\s*/i, '').replace(/[,\s]/g, '');
    return MONEY.test(s) && Number(s) > 0 ? s : null;
};

/**
 * A bill / invoice number, or null: "INV-2041", "Bill # 45", "Inv no. 77",
 * "#5521", or a code like "QA-INV-9" / "AB/22/104" (letters and digits joined
 * by - or /, no spaces). Plain numbers are left alone: they're amounts or codes.
 */
export const parseBillNo = (raw: string): string | null => {
    const s = raw.trim();
    if (!s || s.length > 60) return null;
    const prefixed = /^(?:bill|inv(?:oice)?|receipt|slip|challan|ref)\s*(?:no\.?|number|#)?\s*[:#.-]?\s*([a-z0-9][a-z0-9/-]*)$/i.exec(s);
    if (prefixed && /\d/.test(prefixed[1]!)) return s;
    if (/^#\s*[a-z0-9][a-z0-9/-]*$/i.test(s) && /\d/.test(s)) return s.replace(/^#\s*/, '');
    if (/^(?=.*\d)(?=.*[a-z])[a-z0-9]+(?:[-/][a-z0-9]+)+$/i.test(s) && s.length <= 30) return s;
    return null;
};

export const isMoney = (s: string) => MONEY.test(s.trim()) && Number(s) > 0;

export interface MatchOption {
    value: string;
    label: string;
    /** Extra exact keys, e.g. an account code or plot number. */
    keys?: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const words = (s: string) => norm(s).split(' ').filter((w) => w.length >= 4);

/**
 * The option a piece of text names, or null. Exact key or label first, then
 * a label the text contains (or that contains the text); longest wins.
 */
export const matchOption = (text: string, options: MatchOption[]): string | null => {
    const t = norm(text);
    if (!t) return null;
    const exact = options.find((o) => o.keys?.some((k) => norm(k) === t) || norm(o.label) === t);
    if (exact) return exact.value;
    let best: { value: string; len: number } | null = null;
    for (const o of options) {
        for (const name of [o.label, ...(o.keys ?? [])].map(norm)) {
            const hit = (t.length >= 4 && name.includes(t)) || (name.length >= 4 && new RegExp(`\\b${name}\\b`).test(t));
            if (hit && (!best || name.length > best.len)) best = { value: o.value, len: name.length };
        }
    }
    return best?.value ?? null;
};

/**
 * A best guess from a free-text detail, matching whole words of the option
 * labels ("Electricity bill March" → "Electricity Bills"). Null when unsure.
 */
export const guessOption = (text: string, options: MatchOption[]): string | null => {
    const t = new Set(words(text));
    let best: { value: string; score: number } | null = null;
    for (const o of options) {
        // A whole word counts double; a shared start ("bill" / "bills") once.
        const hits = words(o.label).reduce(
            (n, w) => n + (t.has(w) ? 2 : [...t].some((x) => x.slice(0, 4) === w.slice(0, 4) && Math.abs(x.length - w.length) <= 2) ? 1 : 0),
            0,
        );
        if (hits && (!best || hits > best.score)) best = { value: o.value, score: hits };
    }
    return best?.value ?? null;
};

/** True when the text is exactly an option's label or one of its keys (any case / spacing). */
export const isExactOption = (text: string, options: MatchOption[]) => {
    const t = norm(text);
    return !!t && options.some((o) => norm(o.label) === t || o.keys?.some((k) => norm(k) === t));
};

/** "05 Dec 2026", `daysAgo` days before today: the date style used in the sample sheets. */
export const sampleDate = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** The first item whose name fits the first pattern that fits any; else the fallback. For sample rows. */
export const pickByName = <T extends { name: string }>(items: T[], patterns: RegExp[], fallback?: T): T | undefined =>
    patterns.map((re) => items.find((x) => re.test(x.name))).find(Boolean) ?? fallback ?? items[0];
