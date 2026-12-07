import PDFDocument from 'pdfkit';
import { amountInWords } from '../../lib/amountInWords.js';
import { formatDate, formatDateTime } from '../../lib/dates.js';
import type { getReceipt } from './payments.service.js';

type Receipt = Awaited<ReturnType<typeof getReceipt>>;

const TYPE_LABEL: Record<string, string> = {
    installment: 'Installment', booking: 'Booking Fee', full_payment: 'Full Payment', penalty: 'Penalty',
    transfer_fee: 'Transfer Fee', maintenance: 'Monthly Dues', other: 'Other',
};
const METHOD_LABEL: Record<string, string> = { cash: 'Cash', bank_transfer: 'Bank Transfer', cheque: 'Cheque', online: 'Online' };

/** "Rs 250,000" (whole rupees, like the rest of the app; paisa shown when present). */
const rupees = (v: unknown) => {
    const n = Number(v ?? 0);
    return `Rs ${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
};

export const slipFileName = (r: Receipt) => `Payment-slip-${r.payment.receiptNo.replace(/[^\w-]/g, '_')}.pdf`;

/**
 * A5 payment slip: company, receipt no. and date, who paid for which plot,
 * the amount in figures and words, the plot account, and a signature line.
 * `forCustomer` leaves out internal details (voucher no., notes).
 */
export function renderSlip(r: Receipt, opts: { forCustomer?: boolean; companyFallback: string; logo?: Buffer | null }): Promise<Buffer> {
    const doc = new PDFDocument({ size: 'A5', margin: 36, info: { Title: `Payment slip ${r.payment.receiptNo}`, Author: r.company?.name ?? opts.companyFallback } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve, reject) => {
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
    });

    const { payment: p, property, account } = r;
    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    const company = r.company?.name || opts.companyFallback;
    const grey = '#555555';

    // Header: logo (if any), company name and contact details on the left; slip no. and date on the right.
    let textLeft = left;
    let logoBottom = 0;
    if (opts.logo) {
        try {
            doc.image(opts.logo, left, 34, { fit: [42, 42] });
            textLeft = left + 50;
            logoBottom = 34 + 42;
        } catch {
            /* unreadable image: leave it out */
        }
    }
    const textWidth = width * 0.6 - (textLeft - left);
    doc.font('Helvetica-Bold').fontSize(16).fillColor('#000').text(company, textLeft, 36, { width: textWidth });
    const contact = [r.company?.address, [r.company?.phone, r.company?.email].filter(Boolean).join(' · ')].filter(Boolean);
    doc.font('Helvetica').fontSize(8).fillColor(grey);
    for (const line of contact) doc.text(line!, textLeft, doc.y, { width: textWidth });
    const headerBottom = Math.max(doc.y, logoBottom);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#000').text('PAYMENT SLIP', left, 38, { width, align: 'right' });
    doc.font('Helvetica').fontSize(9).text(p.receiptNo, { width, align: 'right' });
    doc.fillColor(grey).text(formatDate(p.date), { width, align: 'right' });
    doc.y = Math.max(headerBottom, doc.y) + 8;
    doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(1.5).strokeColor('#000').stroke();
    doc.moveDown(0.8);

    const banner = (text: string) => {
        const y = doc.y;
        doc.rect(left, y, width, 20).lineWidth(1).strokeColor('#000').stroke();
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000').text(text.toUpperCase(), left, y + 6, { width, align: 'center' });
        doc.y = y + 28;
    };
    if (p.status === 'void') banner(p.bounced ? 'VOID: this cheque bounced' : 'VOID: this payment was cancelled');
    else if (p.status !== 'paid') banner(`Not yet received: this payment is ${p.status}`);
    if (p.cancellationId) banner('The booking this payment belonged to was cancelled');

    // Details
    const person = p.person;
    const plot = `${property.block ? `Block ${property.block}, ` : ''}Plot ${property.number}${property.street ? `, Street ${property.street}` : ''} (${property.size} Marla)`;
    const rows: [string, string][] = [
        ['Received from', person ? `${person.title} ${person.name}` : '-'],
        ...(person ? ([[person.fatherHusband === 'husband' ? 'Wife of' : 'Son / Daughter of', person.fatherHusbandName], ['CNIC', person.cnic]] as [string, string][]) : []),
        ['Plot', plot],
        ['Payment for', `${TYPE_LABEL[p.type] ?? p.type}: ${p.description}`],
        ['Method', METHOD_LABEL[p.method] ?? p.method],
        ...(!opts.forCustomer && p.notes ? ([['Notes', p.notes]] as [string, string][]) : []),
    ];
    for (const [label, value] of rows) {
        const y = doc.y;
        doc.font('Helvetica').fontSize(9).fillColor(grey).text(label, left, y, { width: 105 });
        doc.font('Helvetica-Bold').fillColor('#000').text(value, left + 110, y, { width: width - 110 });
        doc.y = Math.max(doc.y, y + 12) + 3;
        doc.moveTo(left, doc.y - 1).lineTo(left + width, doc.y - 1).dash(1.5, { space: 2 }).lineWidth(0.5).strokeColor('#bbbbbb').stroke().undash();
        doc.y += 3;
    }

    // Amount
    doc.moveDown(0.6);
    const boxY = doc.y;
    doc.rect(left, boxY, width, 52).lineWidth(1.5).strokeColor('#000').stroke();
    doc.font('Helvetica').fontSize(9).fillColor('#000').text('Amount received', left + 10, boxY + 10);
    doc.font('Helvetica-Bold').fontSize(16).text(rupees(p.amount), left, boxY + 8, { width: width - 10, align: 'right' });
    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#333').text(amountInWords(Number(p.amount)), left + 10, boxY + 32, { width: width - 20 });
    doc.y = boxY + 64;

    // Plot account
    if (account.totalAmount && !p.cancellationId) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text('Plot account (as of today)', left, doc.y);
        doc.moveDown(0.4);
        const y = doc.y;
        const col = width / 3;
        const cells: [string, unknown][] = [['Total price', account.totalAmount], ['Paid', account.totalPaid], ['Balance', account.pendingAmount ?? 0]];
        cells.forEach(([label, value], i) => {
            const x = left + i * col;
            doc.rect(x + 2, y, col - 4, 32).fillColor('#f2f2f2').fill();
            doc.font('Helvetica').fontSize(7.5).fillColor(grey).text(label, x + 2, y + 5, { width: col - 4, align: 'center' });
            doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#000').text(rupees(value), x + 2, y + 16, { width: col - 4, align: 'center' });
        });
        doc.y = y + 40;
    }

    // Footer, at the bottom of the page
    const footY = doc.page.height - doc.page.margins.bottom - 40;
    doc.font('Helvetica').fontSize(7.5).fillColor(grey);
    const lines = [
        r.recordedBy && `Received by: ${r.recordedBy}`,
        !opts.forCustomer && r.voucherNo && `Voucher: ${r.voucherNo}`,
        `Generated ${formatDateTime(new Date())}`,
    ].filter(Boolean) as string[];
    lines.forEach((line, i) => doc.text(line, left, footY + i * 10, { width: width / 2, lineBreak: false }));
    const sigX = left + width - 150;
    doc.moveTo(sigX, footY + 18).lineTo(left + width, footY + 18).lineWidth(0.8).strokeColor('#000').stroke();
    doc.text('Authorised signature & stamp', sigX, footY + 22, { width: 150, align: 'center', lineBreak: false });

    doc.end();
    return done;
}
