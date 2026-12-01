import type { UserRole } from '../generated/prisma/client.js';

declare global {
    namespace Express {
        interface Request {
            /** Set by the `authenticate` middleware. */
            user?: {
                id: string;
                name: string;
                role: UserRole;
                personId: string | null;
                mustChangePassword: boolean;
            };
        }
    }
}

export {};
