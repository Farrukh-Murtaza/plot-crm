import { useEffect, type ElementType } from 'react';
import { Home } from 'lucide-react';
import { useBranding, useCompanyName } from '../../api/website';

/**
 * The society's logo when one is uploaded (Website → Branding), else the
 * letter-badge with an icon used before.
 */
export const BrandMark = ({ size = 36, icon: Icon = Home, className = '' }: { size?: number; icon?: ElementType; className?: string }) => {
    const { data } = useBranding();
    const name = useCompanyName();
    if (data?.logoUrl) {
        return (
            <img
                src={data.logoUrl}
                alt={name || 'Logo'}
                style={{ width: size, height: size }}
                className={`block shrink-0 rounded-lg object-contain ${className}`}
            />
        );
    }
    return (
        <div
            style={{ width: size, height: size }}
            className={`flex shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground ${className}`}
        >
            <Icon size={Math.round(size * 0.55)} />
        </div>
    );
};

const setFavicon = (href: string) => {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
    }
    link.removeAttribute('type');
    link.href = href;
};

/** Keeps the browser-tab icon in step with Website → Branding. Mount once. */
export const BrandHead = () => {
    const { data } = useBranding();
    const favicon = data?.faviconUrl ?? '/favicon.svg';
    useEffect(() => { if (data) setFavicon(favicon); }, [data, favicon]);
    return null;
};

/** Browser-tab title for a page: "Payments · Society name" (just the name when page is empty). */
export const usePageTitle = (page?: string) => {
    const name = useCompanyName();
    useEffect(() => {
        const parts = [page, name].filter(Boolean);
        if (parts.length) document.title = parts.join(' · ');
    }, [page, name]);
};

/** Logo above the society's name on printed receipts and statements; nothing when none is uploaded. */
export const PrintLogo = () => {
    const { data } = useBranding();
    return data?.logoUrl ? <img src={data.logoUrl} alt="" className="mb-2 h-14 w-auto max-w-40 object-contain" /> : null;
};
