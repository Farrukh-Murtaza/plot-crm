import PDFDocument from 'pdfkit';
import { amountInWords } from '../../lib/amountInWords.js';
import { formatDate, formatDateTime } from '../../lib/dates.js';
import type { DuesBill } from './dues.service.js';

export interface BillCompany {
    name: string;
    address: string;
    phone: string;
    email: string;
    /** How and where to pay (Settings → Monthly dues). */
    note: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (period: string) => `${MONTHS[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`;
const rupees = (v: unknown) => `Rs ${Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const plotText = (p: DuesBill['plot']) =>
    `${p.block ? `Block ${p.block}, ` : ''}Plot ${p.number}${p.street ? `, Street ${p.street}` : ''} (${p.size} Marla)${p.project ? ` · ${p.project}` : ''}`;

export const duesBillsFileName = (period: string, single?: DuesBill) =>
    single ? `Dues-bill-${single.billNo.replace(/[^\w-]/g, '_')}.pdf` : `Dues-bills-${period}.pdf`;

const GREY = '#555555';
const HALF = 842 / 2; // A4 is 595 × 842 pt: two bills per page, cut in the middle.
const MARGIN = 32;

/**
 * Monthly dues bills on A4, two to a page with a dashed cut line between
 * them. Each shows the month's charge, earlier unpaid months, any advance,
 * the total payable by the due date, and how to pay.
 */
export function renderDuesBills(bills: DuesBill[], company: BillCompany, logo?: Buffer | null): Promise<Buffer> {
    const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, info: { Title: bills.length === 1 ? `Dues bill ${bills[0]!.billNo}` : 'Monthly dues bills', Author: company.name } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve, reject) => {
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
    });

    const generated = formatDateTime(new Date());
    bills.forEach((bill, i) => {
        const top = i % 2 === 0;
        if (top) doc.addPage();
        drawBill(doc, bill, company, logo ?? null, top ? 0 : HALF, generated);
        if (top && i + 1 < bills.length) {
            // The cut line between the two bills on this sheet.
            doc.moveTo(16, HALF).lineTo(595 - 16, HALF).dash(4, { space: 4 }).lineWidth(0.6).strokeColor('#999999').stroke().undash();
            doc.font('Helvetica').fontSize(6.5).fillColor('#999999').text('cut here', 0, HALF - 9, { width: 595, align: 'center', lineBreak: false });
        }
    });
    if (!bills.length) {
        doc.addPage();
        doc.font('Helvetica').fontSize(11).fillColor('#000').text('No bills to print.', MARGIN, MARGIN);
    }
    doc.end();
    return done;
}

function drawBill(doc: PDFKit.PDFDocument, b: DuesBill, company: BillCompany, logo: Buffer | null, y0: number, generated: string) {
    const left = MARGIN;
    const width = 595 - MARGIN * 2;
    const top = y0 + 26;

    // Header: logo + company on the left; bill no., dates on the right.
    let textLeft = left;
    if (logo) {
        try {
            doc.image(logo, left, top, { fit: [40, 40] });
            textLeft = left + 48;
        } catch {
            /* unreadable image: leave it out */
        }
    }
    const textWidth = width * 0.58 - (textLeft - left);
    doc.font('Helvetica-Bold').fontSize(14).fillColor('#000').text(company.name, textLeft, top, { width: textWidth });
    doc.font('Helvetica').fontSize(7.5).fillColor(GREY);
    for (const line of [company.address, [company.phone, company.email].filter(Boolean).join(' · ')].filter(Boolean)) {
        doc.text(line, textLeft, doc.y, { width: textWidth });
    }
    const headerBottom = Math.max(doc.y, top + 40);

    const rx = left + width * 0.58;
    const rw = width * 0.42;
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#000').text('MONTHLY DUES BILL', rx, top, { width: rw, align: 'right' });
    doc.font('Helvetica').fontSize(8.5).fillColor('#000').text(b.billNo, rx, doc.y + 1, { width: rw, align: 'right' });
    doc.fillColor(GREY).text(`For ${monthName(b.period)}`, rx, doc.y, { width: rw, align: 'right' });
    doc.font('Helvetica-Bold').fillColor('#000').text(`Due by ${formatDate(b.dueDate)}`, rx, doc.y, { width: rw, align: 'right' });

    let y = Math.max(headerBottom, doc.y) + 6;
    doc.moveTo(left, y).lineTo(left + width, y).lineWidth(1.2).strokeColor('#000').stroke();
    y += 8;

    // Who and which plot.
    const o = b.owner;
    const who: [string, string][] = [
        ['Bill to', `${o.title} ${o.name}`],
        [o.fatherHusband === 'husband' ? 'Wife of' : 'Son / Daughter of', o.fatherHusbandName],
        ['CNIC · Phone', `${o.cnic} · ${o.phone}`],
        ['Plot', plotText(b.plot)],
    ];
    for (const [label, value] of who) {
        doc.font('Helvetica').fontSize(8).fillColor(GREY).text(label, left, y, { width: 95 });
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000').text(value, left + 100, y - 0.5, { width: width - 100 });
        y = Math.max(doc.y, y + 11) + 2;
    }
    y += 4;

    // Charges.
    const amountX = left + width - 120;
    const row = (label: string, amount: string, bold = false) => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor('#000').text(label, left + 8, y, { width: amountX - left - 16 });
        doc.text(amount, amountX, y, { width: 112, align: 'right' });
        y = doc.y + 3;
        doc.moveTo(left, y - 1).lineTo(left + width, y - 1).lineWidth(0.4).strokeColor('#dddddd').stroke();
        y += 2;
    };
    doc.rect(left, y, width, 15).fillColor('#f2f2f2').fill();
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(GREY).text('DESCRIPTION', left + 8, y + 4.5);
    doc.text('AMOUNT', amountX, y + 4.5, { width: 112, align: 'right' });
    y += 19;
    row(`Maintenance dues, ${monthName(b.period)}: ${b.plot.size} marla × ${rupees(b.ratePerMarla)}`, rupees(b.charge));
    if (b.paidOnCharge.gt(0)) row(`Less: already paid toward ${monthName(b.period)}`, `(${rupees(b.paidOnCharge)})`);
    for (const a of b.arrears) row(`Arrears: ${monthName(a.period)} (unpaid)`, rupees(a.amount));
    if (b.advance.gt(0)) row('Paid in advance (credit on account)', `(${rupees(b.advance)})`);

    // Total box.
    y += 4;
    const payable = b.total.lt(0) ? 0 : Number(b.total);
    doc.rect(left, y, width, 38).lineWidth(1.2).strokeColor('#000').stroke();
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text(`Total payable by ${formatDate(b.dueDate)}`, left + 8, y + 7);
    doc.fontSize(14).text(rupees(payable), left, y + 5, { width: width - 8, align: 'right' });
    doc.font('Helvetica-Oblique').fontSize(7.5).fillColor('#333')
        .text(payable ? amountInWords(payable) : 'Nothing to pay: this month is already covered.', left + 8, y + 24, { width: width - 16 });
    y += 46;

    // How to pay.
    const note = company.note || (company.phone ? `Please pay at the society office. For questions call ${company.phone}.` : 'Please pay at the society office.');
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#000').text('How to pay', left, y);
    doc.font('Helvetica').fontSize(8).fillColor('#000').text(note, left, doc.y + 1, { width });
    doc.font('Helvetica').fontSize(7).fillColor(GREY)
        .text('Please quote the bill no. or plot no. when paying. Balance shown as of the date this bill was generated.', left, doc.y + 3, { width });

    // Footer at the bottom of this half.
    const footY = y0 + HALF - 30;
    doc.font('Helvetica').fontSize(7).fillColor(GREY).text(`Computer-generated bill · ${generated}`, left, footY, { width: width / 2, lineBreak: false });
    doc.moveTo(left + width - 140, footY + 2).lineTo(left + width, footY + 2).lineWidth(0.6).strokeColor('#000').stroke();
    doc.text('Accounts office', left + width - 140, footY + 5, { width: 140, align: 'center', lineBreak: false });
}
