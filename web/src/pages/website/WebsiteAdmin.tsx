import { useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, Globe, ImageUp, MessageCircle, Pencil, Phone, Plus, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, TextField } from '../../components/ui';
import {
    useAmenitiesAdmin, useBranding, useDeleteAmenity, useRemoveBrandAsset, useUploadBrandAsset, type BrandAsset, useEnquiries, useReorderAmenities, useSaveAmenity, useSaveWebsiteSettings,
    useUpdateEnquiry, useWebsiteSettings, type Amenity, type Enquiry, type EnquiryStatus, type WebsiteSettings,
} from '../../api/website';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { AMENITY_ICONS, amenityIcon } from '../../constants/amenityIcons';
import { formatCurrency, formatDateTime } from '../../utils/helper';

type Tab = 'enquiries' | 'branding' | 'prices' | 'contact' | 'amenities';

/** Staff side of the public website: enquiries from the contact form, prices, contact details and amenities. */
export const WebsiteAdmin = () => {
    const { can } = useAuth();
    const canManage = can('website:manage');
    const canEnquiries = can('enquiries:manage');
    const tabs: { id: Tab; label: string }[] = [
        ...(canEnquiries ? [{ id: 'enquiries' as const, label: 'Enquiries' }] : []),
        ...(canManage ? [
            { id: 'branding' as const, label: 'Branding' },
            { id: 'prices' as const, label: 'Prices' },
            { id: 'contact' as const, label: 'Contact details' },
            { id: 'amenities' as const, label: 'Amenities' },
        ] : []),
    ];
    const [params, setParams] = useSearchParams();
    const tab = tabs.find((x) => x.id === params.get('tab'))?.id ?? tabs[0]?.id;
    const { data: counts } = useEnquiries('NEW', canEnquiries);
    const newCount = counts?.counts.NEW ?? 0;

    return (
        <DashboardLayout
            title="Website"
            icon={Globe}
            actions={
                <Link to="/" target="_blank" className="flex items-center gap-1 rounded-lg p-2 text-sm text-muted-foreground hover:bg-muted" aria-label="Open the website">
                    <ExternalLink size={18} /> <span className="hidden sm:inline">Open website</span>
                </Link>
            }
        >
            <p className="mb-5 max-w-3xl text-sm text-muted-foreground">
                The public website shows the master plan with each plot's live status from Properties, plus what you set here.
                Changes appear on the website within about 20 seconds.
            </p>
            <div role="tablist" aria-label="Website settings" className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
                {tabs.map((x) => (
                    <button
                        key={x.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === x.id}
                        onClick={() => setParams({ tab: x.id }, { replace: true })}
                        className={`-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === x.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                    >
                        {x.label}
                        {x.id === 'enquiries' && newCount > 0 && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs text-danger">{newCount} new</span>}
                    </button>
                ))}
            </div>
            {tab === 'enquiries' && <Enquiries />}
            {tab === 'branding' && <BrandingTab />}
            {tab === 'prices' && <Prices />}
            {tab === 'contact' && <ContactDetails />}
            {tab === 'amenities' && <Amenities />}
        </DashboardLayout>
    );
};

/* -------------------------------- enquiries -------------------------------- */

const STATUS_LABEL: Record<EnquiryStatus, string> = { NEW: 'New', CONTACTED: 'Contacted', CLOSED: 'Closed' };
const STATUS_STYLE: Record<EnquiryStatus, string> = { NEW: 'bg-danger/10 text-danger', CONTACTED: 'bg-warning/10 text-warning', CLOSED: 'bg-muted text-muted-foreground' };
const intl = (phone: string) => phone.replace(/\D/g, '').replace(/^0/, '92');

const Enquiries = () => {
    const [filter, setFilter] = useState<EnquiryStatus | undefined>('NEW');
    const { data, isLoading, error } = useEnquiries(filter);
    const counts = data?.counts ?? {};
    const all = (counts.NEW ?? 0) + (counts.CONTACTED ?? 0) + (counts.CLOSED ?? 0);
    const filters: [EnquiryStatus | undefined, string, number][] = [
        ['NEW', 'New', counts.NEW ?? 0], ['CONTACTED', 'Contacted', counts.CONTACTED ?? 0], ['CLOSED', 'Closed', counts.CLOSED ?? 0], [undefined, 'All', all],
    ];
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
                {filters.map(([s, label, n]) => (
                    <button
                        key={label}
                        type="button"
                        aria-pressed={filter === s}
                        onClick={() => setFilter(s)}
                        className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${filter === s ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground'}`}
                    >
                        {label} <span className="opacity-75">({n})</span>
                    </button>
                ))}
            </div>
            {error && <p className="text-sm text-danger">{errorMessage(error)}</p>}
            {isLoading && <p className="text-muted-foreground">Loading…</p>}
            {data && data.items.length === 0 && (
                <Card className="p-8 text-center text-muted-foreground">
                    {filter === 'NEW' ? 'No new enquiries. Messages from the website contact form appear here.' : 'Nothing here.'}
                </Card>
            )}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {data?.items.map((e) => <EnquiryCard key={e.id} e={e} />)}
            </div>
        </div>
    );
};

const EnquiryCard = ({ e }: { e: Enquiry }) => {
    const update = useUpdateEnquiry();
    const [note, setNote] = useState(e.staffNote ?? '');
    const noteChanged = note.trim() !== (e.staffNote ?? '');
    const plot = e.property;
    return (
        <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-lg font-semibold text-foreground">{e.name}</h3>
                    <p className="text-sm text-muted-foreground">{formatDateTime(e.createdAt)}</p>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[e.status]}`}>{STATUS_LABEL[e.status]}</span>
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Mobile</dt>
                <dd className="flex flex-wrap items-center gap-3">
                    <span className="font-medium text-foreground">{e.phone.replace(/^(\d{4})/, '$1-')}</span>
                    <a href={`tel:+${intl(e.phone)}`} className="inline-flex items-center gap-1 text-primary hover:underline"><Phone size={14} /> Call</a>
                    <a href={`https://wa.me/${intl(e.phone)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><MessageCircle size={14} /> WhatsApp</a>
                </dd>
                <dt className="text-muted-foreground">Wants</dt>
                <dd className="text-foreground">{e.interest === 'BUY_PLOT' ? 'To buy a plot' : 'A site visit'} · reach by <b>{e.contactVia === 'WHATSAPP' ? 'WhatsApp' : 'phone call'}</b></dd>
                {plot && (
                    <>
                        <dt className="text-muted-foreground">Plot</dt>
                        <dd><Link to={`/properties/${plot.id}`} className="text-primary hover:underline">Plot {plot.block ? `${plot.block}-` : ''}{plot.number}</Link> <span className="text-muted-foreground">· {plot.size} marla · now {plot.status}</span></dd>
                    </>
                )}
            </dl>
            {e.message && <p className="mt-3 whitespace-pre-line rounded-lg bg-muted p-3 text-sm text-foreground">{e.message}</p>}
            <div className="mt-4 space-y-2">
                <label className="block text-xs font-medium text-muted-foreground" htmlFor={`note-${e.id}`}>Staff note</label>
                <div className="flex gap-2">
                    <input
                        id={`note-${e.id}`}
                        value={note}
                        onChange={(ev) => setNote(ev.target.value)}
                        placeholder="e.g. Called, visit on Saturday"
                        className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                    />
                    {noteChanged && <Button variant="secondary" loading={update.isPending} onClick={() => update.mutate({ id: e.id, staffNote: note.trim() || null })}>Save</Button>}
                </div>
                {e.handledBy && <p className="text-xs text-muted-foreground">Last updated by {e.handledBy.name}</p>}
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
                {e.status !== 'CONTACTED' && <Button variant={e.status === 'NEW' ? 'primary' : 'secondary'} loading={update.isPending && update.variables?.status === 'CONTACTED'} onClick={() => update.mutate({ id: e.id, status: 'CONTACTED' })}>Mark contacted</Button>}
                {e.status !== 'CLOSED' && <Button variant="secondary" loading={update.isPending && update.variables?.status === 'CLOSED'} onClick={() => update.mutate({ id: e.id, status: 'CLOSED' })}>Close</Button>}
                {e.status !== 'NEW' && <Button variant="ghost" onClick={() => update.mutate({ id: e.id, status: 'NEW' })}>Reopen</Button>}
            </div>
            {update.error && <p className="mt-2 text-sm text-danger">{errorMessage(update.error)}</p>}
        </Card>
    );
};

/* --------------------------------- branding --------------------------------- */

const BrandingTab = () => {
    const { data, isLoading } = useWebsiteSettings();
    if (isLoading || !data) return <p className="text-muted-foreground">Loading…</p>;
    return (
        <div className="max-w-4xl space-y-6">
            <BrandingForm s={data} />
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <AssetCard
                    kind="logo"
                    title="Logo"
                    hint="Square works best, at least 256 × 256. PNG, JPG, WebP or SVG, up to 512 KB. Shown on the menu, sign-in page, website and receipts (PDF slips need PNG or JPG)."
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                />
                <AssetCard
                    kind="favicon"
                    title="Browser-tab icon"
                    hint="The small icon in the browser tab. A square PNG (64 × 64 or larger), SVG or ICO. Without one, the default icon is used."
                    accept="image/png,image/svg+xml,image/x-icon,.ico"
                />
            </div>
        </div>
    );
};

const BrandingForm = ({ s }: { s: WebsiteSettings }) => {
    const save = useSaveWebsiteSettings();
    const [siteTitle, setSiteTitle] = useState(s.siteTitle);
    const [tagline, setTagline] = useState(s.tagline);
    const [saved, setSaved] = useState(false);
    const { data: brand } = useBranding();
    const shown = siteTitle.trim() || brand?.companyName || 'Your society';
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                save.mutate({ siteTitle: siteTitle.trim(), tagline: tagline.trim() }, { onSuccess: () => setSaved(true) });
            }}
        >
            <Card className="space-y-4 p-6">
                <TextField
                    label="Site title"
                    value={siteTitle}
                    maxLength={80}
                    onChange={(e) => { setSiteTitle(e.target.value); setSaved(false); }}
                    placeholder={brand?.companyName || 'e.g. Motorway City Samundri'}
                    helperText="Shown in the browser tab, the menu, the sign-in page and the website. Empty uses the company name from Settings."
                />
                <TextField
                    label="Tagline"
                    value={tagline}
                    maxLength={200}
                    onChange={(e) => { setTagline(e.target.value); setSaved(false); }}
                    placeholder="e.g. Residential plots on the Motorway, with easy installments"
                    helperText="One sentence. Google and WhatsApp/Facebook link previews show it under the title."
                />
                <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
                    <p className="text-xs text-muted-foreground">Browser tab preview</p>
                    <p className="mt-1 truncate font-medium text-foreground">Payments · {shown}</p>
                </div>
                {save.error && <p role="alert" className="text-sm text-danger">{errorMessage(save.error)}</p>}
                {saved && <p role="status" className="text-sm text-success">Saved.</p>}
                <Button type="submit" loading={save.isPending}>Save title and tagline</Button>
            </Card>
        </form>
    );
};

const AssetCard = ({ kind, title, hint, accept }: { kind: BrandAsset; title: string; hint: string; accept: string }) => {
    const { data: brand } = useBranding();
    const upload = useUploadBrandAsset();
    const remove = useRemoveBrandAsset();
    const input = useRef<HTMLInputElement>(null);
    const [error, setError] = useState<string | null>(null);
    const url = kind === 'logo' ? brand?.logoUrl : brand?.faviconUrl;

    const onPick = (file: File | undefined) => {
        if (input.current) input.current.value = '';
        if (!file) return;
        if (file.size > 512 * 1024) { setError('That image is over 512 KB. Please use a smaller one.'); return; }
        setError(null);
        upload.mutate({ kind, file }, { onError: (e) => setError(errorMessage(e)) });
    };

    return (
        <Card className="flex flex-col gap-4 p-6">
            <h3 className="font-semibold text-foreground">{title}</h3>
            <div className="flex items-center gap-4">
                <div className="flex size-20 shrink-0 items-center justify-center rounded-xl border border-dashed border-border bg-muted/40">
                    {url ? <img src={url} alt={`Current ${title.toLowerCase()}`} className="max-h-16 max-w-16 object-contain" /> : <ImageUp size={28} className="text-muted-foreground" />}
                </div>
                <p className="text-sm text-muted-foreground">{hint}</p>
            </div>
            <input ref={input} type="file" accept={accept} className="hidden" onChange={(e) => onPick(e.target.files?.[0])} />
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <div className="mt-auto flex flex-wrap gap-2">
                <Button type="button" loading={upload.isPending} onClick={() => input.current?.click()}>{url ? 'Replace' : 'Upload'}</Button>
                {url && <Button type="button" variant="ghost" loading={remove.isPending} onClick={() => remove.mutate(kind)}><Trash2 size={16} /> Remove</Button>}
            </div>
        </Card>
    );
};

/* --------------------------------- prices ---------------------------------- */

const Prices = () => {
    const { data, isLoading } = useWebsiteSettings();
    if (isLoading || !data) return <p className="text-muted-foreground">Loading…</p>;
    // Filled once from the server; after a save it keeps what was typed (and its "Saved" message).
    return <PricesForm s={data} />;
};

const PricesForm = ({ s }: { s: WebsiteSettings }) => {
    const save = useSaveWebsiteSettings();
    const [rate, setRate] = useState(String(Number(s.defaultRatePerMarla)));
    const [corner, setCorner] = useState(String(Number(s.defaultCornerPremium)));
    const [park, setPark] = useState(String(Number(s.defaultParkFacePremium)));
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const r = Number(rate) || 0, c = Number(corner) || 0, p = Number(park) || 0;

    const onSubmit = (e: FormEvent) => {
        e.preventDefault();
        const bad = !/^\d{1,12}(\.\d{1,2})?$/.test(rate.trim()) ? 'Enter the rate per marla in rupees.'
            : [corner, park].some((v) => !/^\d{1,3}(\.\d{1,2})?$/.test(v.trim()) || Number(v) > 100) ? 'Premiums are percentages from 0 to 100.' : null;
        setError(bad);
        setSaved(false);
        if (bad) return;
        save.mutate({ defaultRatePerMarla: rate.trim(), defaultCornerPremium: corner.trim(), defaultParkFacePremium: park.trim() }, { onSuccess: () => setSaved(true) });
    };

    return (
        <form onSubmit={onSubmit} className="grid max-w-4xl grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="space-y-4 p-6">
                <TextField label="Price per marla (PKR)" inputMode="decimal" value={rate} onChange={(e) => { setRate(e.target.value); setSaved(false); }} helperText="0 hides prices and the installment calculator on the website." />
                <TextField label="Corner plot premium (%)" inputMode="decimal" value={corner} onChange={(e) => { setCorner(e.target.value); setSaved(false); }} />
                <TextField label="Park-facing premium (%)" inputMode="decimal" value={park} onChange={(e) => { setPark(e.target.value); setSaved(false); }} />
                <p className="text-xs text-muted-foreground">These are also pre-filled in the booking form. Plots already sold keep their own price.</p>
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                {save.error && <p role="alert" className="text-sm text-danger">{errorMessage(save.error)}</p>}
                {saved && <p role="status" className="text-sm text-success">Saved. The website shows the new prices within about 20 seconds.</p>}
                <Button type="submit" loading={save.isPending}>Save prices</Button>
            </Card>
            <Card className="p-6">
                <h3 className="mb-3 font-semibold text-foreground">How prices show on the website</h3>
                <table className="w-full text-sm">
                    <tbody>
                        {[
                            ['5 marla, standard', 5 * r],
                            [`5 marla, corner (+${c}%)`, 5 * r * (1 + c / 100)],
                            [`10 marla, park facing (+${p}%)`, 10 * r * (1 + p / 100)],
                            [`10 marla, corner & park (+${c + p}%)`, 10 * r * (1 + (c + p) / 100)],
                        ].map(([label, v]) => (
                            <tr key={String(label)} className="border-b border-border/50">
                                <td className="py-2 text-muted-foreground">{label}</td>
                                <td className="py-2 text-right font-medium tabular-nums text-foreground">{r ? formatCurrency(Number(v)) : 'Ask the office'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Card>
        </form>
    );
};

/* ----------------------------- contact details ----------------------------- */

const ContactDetails = () => {
    const { data, isLoading } = useWebsiteSettings();
    if (isLoading || !data) return <p className="text-muted-foreground">Loading…</p>;
    return <ContactForm s={data} />;
};

const ContactForm = ({ s }: { s: WebsiteSettings }) => {
    const save = useSaveWebsiteSettings();
    const [form, setForm] = useState({
        companyPhone: s.companyPhone, companyWhatsapp: s.companyWhatsapp, companyEmail: s.companyEmail,
        companyAddress: s.companyAddress, companyAddressUr: s.companyAddressUr, officeHours: s.officeHours, officeHoursUr: s.officeHoursUr,
    });
    const [sameWa, setSameWa] = useState(!s.companyWhatsapp || s.companyWhatsapp === s.companyPhone);
    const [saved, setSaved] = useState(false);
    const field = (k: keyof typeof form) => ({
        value: form[k],
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => { setForm((f) => ({ ...f, [k]: e.target.value })); setSaved(false); },
    });

    return (
        <form
            className="max-w-4xl space-y-6"
            onSubmit={(e) => {
                e.preventDefault();
                const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as typeof form;
                save.mutate({ ...trimmed, companyWhatsapp: sameWa ? trimmed.companyPhone : trimmed.companyWhatsapp }, { onSuccess: () => setSaved(true) });
            }}
        >
            <Card className="grid grid-cols-1 gap-4 p-6 md:grid-cols-2">
                <TextField label="Phone" {...field('companyPhone')} placeholder="0300-1234567" />
                <div>
                    <TextField label="WhatsApp" {...field('companyWhatsapp')} placeholder="0300-1234567" disabled={sameWa} value={sameWa ? form.companyPhone : form.companyWhatsapp} />
                    <label className="mt-2 flex items-center gap-2 text-sm text-foreground">
                        <input type="checkbox" checked={sameWa} onChange={(e) => { setSameWa(e.target.checked); setSaved(false); }} className="h-4 w-4 accent-(--primary)" />
                        Same number as the phone
                    </label>
                </div>
                <div className="md:col-span-2"><TextField label="Email" type="email" {...field('companyEmail')} placeholder="info@example.com" helperText="Shown on the website. New enquiries are also emailed here." /></div>
            </Card>
            <Card className="grid grid-cols-1 gap-4 p-6 md:grid-cols-2">
                <TextField label="Address (English)" {...field('companyAddress')} placeholder="Main Road Okara Bypass, Okara" />
                <div dir="rtl"><TextField label="پتا (اردو)" {...field('companyAddressUr')} placeholder="مین روڈ اوکاڑہ بائی پاس، اوکاڑہ" /></div>
                <TextField label="Office hours (English)" {...field('officeHours')} placeholder="Mon–Sat, 10:00 am to 6:00 pm" />
                <div dir="rtl"><TextField label="دفتری اوقات (اردو)" {...field('officeHoursUr')} placeholder="پیر تا ہفتہ، صبح 10 بجے سے شام 6 بجے تک" /></div>
                <p className="text-xs text-muted-foreground md:col-span-2">If the Urdu version is empty, the website shows the English one.</p>
            </Card>
            {save.error && <p role="alert" className="text-sm text-danger">{errorMessage(save.error)}</p>}
            {saved && <p role="status" className="text-sm text-success">Saved. The website shows the new details within about 20 seconds.</p>}
            <Button type="submit" loading={save.isPending}>Save contact details</Button>
        </form>
    );
};

/* --------------------------------- amenities -------------------------------- */

const Amenities = () => {
    const { data: items = [], isLoading, error } = useAmenitiesAdmin();
    const save = useSaveAmenity();
    const reorder = useReorderAmenities();
    const remove = useDeleteAmenity();
    const [editing, setEditing] = useState<Amenity | 'new' | null>(null);
    const [deleting, setDeleting] = useState<Amenity | null>(null);

    const move = (i: number, dir: -1 | 1) => {
        const ids = items.map((a) => a.id);
        const j = i + dir;
        [ids[i], ids[j]] = [ids[j]!, ids[i]!];
        reorder.mutate(ids);
    };

    return (
        <div className="max-w-4xl space-y-4">
            <div className="flex items-center justify-between gap-4">
                <p className="text-sm text-muted-foreground">Shown on the website in this order. Hidden ones stay here but don't show.</p>
                <Button onClick={() => setEditing('new')} className="flex shrink-0 items-center gap-2"><Plus size={18} /> Add amenity</Button>
            </div>
            {error && <p className="text-sm text-danger">{errorMessage(error)}</p>}
            {isLoading && <p className="text-muted-foreground">Loading…</p>}
            <Card className="divide-y divide-border">
                {items.map((a, i) => {
                    const Icon = amenityIcon(a.icon);
                    return (
                        <div key={a.id} className={`flex items-center gap-3 p-3 ${a.isActive ? '' : 'opacity-50'}`}>
                            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon size={20} /></span>
                            <div className="min-w-0 flex-1">
                                <p className="font-medium text-foreground">{a.nameEn}{!a.isActive && <span className="ml-2 text-xs text-muted-foreground">(hidden)</span>}</p>
                                {a.nameUr && <p className="text-sm text-muted-foreground" dir="rtl" style={{ textAlign: 'left' }}>{a.nameUr}</p>}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                                <IconBtn label="Move up" disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)}><ArrowUp size={16} /></IconBtn>
                                <IconBtn label="Move down" disabled={i === items.length - 1 || reorder.isPending} onClick={() => move(i, 1)}><ArrowDown size={16} /></IconBtn>
                                <IconBtn label={a.isActive ? 'Hide from website' : 'Show on website'} onClick={() => save.mutate({ id: a.id, input: { isActive: !a.isActive } })}>
                                    {a.isActive ? <Eye size={16} /> : <EyeOff size={16} />}
                                </IconBtn>
                                <IconBtn label={`Edit ${a.nameEn}`} onClick={() => setEditing(a)}><Pencil size={16} /></IconBtn>
                                <IconBtn label={`Delete ${a.nameEn}`} danger onClick={() => setDeleting(a)}><Trash2 size={16} /></IconBtn>
                            </div>
                        </div>
                    );
                })}
                {!isLoading && items.length === 0 && <p className="p-6 text-center text-muted-foreground">No amenities yet.</p>}
            </Card>
            {(reorder.error || save.error) && <p className="text-sm text-danger">{errorMessage(reorder.error ?? save.error)}</p>}

            <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add amenity' : 'Edit amenity'} maxWidth="lg">
                {editing && <AmenityForm amenity={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
            </Modal>
            <Modal isOpen={!!deleting} onClose={() => { remove.reset(); setDeleting(null); }} title={`Delete "${deleting?.nameEn}"?`} maxWidth="md">
                <p className="text-sm text-muted-foreground">It's removed from the website. To take it off only for a while, hide it instead.</p>
                {remove.error && <p className="mt-3 text-sm text-danger">{errorMessage(remove.error)}</p>}
                <div className="mt-4 flex gap-3 border-t border-border pt-4">
                    <Button variant="secondary" className="flex-1" onClick={() => setDeleting(null)}>Cancel</Button>
                    <Button variant="danger" className="flex-1" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}>Delete</Button>
                </div>
            </Modal>
        </div>
    );
};

const IconBtn = ({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) => (
    <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={onClick}
        className={`rounded-lg p-2 text-muted-foreground transition-colors disabled:opacity-30 ${danger ? 'hover:bg-danger/10 hover:text-danger' : 'hover:bg-muted hover:text-foreground'}`}
    >
        {children}
    </button>
);

const AmenityForm = ({ amenity, onDone }: { amenity: Amenity | null; onDone: () => void }) => {
    const save = useSaveAmenity();
    const [nameEn, setNameEn] = useState(amenity?.nameEn ?? '');
    const [nameUr, setNameUr] = useState(amenity?.nameUr ?? '');
    const [icon, setIcon] = useState(amenity?.icon ?? 'check');
    const [error, setError] = useState<string | null>(null);
    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                if (!nameEn.trim()) { setError('Enter the name in English.'); return; }
                save.mutate({ id: amenity?.id, input: { nameEn: nameEn.trim(), nameUr: nameUr.trim(), icon } }, { onSuccess: onDone });
            }}
        >
            <TextField label="Name (English)" value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="e.g. Jogging track" required />
            <div dir="rtl"><TextField label="نام (اردو)" value={nameUr} onChange={(e) => setNameUr(e.target.value)} placeholder="مثال: جاگنگ ٹریک" /></div>
            <fieldset>
                <legend className="mb-2 text-sm font-medium text-foreground">Icon</legend>
                <div className="grid grid-cols-8 gap-2 sm:grid-cols-11">
                    {Object.entries(AMENITY_ICONS).map(([key, Icon]) => (
                        <button
                            key={key}
                            type="button"
                            aria-label={key.replace(/-/g, ' ')}
                            aria-pressed={icon === key}
                            title={key.replace(/-/g, ' ')}
                            onClick={() => setIcon(key)}
                            className={`grid aspect-square place-items-center rounded-lg border ${icon === key ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:text-foreground'}`}
                        >
                            <Icon size={18} />
                        </button>
                    ))}
                </div>
            </fieldset>
            {(error || save.error) && <p role="alert" className="text-sm text-danger">{error ?? errorMessage(save.error)}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" className="flex-1" onClick={onDone}>Cancel</Button>
                <Button type="submit" className="flex-1" loading={save.isPending}>{amenity ? 'Save' : 'Add amenity'}</Button>
            </div>
        </form>
    );
};

export default WebsiteAdmin;
