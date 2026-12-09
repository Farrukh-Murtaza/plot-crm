import type { Permission } from '../auth/permissions.js';

declare global {
    namespace Express {
        interface Request {
            /** Set by the `authenticate` middleware. */
            user?: {
                id: string;
                name: string;
                /** STAFF or CUSTOMER: which side of the app this login belongs to. */
                kind: 'STAFF' | 'CUSTOMER';
                isAdmin: boolean;
                roleId: string;
                roleName: string;
                permissions: readonly Permission[];
                personId: string | null;
                mustChangePassword: boolean;
            };
        }
    }
}

export {};
