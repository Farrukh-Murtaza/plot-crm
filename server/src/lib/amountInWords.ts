const ONES = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

/** 0–99 */
const twoDigits = (n: number) => (n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);

/** 0–999 */
const threeDigits = (n: number) => {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return [h ? `${ONES[h]} Hundred` : '', rest ? twoDigits(rest) : ''].filter(Boolean).join(' ');
};

/**
 * Rupees in words, Pakistani style (lakh / crore):
 * 1250000 → "Twelve Lakh Fifty Thousand Rupees Only".
 */
export function amountInWords(amount: number): string {
    const rupees = Math.floor(Math.abs(amount));
    const paisa = Math.round((Math.abs(amount) - rupees) * 100);
    if (rupees === 0 && paisa === 0) return 'Zero Rupees Only';

    const parts: string[] = [];
    let n = rupees;
    const crore = Math.floor(n / 10_000_000);
    n %= 10_000_000;
    const lakh = Math.floor(n / 100_000);
    n %= 100_000;
    const thousand = Math.floor(n / 1000);
    n %= 1000;

    // Above 99 crore, the crore part itself is read in lakh/thousand terms.
    if (crore) parts.push(`${crore > 99 ? amountInWords(crore).replace(/ Rupees Only$/, '') : twoDigits(crore)} Crore`);
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
    if (n) parts.push(threeDigits(n));

    const words = parts.length ? `${parts.join(' ')} Rupees` : '';
    const paisaWords = paisa ? `${words ? ' and ' : ''}${twoDigits(paisa)} Paisa` : '';
    return `${words}${paisaWords} Only`;
}
