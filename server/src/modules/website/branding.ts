/**
 * Site branding: the browser-tab title, tagline, logo and favicon, all edited
 * from Website → Branding. Read on every page load (title injection), so the
 * text part is cached briefly and refreshed whenever it is saved.
 */
import { prisma } from '../../lib/prisma.js';

export type AssetKind = 'logo' | 'favicon';
export const ASSET_KINDS: AssetKind[] = ['logo', 'favicon'];
export const MAX_ASSET_BYTES = 512 * 1024;

const isPng = (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const isJpeg = (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isWebp = (b: Buffer) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP';
const isIco = (b: Buffer) => b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0;
const isSvg = (b: Buffer) => /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(b.subarray(0, 2048).toString('utf8'));

/** What each kind accepts, checked against the file's own bytes, not just its name. */
export const ACCEPTED: Record<AssetKind, Record<string, (b: Buffer) => boolean>> = {
    logo: { 'image/png': isPng, 'image/jpeg': isJpeg, 'image/webp': isWebp, 'image/svg+xml': isSvg },
    favicon: { 'image/png': isPng, 'image/svg+xml': isSvg, 'image/x-icon': isIco, 'image/vnd.microsoft.icon': isIco },
};

export interface Branding {
    siteTitle: string;
    companyName: string;
    tagline: string;
    logoUrl: string | null;
    faviconUrl: string | null;
    /** For PDFs: pdfkit can only draw PNG and JPEG. */
    logoMime: string | null;
}

/** What the browser gets: everything except the PDF-only detail. */
export const publicBranding = async () => {
    const { logoMime: _mime, ...rest } = await getBranding();
    return rest;
};

let cache: { at: number; value: Branding } | null = null;
const TTL_MS = 60_000;

export function forgetBranding() {
    cache = null;
}

export async function getBranding(): Promise<Branding> {
    if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
    const [settings, assets] = await Promise.all([
        prisma.settings.findUnique({ where: { id: 1 }, select: { siteTitle: true, companyName: true, tagline: true } }),
        prisma.siteAsset.findMany({ select: { kind: true, mimeType: true, updatedAt: true } }),
    ]);
    const asset = (kind: AssetKind) => assets.find((a) => a.kind === kind);
    const url = (kind: AssetKind) => {
        const a = asset(kind);
        return a ? `/api/public/asset/${kind}?v=${a.updatedAt.getTime()}` : null;
    };
    const companyName = settings?.companyName ?? '';
    const value: Branding = {
        siteTitle: settings?.siteTitle || companyName,
        companyName,
        tagline: settings?.tagline ?? '',
        logoUrl: url('logo'),
        faviconUrl: url('favicon'),
        logoMime: asset('logo')?.mimeType ?? null,
    };
    cache = { at: Date.now(), value };
    return value;
}

/** The logo's bytes for PDFs, when it is a format pdfkit can draw. */
export async function logoForPdf(): Promise<Buffer | null> {
    const logo = await prisma.siteAsset.findUnique({ where: { kind: 'logo' } });
    return logo && ['image/png', 'image/jpeg'].includes(logo.mimeType) ? Buffer.from(logo.data) : null;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Puts the site's title, description, favicon and link-preview tags into the
 * app's index.html, so the first paint, search engines and WhatsApp/Facebook
 * previews show the society's name, not a placeholder.
 */
export function brandHtml(html: string, b: Branding, origin: string) {
    const title = escapeHtml(b.siteTitle || 'Welcome');
    const description = escapeHtml(b.tagline || (b.siteTitle ? `${b.siteTitle}: plots, master plan and contact details.` : ''));
    const image = b.logoUrl ? `${origin}${b.logoUrl}` : '';
    const tags = [
        description && `<meta name="description" content="${description}" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:title" content="${title}" />`,
        description && `<meta property="og:description" content="${description}" />`,
        `<meta property="og:url" content="${escapeHtml(origin)}/" />`,
        image && `<meta property="og:image" content="${escapeHtml(image)}" />`,
        `<meta name="twitter:card" content="summary" />`,
    ].filter(Boolean).join('\n    ');
    let out = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>\n    ${tags}`);
    if (b.faviconUrl) out = out.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="${escapeHtml(b.faviconUrl)}" />`);
    return out;
}
