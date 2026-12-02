/**
 * Where each plot sits on the Phase 1 master plan, traced from the society's
 * brochure. Only positions live here: sizes, dimensions, roads and status
 * come live from the database (GET /api/public/site), matched by plot number.
 * Units are the drawing's own (viewBox below); roughly 1.33 units per foot.
 */
export interface PlotShape {
    n: string;
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

export const VIEWBOX = '28 28 960 1945';

const shapes: PlotShape[] = [];
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const add = (n: number, x: number, y: number, w: number, h: number) => shapes.push({ n: String(n), x, y, w, h });
/** Plots side by side along a row, widths in proportion to their frontage in feet. */
const row = (nums: number[], feet: number[], x0: number, x1: number, y0: number, y1: number) => {
    const t = sum(feet);
    let x = x0;
    nums.forEach((n, i) => {
        const w = ((x1 - x0) * feet[i]!) / t;
        add(n, x, y0, w, y1 - y0);
        x += w;
    });
};
/** Plots stacked in a column. */
const col = (nums: number[], feet: number[], x0: number, x1: number, y0: number, y1: number) => {
    const t = sum(feet);
    let y = y0;
    nums.forEach((n, i) => {
        const h = ((y1 - y0) * feet[i]!) / t;
        add(n, x0, y, x1 - x0, h);
        y += h;
    });
};
const range = (a: number, b: number) =>
    a <= b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : Array.from({ length: a - b + 1 }, (_, i) => a - i);
const rep = (v: number, k: number) => Array<number>(k).fill(v);

col(range(114, 93), [...rep(27, 12), 40, ...rep(27, 9)], 72, 140, 258, 1065);
row(range(137, 143), [42, ...rep(24.5, 5), 42], 180, 458, 258, 310);
row([144, 145, 146, 147], [51.75, 24.5, 24.5, 24.5], 498, 672, 258, 310);
row([136, 135, 134, 133, 132, 131, 130], [...rep(27, 6), 43.5], 180, 458, 350, 419);
row([115, 116, 117, 118, 119, 120, 121], [...rep(27, 6), 43.5], 180, 458, 419, 488);
row([129, 128, 127, 126], [43.5, 27, 27, 27], 498, 672, 350, 419);
row([122, 123, 124, 125], [43.5, 27, 27, 27], 498, 672, 419, 488);
row([92, 91, 90, 89], rep(34.25, 4), 180, 363, 738, 828);
col([88, 87, 86], rep(40, 3), 363, 458, 738, 906);
row([81, 82, 83, 84, 85], [31.25, ...rep(26.5, 4)], 180, 363, 828, 906);
row([80, 79, 78], rep(27, 3), 180, 288, 940, 1007);
add(77, 288, 940, 75, 45);
col([76, 75, 74, 73, 72], rep(41.67, 5), 363, 458, 940, 1218);
row([24, 25], [61.5, 61.5], 512, 685, 738, 828);
col([23, 22, 21, 20], rep(40, 4), 512, 605, 828, 1047);
col([26, 27, 28, 29], rep(40, 4), 605, 685, 828, 1047);
row([19, 18, 30], rep(41, 3), 512, 685, 1047, 1140);
row([36, 37], [52, 52], 722, 866, 738, 828);
col([35, 34, 33, 32], rep(40, 4), 722, 797, 828, 1047);
col([38, 39, 40, 41, 42], [37, 28, 28, 28, 37], 797, 866, 828, 1047);
row([31, 43], [52, 52], 722, 866, 1047, 1140);
add(13, 512, 1192, 93, 100);
row([14, 15, 16], rep(40.75, 3), 605, 773, 1192, 1292);
add(17, 773, 1192, 93, 100);
col(range(68, 51), [35, 28, 28, 28, 28, 40, 48, 28, 28, 28, 28, 28, 28, 28, 48, 40, 34, 34], 905, 975, 505, 1290);

export const PLOT_SHAPES: readonly PlotShape[] = shapes;

export const ROAD_RECTS: readonly (Rect & { kind: 'link' | 'r30' | 'r40' })[] = [
    { kind: 'link', x: 42, y: 37, w: 933, h: 15 }, { kind: 'link', x: 55, y: 37, w: 17, h: 1575 },
    { kind: 'r30', x: 140, y: 258, w: 40, h: 847 }, { kind: 'r30', x: 180, y: 310, w: 495, h: 40 },
    { kind: 'r30', x: 458, y: 258, w: 40, h: 272 }, { kind: 'r30', x: 180, y: 488, w: 495, h: 42 },
    { kind: 'r40', x: 458, y: 528, w: 54, h: 867 }, { kind: 'r40', x: 180, y: 683, w: 686, h: 55 },
    { kind: 'r30', x: 180, y: 906, w: 278, h: 34 }, { kind: 'r30', x: 685, y: 738, w: 37, h: 402 },
    { kind: 'r40', x: 512, y: 1140, w: 354, h: 52 }, { kind: 'r30', x: 866, y: 505, w: 39, h: 787 },
];

/** Size categories of the brochure's legend, with their colours. */
export const SIZE_CATEGORIES = [3, 5, 6, 7, 8, 10, 12, 15, 18] as const;
export const SIZE_COLOURS: Record<number, string> = {
    3: '#f2994a', 5: '#f4d548', 6: '#e45a94', 7: '#f6b27a', 8: '#47a6e2', 10: '#8fc45a', 12: '#bc9ad8', 15: '#93d4ee', 18: '#f3e7a3',
};
/** The legend colour for a plot of this many marla (the nearest category at or below it). */
export const sizeCategory = (marla: number) => [...SIZE_CATEGORIES].reverse().find((c) => c <= marla) ?? SIZE_CATEGORIES[0];
