import { PrintLogo } from '../../components/brand/Brand';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, Pencil, Printer } from 'lucide-react';
import { downloadSlip, usePaymentHistory, useReceipt } from '../../api/queries';
import { errorMessage } from '../../api/client';
import { num } from '../../api/mappers';
import { useSettings } from '../../data/settings';
import { FullPageSpinner } from '../../auth/RequireAuth';
import { Button, Modal } from '../../components/ui';
import { useAuth } from '../../auth/useAuth';
import { EditPaymentForm } from '../../forms/EditPaymentForm';
import { RevisionHistory } from '../../components/RevisionHistory';
import { PAYMENT_METHODS, PAYMENT_TYPES } from '../../constants/payment';
import { amountInWords } from '../../utils/amountInWords';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/helper';

const typeLabel = (t: string) => (t === 'transfer_fee' ? 'Transfer Fee' : PAYMENT_TYPES.find((x) => x.value === t)?.label ?? t);
const methodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;

const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="flex gap-2 border-b border-dashed border-neutral-300 py-1.5">
        <span className="w-40 shrink-0 text-neutral-500">{label}</span>
        <span className="font-medium text-neutral-900">{value}</span>
    </div>
);

/**
 * Printable payment receipt. Opens in its own tab from the payment list
 * (staff) or the portal (customer, own payments only).
 */
export const ReceiptPage = ({ asCustomer = false }: { asCustomer?: boolean }) => {
    const { id } = useParams<{ id: string }>();
    const { data: r, isLoading, error } = useReceipt(id, asCustomer);
    const settings = useSettings();
    const { can } = useAuth();
    const { data: history = [] } = usePaymentHistory(id, !asCustomer);
    // ?edit=1 (from a voucher's "Edit payment") opens the edit dialog straight away.
    const [search, setSearch] = useSearchParams();
    const editing = search.get('edit') === '1';
    const setEditing = (on: boolean) => setSearch((p) => { const n = new URLSearchParams(p); if (on) n.set('edit', '1'); else n.delete('edit'); return n; }, { replace: true });

    useEffect(() => {
        if (r) document.title = `Receipt ${r.payment.receiptNo}`;
    }, [r]);

    if (isLoading) return <FullPageSpinner />;
    if (!r) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-background p-6 text-center text-foreground">
                <p>Couldn't load this receipt: {errorMessage(error)}</p>
            </main>
        );
    }

    // The server's company details when set, otherwise this browser's Settings page.
    const company = r.company?.name ? r.company : {
        name: settings.companyName, phone: settings.companyPhone, email: settings.companyEmail, address: settings.companyAddress,
    };
    const { payment, property, account } = r;
    const person = payment.person;
    const amount = num(payment.amount);
    const plot = `${property.block ? `Block ${property.block}, ` : ''}Plot ${property.number}${property.street ? `, Street ${property.street}` : ''}`;

    return (
        <div className="min-h-screen bg-muted/40 py-8 print:bg-white print:py-0">
            <div className="mx-auto mb-4 flex max-w-2xl items-center justify-between px-4 print:hidden">
                <Button variant="secondary" onClick={() => (window.history.length > 1 ? window.history.back() : window.close())}>
                    <ArrowLeft size={16} className="mr-2" /> Back
                </Button>
                <div className="flex gap-2">
                    {!asCustomer && can('payments:edit') && r.payment.status !== 'void' && !r.payment.cancellationId && (
                        <Button variant="secondary" onClick={() => setEditing(true)}>
                            <Pencil size={16} className="mr-2" /> Edit
                        </Button>
                    )}
                    <DownloadButton paymentId={r.payment.id} receiptNo={r.payment.receiptNo} asCustomer={asCustomer} />
                    <Button onClick={() => window.print()}>
                        <Printer size={16} className="mr-2" /> Print
                    </Button>
                </div>
            </div>

            <article className="mx-auto max-w-2xl bg-white p-8 text-sm text-neutral-900 shadow-sm print:max-w-none print:p-0 print:shadow-none">
                <header className="flex items-start justify-between border-b-2 border-neutral-900 pb-4">
                    <div>
                        <PrintLogo />
                        <h1 className="text-2xl font-bold">{company.name}</h1>
                        {company.address && <p className="text-neutral-600">{company.address}</p>}
                        <p className="text-neutral-600">{[company.phone, company.email].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="text-right">
                        <p className="text-lg font-bold uppercase tracking-wide">Payment Receipt</p>
                        <p className="font-mono">{payment.receiptNo}</p>
                        <p className="text-neutral-600">{formatDate(payment.date)}</p>
                        {r.revisedAt && <p className="text-xs text-neutral-500">Revised {formatDate(r.revisedAt)}</p>}
                    </div>
                </header>

                {payment.status !== 'paid' && (
                    <p className="mt-4 rounded border border-neutral-900 p-2 text-center font-bold uppercase">
                        Not yet received: this payment is {payment.status}
                    </p>
                )}
                {payment.cancellationId && (
                    <p className="mt-4 rounded border border-neutral-900 p-2 text-center font-bold uppercase">
                        The booking this payment belonged to was cancelled
                    </p>
                )}

                <section className="mt-6">
                    <Row
                        label="Received from"
                        value={person ? `${person.title} ${person.name}` : '—'}
                    />
                    {person && (
                        <Row
                            label={person.fatherHusband === 'husband' ? 'Wife of' : 'Son / Daughter of'}
                            value={person.fatherHusbandName}
                        />
                    )}
                    {person && <Row label="CNIC" value={person.cnic} />}
                    <Row label="Plot" value={`${plot} (${property.size} Marla)`} />
                    <Row label="Payment for" value={`${typeLabel(payment.type)}: ${payment.description}`} />
                    <Row label="Method" value={methodLabel(payment.method)} />
                    {payment.notes && !asCustomer && <Row label="Notes" value={payment.notes} />}
                </section>

                <section className="mt-6 rounded border-2 border-neutral-900 p-4">
                    <div className="flex items-baseline justify-between">
                        <span className="font-medium">Amount received</span>
                        <span className="text-2xl font-bold">{formatCurrency(amount)}</span>
                    </div>
                    <p className="mt-1 italic text-neutral-700">{amountInWords(amount)}</p>
                </section>

                {account.totalAmount && !payment.cancellationId && (
                    <section className="mt-6">
                        <h2 className="mb-2 font-semibold">Plot account (as of today)</h2>
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="rounded bg-neutral-100 p-2">
                                <p className="text-xs text-neutral-500">Total price</p>
                                <p className="font-semibold">{formatCurrency(num(account.totalAmount))}</p>
                            </div>
                            <div className="rounded bg-neutral-100 p-2">
                                <p className="text-xs text-neutral-500">Paid</p>
                                <p className="font-semibold">{formatCurrency(num(account.totalPaid))}</p>
                            </div>
                            <div className="rounded bg-neutral-100 p-2">
                                <p className="text-xs text-neutral-500">Balance</p>
                                <p className="font-semibold">{formatCurrency(num(account.pendingAmount ?? '0'))}</p>
                            </div>
                        </div>
                    </section>
                )}

                <footer className="mt-12 flex items-end justify-between gap-8 text-xs text-neutral-600">
                    <div>
                        {r.recordedBy && <p>Received by: {r.recordedBy}</p>}
                        {r.voucherNo && <p>Voucher: {r.voucherNo}</p>}
                        <p>Printed {formatDateTime(new Date())}</p>
                    </div>
                    <div className="w-48 border-t border-neutral-900 pt-1 text-center">Authorised signature &amp; stamp</div>
                </footer>
            </article>

            {!asCustomer && history.length > 0 && (
                <div className="mx-auto mt-6 max-w-2xl px-4 print:hidden">
                    <RevisionHistory revisions={history} title="Changes to this payment" />
                </div>
            )}

            {!asCustomer && (
                <Modal isOpen={editing} onClose={() => setEditing(false)} title={`Edit payment ${payment.receiptNo}`} maxWidth="lg">
                    {editing && (
                        <EditPaymentForm
                            payment={{ ...payment, date: payment.date.slice(0, 10) }}
                            onDone={() => setEditing(false)}
                            onCancel={() => setEditing(false)}
                        />
                    )}
                </Modal>
            )}
        </div>
    );
};

const DownloadButton = ({ paymentId, receiptNo, asCustomer }: { paymentId: string; receiptNo: string; asCustomer: boolean }) => {
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState<string | null>(null);
    return (
        <Button
            variant="secondary"
            loading={busy}
            title={failed ?? undefined}
            onClick={async () => {
                setBusy(true);
                setFailed(null);
                try {
                    await downloadSlip({ id: paymentId, receiptNo }, asCustomer);
                } catch (err) {
                    setFailed(errorMessage(err));
                } finally {
                    setBusy(false);
                }
            }}
        >
            <Download size={16} className="mr-2" /> {failed ? 'Try again' : 'Download PDF'}
        </Button>
    );
};

export default ReceiptPage;
