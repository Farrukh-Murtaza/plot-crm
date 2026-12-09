import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';

const secret = new TextEncoder().encode(env.JWT_SECRET);
const ISSUER = 'plot-crm';
const AUDIENCE = 'plot-crm-api';

export interface AccessClaims {
    sub: string;
}

/** Short-lived (15 min default). Kept in memory by the web app, sent as `Authorization: Bearer …`. */
export async function signAccessToken(claims: AccessClaims) {
    const expiresIn = env.ACCESS_TOKEN_TTL_MINUTES * 60;
    const token = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(claims.sub)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(`${expiresIn}s`)
        .sign(secret);
    return { token, expiresIn };
}

/** Throws if the token is invalid or expired. */
export async function verifyAccessToken(token: string): Promise<AccessClaims> {
    const { payload } = await jwtVerify(token, secret, { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] });
    if (!payload.sub) throw new Error('Token has no subject');
    return { sub: payload.sub };
}
