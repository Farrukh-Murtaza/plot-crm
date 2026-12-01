/**
 * Normalises a Pakistani mobile number to digits with country code:
 * "+92 300 1234567", "0300-1234567", "923001234567" → "923001234567".
 * Other formats are returned as plain digits.
 */
export function normalizePhone(input: string): string {
    const digits = input.replace(/\D/g, '');
    if (digits.startsWith('0092')) return digits.slice(2);
    if (digits.startsWith('03') && digits.length === 11) return '92' + digits.slice(1);
    if (digits.startsWith('3') && digits.length === 10) return '92' + digits;
    return digits;
}
