/** Short rupee amounts for chart axes and labels, in lakh and crore as people here say them. */
export const compactRupees = (n: number) => {
    const a = Math.abs(n);
    const sign = n < 0 ? '−' : '';
    const trim = (x: number) => (x >= 100 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, ''));
    if (a >= 1e7) return `${sign}${trim(a / 1e7)} Cr`;
    if (a >= 1e5) return `${sign}${trim(a / 1e5)} Lac`;
    if (a >= 1e3) return `${sign}${trim(a / 1e3)}k`;
    return `${sign}${Math.round(a)}`;
};

/** A round step for 3–4 gridlines up to `max`. */
export const niceMax = (max: number) => {
    if (max <= 0) return 1;
    const pow = 10 ** Math.floor(Math.log10(max));
    for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * pow >= max) return m * pow;
    return 10 * pow;
};
