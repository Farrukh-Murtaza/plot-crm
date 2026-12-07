import { PAYMENT_METHODS, PAYMENT_TYPES } from '../constants/payment';
import type { PropertyDetail, SavedReport } from '../types/types';
import { formatCurrency, formatDate } from './helper';
import { downloadXlsx } from './xlsx';

export interface ReportResult {
    columns: string[];
    /** Cells are display strings; `rightAligned` marks the numeric columns. */
    rows: string[][];
    rightAligned: number[];
    summary: { label: string; value: string }[];
}

const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
    list.find((item) => item.value === value)?.label ?? value;

const ownerName = (p: PropertyDetail) => (p.owner ? `${p.owner.title} ${p.owner.name}` : '—');

const todayISO = () => new Date().toISOString().slice(0, 10);

const inventory = (report: SavedReport, properties: PropertyDetail[]): ReportResult => {
    const rows = properties.filter(
        (p) => !report.propertyStatus || report.propertyStatus === 'all' || p.status === report.propertyStatus
    );
    const value = rows.reduce((sum, p) => sum + (p.financialData?.totalAmount ?? 0), 0);
    const paid = rows.reduce((sum, p) => sum + (p.financialData?.totalPaid ?? 0), 0);

    return {
        columns: ['Property #', 'Block', 'Street', 'Size (Marla)', 'Status', 'Owner', 'Total Price', 'Paid', 'Pending'],
        rightAligned: [6, 7, 8],
        rows: rows.map((p) => [
            p.number,
            p.block,
            p.street,
            p.size,
            p.status,
            ownerName(p),
            formatCurrency(p.financialData?.totalAmount ?? 0),
            formatCurrency(p.financialData?.totalPaid ?? 0),
            formatCurrency(p.financialData?.pendingAmount ?? 0),
        ]),
        summary: [
            { label: 'Properties', value: String(rows.length) },
            { label: 'Total Value', value: formatCurrency(value) },
            { label: 'Collected', value: formatCurrency(paid) },
            { label: 'Outstanding', value: formatCurrency(Math.max(value - paid, 0)) },
        ],
    };
};

const payments = (report: SavedReport, properties: PropertyDetail[]): ReportResult => {
    const all = properties
        .flatMap((p) => p.payments.map((payment) => ({ payment, property: p })))
        .filter(({ payment }) => (!report.from || payment.date >= report.from) && (!report.to || payment.date <= report.to))
        .sort((a, b) => b.payment.date.localeCompare(a.payment.date));

    const sum = (status: string) =>
        all.filter(({ payment }) => payment.status === status).reduce((total, { payment }) => total + payment.amount, 0);

    return {
        columns: ['Date', 'Receipt', 'Property', 'Customer', 'Description', 'Type', 'Method', 'Status', 'Amount'],
        rightAligned: [8],
        rows: all.map(({ payment, property }) => [
            formatDate(payment.date),
            payment.receiptNo,
            `#${property.number}`,
            ownerName(property),
            payment.description,
            labelOf(PAYMENT_TYPES, payment.type),
            labelOf(PAYMENT_METHODS, payment.method),
            payment.status,
            formatCurrency(payment.amount),
        ]),
        summary: [
            { label: 'Payments', value: String(all.length) },
            { label: 'Received', value: formatCurrency(sum('paid')) },
            { label: 'Pending', value: formatCurrency(sum('pending')) },
            { label: 'Overdue', value: formatCurrency(sum('overdue')) },
            ...(all.some(({ payment }) => payment.status === 'void') ? [{ label: 'Void (not counted)', value: formatCurrency(sum('void')) }] : []),
        ],
    };
};

const customers = (properties: PropertyDetail[]): ReportResult => {
    const byPerson = new Map<string, { name: string; cnic: string; phone: string; numbers: string[]; value: number; paid: number }>();

    properties.forEach((p) => {
        if (!p.owner?.id) return;
        const row = byPerson.get(p.owner.id) ?? {
            name: `${p.owner.title} ${p.owner.name}`,
            cnic: p.owner.cnic,
            phone: p.owner.phone,
            numbers: [],
            value: 0,
            paid: 0,
        };
        row.numbers.push(`#${p.number}`);
        row.value += p.financialData?.totalAmount ?? 0;
        row.paid += p.financialData?.totalPaid ?? 0;
        byPerson.set(p.owner.id, row);
    });

    const list = [...byPerson.values()].sort((a, b) => b.value - b.paid - (a.value - a.paid));
    const value = list.reduce((s, r) => s + r.value, 0);
    const paid = list.reduce((s, r) => s + r.paid, 0);

    return {
        columns: ['Customer', 'CNIC', 'Phone', 'Properties', 'Total Value', 'Paid', 'Pending'],
        rightAligned: [4, 5, 6],
        rows: list.map((r) => [
            r.name,
            r.cnic,
            r.phone,
            r.numbers.join(', '),
            formatCurrency(r.value),
            formatCurrency(r.paid),
            formatCurrency(Math.max(r.value - r.paid, 0)),
        ]),
        summary: [
            { label: 'Customers with property', value: String(list.length) },
            { label: 'Total Value', value: formatCurrency(value) },
            { label: 'Collected', value: formatCurrency(paid) },
            { label: 'Outstanding', value: formatCurrency(Math.max(value - paid, 0)) },
        ],
    };
};

const installments = (properties: PropertyDetail[]): ReportResult => {
    const today = todayISO();

    const list = properties
        .filter((p) => p.installmentPlan)
        .map((p) => {
            const plan = p.installmentPlan!;
            const status =
                plan.pendingInstallments <= 0 || !plan.nextDueDate
                    ? 'Completed'
                    : plan.nextDueDate < today
                        ? 'Overdue'
                        : 'Upcoming';
            return { p, plan, status };
        })
        .sort((a, b) => (a.plan.nextDueDate ?? '9999').localeCompare(b.plan.nextDueDate ?? '9999'));

    const total = (status: string) =>
        list.filter((r) => r.status === status).reduce((s, r) => s + (r.plan.nextDueAmount ?? 0), 0);

    return {
        columns: ['Property', 'Customer', 'Frequency', 'Paid / Total', 'Installment', 'Next Due', 'Next Amount', 'Status'],
        rightAligned: [4, 6],
        rows: list.map(({ p, plan, status }) => [
            `#${p.number}`,
            ownerName(p),
            plan.installmentType,
            `${plan.paidInstallments} / ${plan.totalInstallments}`,
            formatCurrency(plan.installmentAmount),
            plan.nextDueDate ? formatDate(plan.nextDueDate) : '—',
            plan.nextDueAmount ? formatCurrency(plan.nextDueAmount) : '—',
            status,
        ]),
        summary: [
            { label: 'Plans', value: String(list.length) },
            { label: 'Overdue', value: `${list.filter((r) => r.status === 'Overdue').length} · ${formatCurrency(total('Overdue'))}` },
            { label: 'Upcoming', value: `${list.filter((r) => r.status === 'Upcoming').length} · ${formatCurrency(total('Upcoming'))}` },
            { label: 'Completed', value: String(list.filter((r) => r.status === 'Completed').length) },
        ],
    };
};

export const runReport = (report: SavedReport, properties: PropertyDetail[]): ReportResult => {
    switch (report.type) {
        case 'inventory': return inventory(report, properties);
        case 'payments': return payments(report, properties);
        case 'customers': return customers(properties);
        case 'installments': return installments(properties);
    }
};

/** RFC 4180 quoting; also stops spreadsheet apps from treating cells starting with = + - @ as formulas. */
const csvCell = (value: string) => {
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const downloadCsv = (filename: string, result: ReportResult) => {
    const lines = [result.columns, ...result.rows].map((row) => row.map(csvCell).join(','));
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    link.click();
    URL.revokeObjectURL(url);
};

/** Excel copy of a report: money columns become real numbers so they can be added up. */
export const downloadExcel = (filename: string, result: ReportResult) => {
    const toNumber = (v: string) => {
        const n = Number(v.replace(/[^0-9.-]/g, ''));
        return v.trim() && /\d/.test(v) && Number.isFinite(n) ? n : v;
    };
    const rows = result.rows.map((row) => row.map((v, i) => (result.rightAligned.includes(i) ? toNumber(v) : v)));
    downloadXlsx(filename, filename, result.columns, rows);
};
