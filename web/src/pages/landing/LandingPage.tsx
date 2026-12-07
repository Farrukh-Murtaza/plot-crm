import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useBranding, usePublicSite, useSubmitEnquiry, type EnquiryInput, type PublicPlot, type PublicSite } from '../../api/website';
import { ApiError, errorMessage } from '../../api/client';
import { homePath, useAuth } from '../../auth/useAuth';
import { amenityIcon } from '../../constants/amenityIcons';
import { MasterPlan } from './MasterPlan';
import { PLOT_SHAPES, SIZE_CATEGORIES, SIZE_COLOURS, sizeCategory } from './masterPlanLayout';
import { STRINGS, type Lang, type Strings } from './i18n';
import './landing.css';

const ON_MAP = new Set(PLOT_SHAPES.map((s) => s.n));
const LANG_KEY = 'lp-lang';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
/** 34.25 → 34'3" */
const ft = (v: string | number) => {
    const n = Number(v);
    const f = Math.floor(n + 1e-6);
    const i = Math.round((n - f) * 12);
    return i ? `${f}'${i}"` : `${f}'`;
};
const dims = (p: PublicPlot) => {
    const [a, b] = [Number(p.widthFt), Number(p.lengthFt)].sort((x, y) => x - y);
    return `${ft(a!)} × ${ft(b!)}`;
};
const area = (p: PublicPlot) => Number(p.widthFt) * Number(p.lengthFt);
/** "Rs 9.5 lakh" / "Rs 1.2 crore" */
const money = (t: Strings, n: number) =>
    n >= 10_000_000 ? t.crore((n / 10_000_000).toFixed(2).replace(/\.?0+$/, '')) : t.lakh((n / 100_000).toFixed(1).replace(/\.0$/, ''));
/** 0300-1234567 → 923001234567 for tel: and wa.me links */
const intl = (phone: string) => phone.replace(/\D/g, '').replace(/^0/, '92');

const initialLang = (): Lang => {
    if (typeof window !== 'undefined' && window.location.hash === '#ur') return 'ur';
    try {
        return localStorage.getItem(LANG_KEY) === 'ur' ? 'ur' : 'en';
    } catch {
        return 'en';
    }
};

/** The public website: live master plan, plot sizes, installments, amenities, members' portal and the contact form. */
export const LandingPage = () => {
    const [lang, setLang] = useState<Lang>(initialLang);
    const t = STRINGS[lang];
    const { data: site, isLoading, error } = usePublicSite();
    const { status: authStatus, user } = useAuth();

    const [selected, setSelected] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [sizeFilter, setSizeFilter] = useState<number | null>(null);
    const [availOnly, setAvailOnly] = useState(false);
    const [byStatus, setByStatus] = useState(false);
    const [find, setFind] = useState('');
    const [enquiryPlot, setEnquiryPlot] = useState<string | null>(null);
    const [calcPick, setCalcPick] = useState<{ size: number; premium: Premium } | null>(null);

    const plots = useMemo(() => new Map((site?.plots ?? []).map((p) => [p.number, p])), [site]);
    const company = site?.company;
    const { data: brand } = useBranding();
    const siteName = brand?.siteTitle || company?.siteTitle || company?.name || '';

    useEffect(() => {
        try { localStorage.setItem(LANG_KEY, lang); } catch { /* private mode */ }
    }, [lang]);
    useEffect(() => {
        if (siteName) document.title = siteName;
    }, [siteName]);
    useEffect(() => {
        if (!selected && !notice) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSelected(null); setNotice(null); } };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [selected, notice]);

    const select = (n: string | null) => { setSelected(n); setNotice(null); };
    const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

    const onFind = (e: FormEvent) => {
        e.preventDefault();
        const n = find.trim();
        if (!n) return;
        if (ON_MAP.has(n)) {
            setSizeFilter(null);
            setAvailOnly(false);
            select(n);
            document.querySelector(`.lp-plot[data-n="${CSS.escape(n)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        } else {
            setSelected(null);
            setNotice(t.notFound(n));
        }
    };

    const total = site?.plots.length ?? 0;
    const available = site?.plots.filter((p) => p.status === 'available').length ?? 0;
    const appLink = authStatus === 'signedIn' && user ? homePath(user.role) : '/login';

    return (
        <div className="lp" lang={lang} dir={lang === 'ur' ? 'rtl' : 'ltr'}>
            <header className="hero band">
                <div className="wrap">
                    <nav className="top" aria-label="Main">
                        <a className="logo" href="#top">
                            {brand?.logoUrl ? <img src={brand.logoUrl} alt="" /> : <i>{(siteName || '•').trim()[0]}</i>}
                            <span>{siteName}</span>
                        </a>
                        <a className="l" href="#master-plan">{t.navPlots}</a>
                        <a className="l" href="#plots">{t.navSizes}</a>
                        <a className="l" href="#amenities">{t.navAmen}</a>
                        <a className="l" href="#contact">{t.navContact}</a>
                        <div className="lang" role="group" aria-label="Language">
                            <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
                            <button type="button" aria-pressed={lang === 'ur'} lang="ur" onClick={() => setLang('ur')}>اردو</button>
                        </div>
                        <Link className="btn o" to={appLink} style={{ minHeight: 40 }}>{authStatus === 'signedIn' ? t.openApp : t.signIn}</Link>
                    </nav>

                    <div className="heroGrid" id="top">
                        <div className="intro">
                            <h1>{t.h1}</h1>
                            <p className="l">{t.lead}</p>
                            <div className="acts">
                                <a className="btn a" href="#master-plan">{t.seePlots}</a>
                                <button type="button" className="btn o" onClick={() => scrollTo('contact')}>{t.bookVisit}</button>
                            </div>
                            <div className="facts">
                                <div><b>{site ? total : '…'}</b><span>{t.fTotal}</span></div>
                                <div><b>{site ? available : '…'}</b><span>{t.fAvail}</span></div>
                                <div><b>{t.road}</b><span>{t.fRoads}</span></div>
                            </div>
                            <PlotCard
                                t={t}
                                site={site}
                                plot={selected ? plots.get(selected) ?? null : null}
                                number={selected}
                                notice={notice}
                                onClose={() => select(null)}
                                onEnquire={(p) => { setEnquiryPlot(p.number); select(null); scrollTo('contact'); }}
                                onPlan={(p) => {
                                    setCalcPick({ size: sizeCategory(Number(p.size)), premium: p.isCorner && p.isParkFace ? 'both' : p.isCorner ? 'corner' : p.isParkFace ? 'park' : 'none' });
                                    select(null);
                                    scrollTo('plans');
                                }}
                            />
                        </div>

                        <div className="mapCard" id="master-plan">
                            <div className="tools">
                                <div className="chips">
                                    <button type="button" aria-pressed={sizeFilter === null} onClick={() => setSizeFilter(null)}>{t.all}</button>
                                    {SIZE_CATEGORIES.map((c) => (
                                        <button key={c} type="button" aria-pressed={sizeFilter === c} onClick={() => setSizeFilter(c)}>
                                            <span className="sw" style={{ background: SIZE_COLOURS[c] }} />{t.marla(c)}
                                        </button>
                                    ))}
                                </div>
                                <button type="button" className="tbtn" aria-pressed={availOnly} onClick={() => setAvailOnly((v) => !v)}>{t.availOnly}</button>
                                <button type="button" className="tbtn" aria-pressed={byStatus} onClick={() => setByStatus((v) => !v)}>{t.byStatus}</button>
                                <form className="find" onSubmit={onFind}>
                                    <input inputMode="numeric" aria-label={t.findPh} placeholder={t.findPh} value={find} onChange={(e) => setFind(e.target.value)} />
                                    <button type="submit" className="tbtn">{t.find}</button>
                                </form>
                            </div>
                            <div className="mapBox">
                                {error ? <p className="mapMsg">{t.loadError}</p>
                                    : isLoading ? <p className="mapMsg">{t.loading}</p>
                                        : (
                                            <MasterPlan lang={lang} t={t} plots={plots} selected={selected} sizeFilter={sizeFilter}
                                                availOnly={availOnly} byStatus={byStatus} onSelect={select} />
                                        )}
                            </div>
                            <div className="legend">
                                {byStatus ? (
                                    <>
                                        <span><span className="sw" style={{ background: '#4caf7a' }} />{t.legendAv}</span>
                                        <span><span className="sw" style={{ background: '#d9850f' }} />{t.legendBooked}</span>
                                        <span><span className="sw" style={{ background: '#9aa39e' }} />{t.legendHold}</span>
                                    </>
                                ) : (
                                    <>
                                        {SIZE_CATEGORIES.map((c) => <span key={c}><span className="sw" style={{ background: SIZE_COLOURS[c] }} />{t.marla(c)}</span>)}
                                        <span>
                                            <svg width="14" height="14" aria-hidden="true"><rect width="14" height="14" rx="3" fill="#eee" /><path d="M0 14L14 0M-4 10L10-4M4 18L18 4" stroke="#1f2a24" strokeOpacity=".6" strokeWidth="2.2" /></svg>
                                            {t.legendBooked}
                                        </span>
                                    </>
                                )}
                                <span className="live">● {t.live}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            {site && <SizesSection t={t} site={site} onPick={(c) => { setSizeFilter(c); scrollTo('master-plan'); }} />}
            {site && Number(site.pricing.ratePerMarla) > 0 && <Calculator key={JSON.stringify(calcPick)} t={t} site={site} pick={calcPick} />}
            {site && site.amenities.length > 0 && <Amenities t={t} lang={lang} site={site} />}
            <Portal t={t} appLink={appLink} signedIn={authStatus === 'signedIn'} />
            <Contact t={t} lang={lang} site={site} plot={enquiryPlot} plots={plots} onClearPlot={() => setEnquiryPlot(null)} />

            <footer className="foot band">
                <div className="wrap fRow">
                    <span>© {new Date().getFullYear()} {siteName}</span>
                    <a href="#master-plan">{t.navPlots}</a>
                    <a href="#contact">{t.navContact}</a>
                    <Link to={appLink}>{authStatus === 'signedIn' ? t.openApp : t.signIn}</Link>
                    {company?.phone && <a className="sp num" href={`tel:+${intl(company.phone)}`}>{company.phone}</a>}
                </div>
            </footer>
        </div>
    );
};

type Premium = 'none' | 'corner' | 'park' | 'both';

/* ------------------------------------------------------------------------------------------------ */

interface PlotCardProps {
    t: Strings;
    site: PublicSite | undefined;
    plot: PublicPlot | null;
    number: string | null;
    notice: string | null;
    onClose: () => void;
    onEnquire: (p: PublicPlot) => void;
    onPlan: (p: PublicPlot) => void;
}

const PlotCard = ({ t, site, plot, number, notice, onClose, onEnquire, onPlan }: PlotCardProps) => {
    const closeBtn = <button type="button" className="x" aria-label={t.close} onClick={onClose}>×</button>;
    if (notice || (number && !plot)) {
        return (
            <aside className="pcard open" aria-live="polite">
                <div className="ph"><p className="hint" style={{ flex: 1 }}>{notice ?? t.notListed}</p>{closeBtn}</div>
            </aside>
        );
    }
    if (!plot) {
        return <aside className="pcard empty" aria-live="polite"><p className="hint">{t.hint}</p></aside>;
    }
    const available = plot.status === 'available';
    const statusText = available ? t.av : plot.status === 'hold' ? t.hold : t.bk;
    const marla = Number(plot.size);
    const price = plot.price ? Number(plot.price) : null;
    return (
        <aside className="pcard open" aria-live="polite">
            <div className="ph">
                <h3>{t.plot(plot.number)}</h3>
                <span className={`chip ${available ? 'av' : 'bk'}`}>{statusText}</span>
                {closeBtn}
            </div>
            <dl className="kv">
                <dt>{t.size}</dt>
                <dd><span className="sw" style={{ background: SIZE_COLOURS[sizeCategory(marla)] }} /> {t.marla(plot.size)}</dd>
                <dt>{t.dims}</dt>
                <dd><span className="num">{dims(plot)}</span></dd>
                <dt>{t.area}</dt>
                <dd>{t.sqft(fmt(area(plot)))}</dd>
                <dt>{t.access}</dt>
                <dd className="roads">
                    <span className="chip g">{plot.isFortyFeet ? t.road40 : t.road30}</span>
                    {plot.isCorner && <span className="chip g">{t.corner}</span>}
                    {plot.isParkFace && <span className="chip g">{t.park}</span>}
                </dd>
                {site && (
                    <>
                        <dt>{t.price}</dt>
                        <dd>{price ? money(t, price) : t.onRequest}</dd>
                    </>
                )}
            </dl>
            {!available && <p className="hint" style={{ marginBottom: 10 }}>{t.bookedNote}</p>}
            <div className="acts">
                <button type="button" className="btn a" onClick={() => onEnquire(plot)}>{t.enquire}</button>
                {available && price && <button type="button" className="btn o" onClick={() => onPlan(plot)}>{t.planIt}</button>}
            </div>
        </aside>
    );
};

const SizesSection = ({ t, site, onPick }: { t: Strings; site: PublicSite; onPick: (c: number) => void }) => {
    const groups = SIZE_CATEGORIES.map((c) => {
        const all = site.plots.filter((p) => Number(p.size) > 0 && sizeCategory(Number(p.size)) === c);
        const free = all.filter((p) => p.status === 'available');
        const prices = (free.length ? free : all).map((p) => Number(p.price)).filter((v) => v > 0);
        const avgArea = all.length ? all.reduce((s, p) => s + area(p), 0) / all.length : 0;
        return { c, all, free, min: prices.length ? Math.min(...prices) : null, avgArea };
    }).filter((g) => g.all.length > 0);
    return (
        <section className="band sec" id="plots">
            <div className="wrap">
                <h2>{t.plotsH}</h2>
                <p className="sub">{t.plotsSub(String(Number(site.pricing.cornerPremium)), String(Number(site.pricing.parkFacePremium)))}</p>
                <div className="sizes">
                    {groups.map((g) => (
                        <button type="button" className="size" key={g.c} onClick={() => onPick(g.c)}>
                            <b><span className="sw" style={{ background: SIZE_COLOURS[g.c], width: 14, height: 14 }} />{t.marla(g.c)}</b>
                            <small>{t.sqftShort(fmt(g.avgArea))}</small>
                            <div className="bar"><i style={{ width: `${Math.round((g.free.length / g.all.length) * 100)}%` }} /></div>
                            <div>{t.avail(g.free.length, g.all.length)}</div>
                            {g.min && <div className="pr">{t.from(money(t, g.min))}</div>}
                        </button>
                    ))}
                </div>
            </div>
        </section>
    );
};

const Calculator = ({ t, site, pick }: { t: Strings; site: PublicSite; pick: { size: number; premium: Premium } | null }) => {
    const sizes = SIZE_CATEGORIES.filter((c) => site.plots.some((p) => Number(p.size) > 0 && sizeCategory(Number(p.size)) === c));
    const [size, setSize] = useState<number>(pick?.size ?? (sizes.includes(5) ? 5 : sizes[0] ?? 5));
    const [premium, setPremium] = useState<Premium>(pick?.premium ?? 'none');
    const [years, setYears] = useState(2);
    const rate = Number(site.pricing.ratePerMarla);
    const corner = Number(site.pricing.cornerPremium);
    const park = Number(site.pricing.parkFacePremium);
    const extra = premium === 'corner' ? corner : premium === 'park' ? park : premium === 'both' ? corner + park : 0;
    const price = size * rate * (1 + extra / 100);
    const down = price * 0.2;
    const n = years * 12;
    const options: [Premium, string][] = [['none', t.tStd]];
    if (corner > 0) options.push(['corner', t.tCorner(String(corner))]);
    if (park > 0) options.push(['park', t.tPark(String(park))]);
    if (corner > 0 && park > 0) options.push(['both', t.tBoth(String(corner + park))]);
    return (
        <section className="band sec" id="plans" style={{ paddingTop: 0 }}>
            <div className="wrap">
                <h2>{t.calcH}</h2>
                <p className="sub">{t.calcSub}</p>
                <div className="calc">
                    <div>
                        <span className="lbl">{t.plotSize}</span>
                        <div className="seg">
                            {sizes.map((c) => <button key={c} type="button" aria-pressed={c === size} onClick={() => setSize(c)}>{t.marla(c)}</button>)}
                        </div>
                        <label htmlFor="lp-years">{t.planLen} {t.yrs(years)}</label>
                        <input type="range" id="lp-years" min={1} max={3} step={1} value={years} onChange={(e) => setYears(Number(e.target.value))} />
                        <span className="lbl" style={{ marginTop: 14 }}>{t.plotType}</span>
                        <div className="seg">
                            {options.map(([k, label]) => <button key={k} type="button" aria-pressed={k === premium} onClick={() => setPremium(k)}>{label}</button>)}
                        </div>
                    </div>
                    <div className="out" aria-live="polite">
                        <span>{t.monthly}</span>
                        <span className="big num">{t.rs(fmt((price - down) / n))}</span>
                        <dl>
                            <dt>{t.priceL}</dt><dd className="num">{t.rs(fmt(price))}</dd>
                            <dt>{t.booking}</dt><dd className="num">{t.rs(fmt(down))}</dd>
                            <dt>{t.count}</dt><dd>{t.nMonthly(n)}</dd>
                        </dl>
                    </div>
                </div>
            </div>
        </section>
    );
};

const Amenities = ({ t, lang, site }: { t: Strings; lang: Lang; site: PublicSite }) => (
    <section className="band sec" id="amenities" style={{ paddingTop: 0 }}>
        <div className="wrap">
            <h2>{t.amenH}</h2>
            <p className="sub">{t.amenSub}</p>
            <div className="amen">
                {site.amenities.map((a) => {
                    const Icon = amenityIcon(a.icon);
                    return (
                        <div className="am" key={a.id}>
                            <span className="ic"><Icon size={24} aria-hidden="true" /></span>
                            <b>{lang === 'ur' && a.nameUr ? a.nameUr : a.nameEn}</b>
                        </div>
                    );
                })}
            </div>
        </div>
    </section>
);

const Portal = ({ t, appLink, signedIn }: { t: Strings; appLink: string; signedIn: boolean }) => (
    <section className="band sec" id="portal" style={{ background: 'var(--panel)' }}>
        <div className="wrap portal">
            <div>
                <h2>{t.portalH}</h2>
                <p className="sub">{t.portalSub}</p>
                <ul className="ticks">{t.ticks.map((x) => <li key={x}>{x}</li>)}</ul>
                <Link className="btn a" to={appLink}>{signedIn ? t.openApp : t.signIn}</Link>
            </div>
            {/* An illustration of the portal, not real data. */}
            <div className="phone" aria-hidden="true">
                <div className="screen">
                    <div className="t"><span>9:41</span><span>My Plots</span></div>
                    <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 10 }}>Assalam-o-Alaikum</div>
                    <div className="c"><b>Plot 92 · 8 Marla</b><div className="pb"><i /></div><div style={{ color: '#9a9a9a' }}>Paid 67% of the price</div><div style={{ marginTop: 6 }}>Next installment: <b style={{ fontSize: 13 }}>15 Jan 2027</b></div></div>
                    <div className="c"><div style={{ fontWeight: 600, marginBottom: 6 }}>Recent payments</div>
                        <div className="row"><span>01 Dec 2026 · Installment</span><span>Paid</span></div>
                        <div className="row"><span>15 Nov 2026 · Booking</span><span>Paid</span></div>
                        <div className="row" style={{ border: 0, color: '#d9850f' }}>↓ Download slip (PDF)</div></div>
                </div>
            </div>
        </div>
    </section>
);

/* ------------------------------------------------------------------------------------------------ */

interface ContactProps {
    t: Strings;
    lang: Lang;
    site: PublicSite | undefined;
    plot: string | null;
    plots: Map<string, PublicPlot>;
    onClearPlot: () => void;
}

const Contact = ({ t, lang, site, plot, plots, onClearPlot }: ContactProps) => {
    const submit = useSubmitEnquiry();
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [interest, setInterest] = useState<EnquiryInput['interest']>('BUY_PLOT');
    const [via, setVia] = useState<EnquiryInput['contactVia']>('PHONE');
    const [message, setMessage] = useState('');
    const [honeypot, setHoneypot] = useState('');
    const [errors, setErrors] = useState<{ name?: boolean; phone?: boolean }>({});
    const [done, setDone] = useState<{ name: string; via: EnquiryInput['contactVia'] } | null>(null);
    const nameRef = useRef<HTMLInputElement>(null);
    const phoneRef = useRef<HTMLInputElement>(null);

    // Asking about a plot from the map fills in the message, once per plot.
    const p = plot ? plots.get(plot) : undefined;
    const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
    if (plot && prefilledFor !== plot) {
        setPrefilledFor(plot);
        setInterest('BUY_PLOT');
        setDone(null);
        if (p) setMessage(t.msgFor(p.number, `${t.marla(p.size)}, ${dims(p)}`));
    }

    const c = site?.company;
    const address = c ? (lang === 'ur' && c.addressUr ? c.addressUr : c.address) : '';
    const hours = c ? (lang === 'ur' && c.hoursUr ? c.hoursUr : c.hours) : '';
    const sameNumber = !!c?.phone && (!c.whatsapp || intl(c.whatsapp) === intl(c.phone));

    const onSubmit = (e: FormEvent) => {
        e.preventDefault();
        const digits = phone.replace(/\D/g, '').replace(/^92/, '0');
        const errs = { name: name.trim().length < 2, phone: !/^03\d{9}$/.test(digits) };
        setErrors(errs);
        if (errs.name) { nameRef.current?.focus(); return; }
        if (errs.phone) { phoneRef.current?.focus(); return; }
        submit.mutate(
            { name: name.trim(), phone: digits, interest, contactVia: via, message: message.trim() || undefined, plotNumber: plot ?? undefined, website: honeypot || undefined },
            {
                onSuccess: () => {
                    setDone({ name: name.trim(), via });
                    setName(''); setPhone(''); setMessage(''); setPrefilledFor(null); onClearPlot();
                },
            },
        );
    };

    const serverError = submit.error
        ? submit.error instanceof ApiError && submit.error.status === 400 ? t.ePhone : errorMessage(submit.error)
        : null;

    return (
        <section className="band contact" id="contact">
            <div className="wrap cGrid">
                <div className="info">
                    <h2 style={{ fontSize: 'clamp(26px,3.2vw,38px)', marginBottom: 16 }}>{t.contactH}</h2>
                    <p>{t.contactSub}</p>
                    {address && <p><b>{t.office}</b>{address}</p>}
                    {c?.phone && sameNumber && (
                        <p><b>{t.phoneWa}</b><a className="num" href={`tel:+${intl(c.phone)}`}>{c.phone}</a> · <a href={`https://wa.me/${intl(c.phone)}`} target="_blank" rel="noreferrer">{t.whatsapp}</a></p>
                    )}
                    {c?.phone && !sameNumber && <p><b>{t.phone}</b><a className="num" href={`tel:+${intl(c.phone)}`}>{c.phone}</a></p>}
                    {c?.whatsapp && !sameNumber && <p><b>{t.whatsapp}</b><a className="num" href={`https://wa.me/${intl(c.whatsapp)}`} target="_blank" rel="noreferrer">{c.whatsapp}</a></p>}
                    {c?.email && <p><b>{t.email}</b><a className="num" href={`mailto:${c.email}`}>{c.email}</a></p>}
                    {hours && <p><b>{t.hours}</b>{hours}</p>}
                </div>

                <form className="cf" noValidate onSubmit={onSubmit} style={{ position: 'relative' }}>
                    {done ? (
                        <div className="done" role="status">
                            <b>{t.thanks(done.name)}</b><br />{t.thanksMore(t.via[done.via])}
                            <div style={{ marginTop: 12 }}><button type="button" className="btn o" onClick={() => setDone(null)}>{t.another}</button></div>
                        </div>
                    ) : (
                        <>
                            {plot && (
                                <div className="full">
                                    <span className="plotChip">{t.aboutPlot(plot)}<button type="button" aria-label={t.removePlot} onClick={onClearPlot}>×</button></span>
                                </div>
                            )}
                            <div>
                                <label htmlFor="lp-name">{t.fName} <span className="req">*</span></label>
                                <input id="lp-name" ref={nameRef} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
                                {errors.name && <div className="err">{t.eName}</div>}
                            </div>
                            <div>
                                <label htmlFor="lp-phone">{t.fPhone} <span className="req">*</span></label>
                                <input id="lp-phone" ref={phoneRef} type="tel" inputMode="tel" autoComplete="tel" placeholder="0300-1234567" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} />
                                {errors.phone && <div className="err">{t.ePhone}</div>}
                            </div>
                            <fieldset className="full" style={{ border: 0, padding: 0, margin: 0 }}>
                                <legend className="lbl">{t.fInterest}</legend>
                                <div className="radios">
                                    {(['BUY_PLOT', 'SITE_VISIT'] as const).map((k) => (
                                        <label key={k}><input type="radio" name="interest" checked={interest === k} onChange={() => setInterest(k)} />{t.interest[k]}</label>
                                    ))}
                                </div>
                            </fieldset>
                            <fieldset className="full" style={{ border: 0, padding: 0, margin: 0 }}>
                                <legend className="lbl">{t.fVia}</legend>
                                <div className="radios">
                                    {(['PHONE', 'WHATSAPP'] as const).map((k) => (
                                        <label key={k}><input type="radio" name="via" checked={via === k} onChange={() => setVia(k)} />{t.via[k]}</label>
                                    ))}
                                </div>
                            </fieldset>
                            <div className="full">
                                <label htmlFor="lp-msg">{t.fMsg}</label>
                                <textarea id="lp-msg" maxLength={1000} placeholder={t.msgPh} value={message} onChange={(e) => setMessage(e.target.value)} />
                            </div>
                            {/* Hidden from people; bots fill it in and their message is dropped. */}
                            <div className="hp" aria-hidden="true">
                                <label htmlFor="lp-website">Website</label>
                                <input id="lp-website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
                            </div>
                            {serverError && <p className="err full" role="alert">{serverError}</p>}
                            <div className="full" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
                                <button className="btn a" type="submit" disabled={submit.isPending}>{submit.isPending ? t.sending : t.send}</button>
                                <span style={{ color: 'var(--soft)', fontSize: 14 }}>{t.privacy}</span>
                            </div>
                        </>
                    )}
                </form>
            </div>
        </section>
    );
};

export default LandingPage;
