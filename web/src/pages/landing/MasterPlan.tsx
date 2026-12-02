import { memo, type KeyboardEvent, type SVGProps } from 'react';
import type { PublicPlot } from '../../api/website';
import type { Lang, Strings } from './i18n';
import { PLOT_SHAPES, ROAD_RECTS, SIZE_COLOURS, VIEWBOX, sizeCategory } from './masterPlanLayout';

interface MasterPlanProps {
    lang: Lang;
    t: Strings;
    plots: Map<string, PublicPlot>;
    selected: string | null;
    sizeFilter: number | null;
    availOnly: boolean;
    byStatus: boolean;
    onSelect: (number: string) => void;
}

const ROAD = '#2f3833';
const STATUS_FILL = { available: '#4caf7a', booked: '#d9850f', hold: '#9aa39e' } as const;

interface LabelProps {
    x: number;
    y: number;
    children: string;
    family: string;
    size?: number;
    colour?: string;
    weight?: number;
    rotate?: number;
    anchor?: SVGProps<SVGTextElement>['textAnchor'];
}

const Label = ({ x, y, children, family, size = 11, colour = '#fff', weight = 600, rotate, anchor = 'middle' }: LabelProps) => (
    <text x={x} y={y} textAnchor={anchor} fontFamily={family} fontWeight={weight} fontSize={size} fill={colour}
        transform={rotate !== undefined ? `rotate(${rotate} ${x} ${y})` : undefined} pointerEvents="none">{children}</text>
);

/** The Phase 1 master plan with every plot clickable. Positions are the brochure's; everything else is live. */
export const MasterPlan = memo(({ lang, t, plots, selected, sizeFilter, availOnly, byStatus, onSelect }: MasterPlanProps) => {
    const ur = lang === 'ur';
    const font = ur ? '"Noto Nastaliq Urdu", serif' : 'Inter, sans-serif';
    const head = ur ? '"Noto Nastaliq Urdu", serif' : 'Manrope, sans-serif';
    const M = t.map;


    const onKey = (e: KeyboardEvent<SVGGElement>, n: string) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(n);
        }
    };

    return (
        <svg viewBox={VIEWBOX} role="group" aria-label={t.navPlots} style={{ direction: 'ltr', display: 'block', width: '100%', height: 'auto' }}>
            <defs>
                <pattern id="lp-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="7" stroke="#1f2a24" strokeOpacity=".55" strokeWidth="2.4" />
                </pattern>
                <pattern id="lp-grass" width="16" height="16" patternUnits="userSpaceOnUse">
                    <rect width="16" height="16" fill="#6fae73" /><circle cx="4" cy="5" r="1.2" fill="#5d9c62" /><circle cx="12" cy="12" r="1.2" fill="#5d9c62" />
                </pattern>
            </defs>

            {/* Land, open areas, public buildings */}
            <polygon points="72,52 975,52 975,1822 60,1602 72,1602" fill="url(#lp-grass)" />
            <polygon points="675,52 975,52 975,395 866,470 675,585" fill="#f2dfdb" />
            <polygon points="72,1140 180,1068 288,1007 363,985 363,1255 205,1425 72,1560" fill="#f2dfdb" />
            <polygon points="866,470 975,395 975,505 866,505" fill="#fffdf6" />
            <Label family={font} x={922} y={488} colour="#9b3b2e">{M.pub}</Label>
            <polygon points="180,1007 288,1007 180,1068" fill="#fffdf6" />
            <Label family={font} x={185} y={1024} size={9} colour="#9b3b2e" anchor="start">{M.pub}</Label>
            <polygon points="72,1560 205,1425 205,1560" fill="#fffdf6" />
            <circle cx="168" cy="1525" r="26" fill="#1f2a24" />
            <Label family={font} x={168} y={1529} size={ur ? 8 : 7.5}>{M.water}</Label>
            <g transform="translate(830,210)" opacity=".8">
                <circle r="58" fill="none" stroke="#c0466f" strokeWidth="3" />
                <circle r="40" fill="none" stroke="#c0466f" strokeWidth="1.5" />
                <path d="M0 -74 L10 -10 L74 0 L10 10 L0 74 L-10 10 L-74 0 L-10 -10Z" fill="#c0466f" fillOpacity=".85" />
                <Label x={0} y={-82} size={16} weight={800} colour="#c0466f" family="Manrope, sans-serif">N</Label>
            </g>
            <Label x={370} y={160} size={ur ? 30 : 28} weight={800} colour="#24502f" family={head}>{M.park}</Label>
            <Label x={740} y={1450} size={ur ? 22 : 20} weight={800} colour="#24502f" family={head}>{M.green}</Label>

            {/* Roads */}
            {ROAD_RECTS.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={ROAD} />)}
            <path d="M458,1390 L458,1400 Q458,1440 425,1460 Q380,1488 380,1540 L380,1650 L434,1665 L434,1548 Q434,1508 470,1486 Q512,1460 512,1405 L512,1390Z" fill={ROAD} />
            <g stroke="#f7f3e8" strokeWidth="1.6" strokeDasharray="9 7" opacity=".8">
                <line x1="485" y1="530" x2="485" y2="1395" /><line x1="180" y1="710" x2="866" y2="710" /><line x1="512" y1="1166" x2="866" y2="1166" />
            </g>
            <Label family={font} x={300} y={48} size={9}>{M.link}</Label>
            <Label family={font} x={64} y={640} size={9} rotate={-90}>{M.link}</Label>
            <Label family={font} x={160} y={620} size={10} rotate={-90}>{M.r30}</Label>
            <Label family={font} x={320} y={334}>{M.r30}</Label>
            <Label family={font} x={478} y={400} size={10} rotate={-90}>{M.r30}</Label>
            <Label family={font} x={320} y={513}>{M.r30}</Label>
            <Label family={font} x={485} y={1250} size={12} rotate={-90}>{M.r40}</Label>
            <Label family={font} x={330} y={716} size={12}>{M.r40}</Label>
            <Label family={font} x={780} y={716} size={12}>{M.r40}</Label>
            <Label family={font} x={320} y={927}>{M.r30}</Label>
            <Label family={font} x={703} y={960} size={10} rotate={-90}>{M.r30}</Label>
            <Label family={font} x={700} y={1171} size={12}>{M.r40}</Label>
            <Label family={font} x={885} y={880} size={10} rotate={-90}>{M.r30}</Label>
            <Label family={font} x={408} y={1600} size={11} rotate={-78}>{M.r40}</Label>

            {/* Okara Bypass */}
            <polygon points="60,1602 975,1822 975,1965 35,1738" fill="#262e2a" />
            <line x1="48" y1="1670" x2="975" y2="1893" stroke="#f7f3e8" strokeWidth="2" strokeDasharray="14 10" />
            <Label x={500} y={1760} size={ur ? 26 : 24} weight={800} family={head} rotate={13.5}>{M.bypass}</Label>
            <g transform="rotate(13.5 230 1815)">
                <rect x="120" y="1792" width="220" height="34" rx="6" fill="#d9493b" />
                <Label family={font} x={230} y={1815} size={ur ? 14 : 15} weight={700}>{`← ${M.toF}`}</Label>
            </g>
            <g transform="rotate(13.5 790 1925)">
                <rect x="660" y="1902" width="260" height="34" rx="6" fill="#d9493b" />
                <Label family={font} x={790} y={1925} size={ur ? 14 : 15} weight={700}>{`${M.toO} →`}</Label>
            </g>

            {/* Commercial market; park with the mosque */}
            <rect x="180" y="530" width="278" height="153" fill="#f8e9a6" />
            <rect x="186" y="536" width="266" height="141" fill="none" stroke="#c9a93f" strokeDasharray="5 4" />
            <Label x={319} y={598} size={ur ? 18 : 17} weight={800} colour="#5a4710" family={head}>{M.market}</Label>
            <Label family={font} x={319} y={625} size={13} colour="#7a6420">{M.k4}</Label>
            <polygon points="512,530 675,530 675,585 866,470 866,683 512,683" fill="#7fbf7f" />
            <Label x={780} y={600} size={ur ? 18 : 17} weight={800} colour="#1f4f2a" family={head}>{M.park}</Label>
            <Label family={font} x={780} y={624} size={12} colour="#1f4f2a">{M.k5}</Label>
            <g transform="translate(560,645)">
                <rect x="-46" y="-42" width="92" height="78" rx="8" fill="#fffdf6" />
                <path d="M-22 22 V-2 a22 22 0 0 1 44 0 V22Z" fill="#c9a24a" />
                <rect x="26" y="-30" width="6" height="52" fill="#c9a24a" />
                <circle cx="0" cy="-26" r="3" fill="#c9a24a" />
                <Label family={font} x={0} y={32} size={11} colour="#5a4710">{M.mosque}</Label>
            </g>

            {/* Plots */}
            {PLOT_SHAPES.map((s) => {
                const p = plots.get(s.n);
                const marla = Number(p?.size ?? 0);
                const cat = sizeCategory(marla);
                const fill = !p ? '#d6d3c8' : byStatus ? STATUS_FILL[p.status] : SIZE_COLOURS[cat]!;
                const unavailable = !!p && p.status !== 'available';
                const dim = (sizeFilter !== null && (!p || cat !== sizeFilter)) || (availOnly && (!p || unavailable));
                const fs = Math.max(8, Math.min(12, Math.min(s.w, s.h) / 2.6));
                const label = `${t.plot(s.n)}${p ? `, ${t.marla(p.size)}, ${p.status === 'available' ? t.av : p.status === 'hold' ? t.hold : t.bk}` : ''}`;
                return (
                    <g
                        key={s.n}
                        className={`lp-plot${selected === s.n ? ' sel' : ''}${dim ? ' dim' : ''}`}
                        tabIndex={0}
                        role="button"
                        aria-label={label}
                        aria-pressed={selected === s.n}
                        onClick={() => onSelect(s.n)}
                        onKeyDown={(e) => onKey(e, s.n)}
                        data-n={s.n}
                    >
                        <title>{label}</title>
                        <rect className="f" x={s.x} y={s.y} width={s.w} height={s.h} fill={fill} />
                        {unavailable && !byStatus && <rect x={s.x} y={s.y} width={s.w} height={s.h} fill="url(#lp-hatch)" pointerEvents="none" />}
                        <text x={s.x + s.w / 2} y={s.y + s.h / 2 + fs * 0.36} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={700} fontSize={fs} fill="#1f2a24" pointerEvents="none">{s.n}</text>
                    </g>
                );
            })}
        </svg>
    );
});
MasterPlan.displayName = 'MasterPlan';
