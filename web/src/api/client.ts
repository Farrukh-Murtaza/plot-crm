/**
 * Fetch wrapper for the app's API.
 *
 * - The access token lives in memory only (never localStorage), so a script
 *   injected into the page can't read a long-lived credential.
 * - The refresh token is an httpOnly cookie the browser sends to /api/auth.
 * - On a 401, the client refreshes once and retries the request. Concurrent
 *   401s share a single refresh call, because the server rotates the refresh
 *   token on every use and treats reuse of an old one as theft.
 */

const BASE = import.meta.env.VITE_API_URL ?? '/api';

export class ApiError extends Error {
    readonly status: number;
    readonly details?: unknown;

    constructor(status: number, message: string, details?: unknown) {
        super(message);
        this.status = status;
        this.details = details;
    }

    /** Field-level messages from a 400 "Validation failed" response, joined for display. */
    get fullMessage(): string {
        if (Array.isArray(this.details) && this.details.length) {
            return this.details
                .map((d: { path?: string; message?: string }) => (d.path ? `${d.path}: ${d.message}` : d.message))
                .join('\n');
        }
        return this.message;
    }
}

export interface Session {
    accessToken: string;
    expiresIn: number;
    user: AuthUser;
}

/** Which side of the app a login belongs to. The role itself is roleId / roleName. */
export type Role = 'STAFF' | 'CUSTOMER';

export interface AuthUser {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: Role;
    roleId: string;
    roleName: string;
    isAdmin: boolean;
    personId: string | null;
    mustChangePassword: boolean;
    permissions: string[];
}

let accessToken: string | null = null;
let refreshing: Promise<Session | null> | null = null;
/** Told about every new session (or sign-out) so the auth context stays in sync. */
let onSessionChange: (session: Session | null) => void = () => {};

export const setSessionListener = (listener: (session: Session | null) => void) => {
    onSessionChange = listener;
};

export const applySession = (session: Session | null) => {
    accessToken = session?.accessToken ?? null;
    onSessionChange(session);
};

async function parse(res: Response): Promise<unknown> {
    if (res.status === 204) return null;
    const text = await res.text();
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

async function raw(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (init.body !== undefined && !headers.has('content-type')) headers.set('content-type', 'application/json');
    if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);
    return fetch(`${BASE}${path}`, { ...init, headers, credentials: 'include' });
}

const REFRESH_RETRIES = 2;

/** Uses the refresh cookie to get a new access token. Resolves null if not signed in. */
export function refreshSession(): Promise<Session | null> {
    refreshing ??= (async () => {
        try {
            // Only a 401 means "not signed in". A server error or a dropped connection is
            // retried, so a passing hiccup doesn't sign the user out.
            for (let attempt = 0; ; attempt++) {
                try {
                    const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' });
                    if (res.ok || res.status < 500 || attempt >= REFRESH_RETRIES) {
                        const session = res.ok ? ((await res.json()) as Session) : null;
                        applySession(session);
                        return session;
                    }
                } catch {
                    if (attempt >= REFRESH_RETRIES) {
                        applySession(null);
                        return null;
                    }
                }
                await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
            }
        } finally {
            refreshing = null;
        }
    })();
    return refreshing;
}

/** Sends the request; on a 401, refreshes the session once and retries. Throws ApiError if not ok. */
async function send(path: string, init: RequestInit): Promise<Response> {
    let res = await raw(path, init);

    const isAuthCall = path.startsWith('/auth/login') || path.startsWith('/auth/refresh');
    if (res.status === 401 && !isAuthCall && (await refreshSession())) {
        res = await raw(path, init);
    }

    if (!res.ok) {
        const err = (await parse(res)) as { error?: string; details?: unknown } | null;
        throw new ApiError(res.status, err?.error ?? `Request failed (${res.status})`, err?.details);
    }
    return res;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    return (await parse(await send(path, init))) as T;
}

const json = (method: string, body?: unknown): RequestInit => ({
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
    get: <T>(path: string) => request<T>(path),
    post: <T>(path: string, body?: unknown) => request<T>(path, json('POST', body ?? {})),
    put: <T>(path: string, body?: unknown) => request<T>(path, json('PUT', body ?? {})),
    patch: <T>(path: string, body?: unknown) => request<T>(path, json('PATCH', body ?? {})),
    delete: <T = void>(path: string) => request<T>(path, { method: 'DELETE' }),
    /** POSTs a file as the request body, with its own content type. */
    upload: <T>(path: string, file: File) =>
        request<T>(path, { method: 'POST', body: file, headers: { 'content-type': file.type || 'application/octet-stream' } }),
    /** A file the API serves (needs the access token, so it can't be a plain link). */
    blob: async (path: string) => (await send(path, {})).blob(),
};

/** Builds "?a=1&b=2", skipping empty values. */
export const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '' && value !== 'all') search.set(key, String(value));
    }
    const s = search.toString();
    return s ? `?${s}` : '';
};

/** A message suitable for showing the user. */
export const errorMessage = (err: unknown): string =>
    err instanceof ApiError ? err.fullMessage : err instanceof Error ? err.message : 'Something went wrong';
