/**
 * The public website (no sign-in) and its staff side: prices, contact
 * details, amenities and enquiries. Amounts are decimal strings.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './client';
import type { Money } from './types';
import { loadSettings, useSettings } from '../data/settings';

export type PublicPlotStatus = 'available' | 'booked' | 'hold';

export interface PublicPlot {
    number: string;
    block: string;
    street: string;
    size: string;
    widthFt: Money;
    lengthFt: Money;
    isCorner: boolean;
    isParkFace: boolean;
    isFortyFeet: boolean;
    status: PublicPlotStatus;
    price: Money | null;
}

export interface PublicAmenity {
    id: string;
    nameEn: string;
    nameUr: string;
    icon: string;
}

export interface PublicSite {
    company: { name: string; siteTitle: string; tagline: string; phone: string; whatsapp: string; email: string; address: string; addressUr: string; hours: string; hoursUr: string };
    pricing: { ratePerMarla: Money; cornerPremium: Money; parkFacePremium: Money };
    amenities: PublicAmenity[];
    plots: PublicPlot[];
    updatedAt: string;
}

export interface EnquiryInput {
    name: string;
    phone: string;
    interest: 'BUY_PLOT' | 'SITE_VISIT';
    contactVia: 'PHONE' | 'WHATSAPP';
    message?: string;
    plotNumber?: string;
    /** Honeypot: always empty for people. */
    website?: string;
}

const PUBLIC_KEY = ['public-site'] as const;

/** Plot availability is re-read every 20 seconds and when the tab regains focus, so bookings show up live. */
export const usePublicSite = () =>
    useQuery({
        queryKey: PUBLIC_KEY,
        queryFn: () => api.get<PublicSite>('/public/site'),
        refetchInterval: 20_000,
        refetchOnWindowFocus: true,
    });

export const useSubmitEnquiry = () =>
    useMutation({ mutationFn: (input: EnquiryInput) => api.post<{ ok: true }>('/public/enquiries', input) });

/* ---------------------------------- staff ---------------------------------- */

export interface WebsiteSettings {
    defaultRatePerMarla: Money;
    defaultCornerPremium: Money;
    defaultParkFacePremium: Money;
    companyPhone: string;
    companyWhatsapp: string;
    companyEmail: string;
    companyAddress: string;
    companyAddressUr: string;
    officeHours: string;
    officeHoursUr: string;
    siteTitle: string;
    tagline: string;
}

export interface Amenity extends PublicAmenity {
    sortOrder: number;
    isActive: boolean;
}

export type EnquiryStatus = 'NEW' | 'CONTACTED' | 'CLOSED';

export interface Enquiry {
    id: string;
    name: string;
    phone: string;
    interest: EnquiryInput['interest'];
    contactVia: EnquiryInput['contactVia'];
    message: string | null;
    status: EnquiryStatus;
    staffNote: string | null;
    createdAt: string;
    updatedAt: string;
    property: { id: string; number: string; block: string; size: string; status: string } | null;
    handledBy: { name: string } | null;
}

const STAFF_KEY = ['website'] as const;

const useInvalidate = () => {
    const qc = useQueryClient();
    return () => Promise.all([
        qc.invalidateQueries({ queryKey: STAFF_KEY }),
        qc.invalidateQueries({ queryKey: PUBLIC_KEY }),
        qc.invalidateQueries({ queryKey: BRANDING_KEY }),
    ]);
};

export const useWebsiteSettings = (enabled = true) =>
    useQuery({ queryKey: [...STAFF_KEY, 'settings'], queryFn: () => api.get<WebsiteSettings>('/website/settings'), enabled });

export const useSaveWebsiteSettings = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: (input: Partial<WebsiteSettings>) => api.patch<WebsiteSettings>('/website/settings', input),
        // The rates are also the booking form's defaults: refresh this browser's copy of the settings.
        onSuccess: () => Promise.all([invalidate(), loadSettings().catch(() => undefined)]),
    });
};

export const useAmenitiesAdmin = (enabled = true) =>
    useQuery({ queryKey: [...STAFF_KEY, 'amenities'], queryFn: () => api.get<Amenity[]>('/website/amenities'), enabled });

export const useSaveAmenity = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: ({ id, input }: { id?: string; input: Partial<Pick<Amenity, 'nameEn' | 'nameUr' | 'icon' | 'isActive'>> }) =>
            id ? api.patch<Amenity>(`/website/amenities/${id}`, input) : api.post<Amenity>('/website/amenities', input),
        onSuccess: invalidate,
    });
};

export const useDeleteAmenity = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: (id: string) => api.delete(`/website/amenities/${id}`), onSuccess: invalidate });
};

export const useReorderAmenities = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: (ids: string[]) => api.post<Amenity[]>('/website/amenities/reorder', { ids }), onSuccess: invalidate });
};

export const useEnquiries = (status: EnquiryStatus | undefined, enabled = true) =>
    useQuery({
        queryKey: [...STAFF_KEY, 'enquiries', status ?? 'all'],
        queryFn: () => api.get<{ items: Enquiry[]; counts: Partial<Record<EnquiryStatus, number>> }>(`/website/enquiries${qs({ status })}`),
        enabled,
        refetchInterval: 60_000,
    });

export const useUpdateEnquiry = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: ({ id, ...input }: { id: string; status?: EnquiryStatus; staffNote?: string | null }) => api.patch<Enquiry>(`/website/enquiries/${id}`, input),
        onSuccess: invalidate,
    });
};

/* --------------------------------- branding --------------------------------- */

export interface Branding {
    /** Browser-tab title and the name shown in headers (falls back to the company name). */
    siteTitle: string;
    companyName: string;
    tagline: string;
    logoUrl: string | null;
    faviconUrl: string | null;
}

const BRANDING_KEY = ['branding'] as const;

/** Title, tagline, logo and favicon: public, so the sign-in page and 404 can show them too. */
export const useBranding = () =>
    useQuery({ queryKey: BRANDING_KEY, queryFn: () => api.get<Branding>('/public/branding'), staleTime: 5 * 60_000 });

export type BrandAsset = 'logo' | 'favicon';

export const useUploadBrandAsset = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: ({ kind, file }: { kind: BrandAsset; file: File }) => api.upload<Branding>(`/website/assets/${kind}`, file),
        onSuccess: invalidate,
    });
};

export const useRemoveBrandAsset = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: (kind: BrandAsset) => api.delete(`/website/assets/${kind}`), onSuccess: invalidate });
};

/**
 * The society's name for any page (sign-in, 404, menus): the site title, else
 * the company name, else this browser's copy of the settings.
 */
export const useCompanyName = () => {
    const { data } = useBranding();
    const local = useSettings().companyName;
    return data?.siteTitle || data?.companyName || local;
};
