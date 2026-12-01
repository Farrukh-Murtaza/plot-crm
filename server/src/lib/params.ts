import type { Request } from 'express';
import { badRequest } from './errors.js';

/** A required route parameter as a plain string (e.g. `/:id`). */
export function idParam(req: Request, name = 'id'): string {
    const value = req.params[name];
    if (typeof value !== 'string' || value.length === 0 || value.length > 64) throw badRequest(`Invalid ${name}`);
    return value;
}
