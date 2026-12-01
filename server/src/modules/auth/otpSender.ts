import type { OtpChannel } from '../../generated/prisma/client.js';
import { isProduction } from '../../config/env.js';

/**
 * Delivers password-reset codes. Replace `sendOtp` with a real provider:
 * - email: Resend, Amazon SES, SMTP (nodemailer)…
 * - whatsapp: WhatsApp Cloud API / Twilio, using an approved OTP template
 *
 * In development the code is printed to the server console.
 */
export async function sendOtp(channel: OtpChannel, to: string, code: string): Promise<void> {
    if (!isProduction) {
        console.log(`[dev] password reset code for ${channel}:${to} → ${code}`);
        return;
    }
    // Never log the code in production.
    console.error(`OTP delivery for ${channel} is not configured (src/modules/auth/otpSender.ts); code not sent.`);
}
