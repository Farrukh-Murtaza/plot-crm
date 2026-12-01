import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileSpreadsheet, Printer, Undo2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, TextField, Textarea } from '../../components/ui';
import { useReverseVoucher, useVoucher } from '../../api/accounting';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { useAuth } from '../../auth/useAuth';
import { useSettings } from '../../data/settings';
import { formatDate, todayISO } from '../../utils/helper';
import { entryNo, formatAmount, SOURCE_LABELS } from '../../utils/accounting';
import { FullPageSpinner } from '../../auth/RequireAuth';

const REVERSIBLE = ['MANUAL', 'OPENING'];

export const VoucherDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { can } = useAuth();
    const settings = useSettings();
    const { data: v, isLoading, error } = useVoucher(id);
    const reverse = useReverseVoucher();
    const [reversing, setReversing] = useState(false);
    const [date, setDate] = useState(todayISO);
    const [reason, setReason] = useState('');

    if (isLoading) return <FullPageSpinner />;

    const totalDebit = v?.lines.reduce((s, l) => s + Number(l.debit), 0) ?? 0;
    const totalCredit = v?.lines.reduce((s, l) => s + Number(l.credit), 0) ?? 0;
    const canReverse = v && can('journal:write') && v.status === 'POSTED' && REVERSIBLE.includes(v.sourceType);

    return (
        <DashboardLayout
            title={v ? entryNo(v.entryNo) : 'Voucher'}
            icon={FileSpreadsheet}
            onBack={() => navigate(-1)}
            actions={
                <button type="button" onClick={() => window.print()} className="rounded-lg p-2 hover:bg-muted" aria-label="Print voucher" title="Print">
                    <Printer size={18} className="text-muted-foreground" />
                </button>
            }
        >
            {!v ? (
                <p className="text-danger">Couldn't load this voucher: {errorMessage(error)}</p>
            ) : (
                <>
                    <Card className="p-6 print:border-0 print:p-0 print:shadow-none">
                        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row">
                            <div>
                                <p className="hidden text-lg font-bold print:block">{settings.companyName}</p>
                                <h2 className="text-xl font-bold text-foreground">
                                    {v.sourceType === 'MANUAL' ? 'Journal Voucher' : SOURCE_LABELS[v.sourceType]}
                                </h2>
                                <p className="mt-1 text-foreground">{v.description}</p>
                                {v.reference && <p className="text-sm text-muted-foreground">Reference: {v.reference}</p>}
                            </div>
                            <div className="text-sm sm:text-right">
                                <p className="font-mono text-lg font-semibold text-foreground">{entryNo(v.entryNo)}</p>
                                <p className="text-muted-foreground">{formatDate(day(v.date)!)}</p>
                                {v.status === 'REVERSED' && (
                                    <p className="mt-1 inline-block rounded bg-danger/10 px-2 py-0.5 text-danger">
                                        Reversed{v.reversedBy && <> by <Link className="underline" to={`/vouchers/${v.reversedBy.id}`}>{entryNo(v.reversedBy.entryNo)}</Link></>}
                                    </p>
                                )}
                                {v.reversalOf && (
                                    <p className="mt-1 text-muted-foreground">
                                        Reverses <Link className="text-primary underline" to={`/vouchers/${v.reversalOf.id}`}>{entryNo(v.reversalOf.entryNo)}</Link>
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-border text-xs text-muted-foreground">
                                        <th className="px-3 py-2 text-left">Account</th>
                                        <th className="px-3 py-2 text-left">Customer / Plot</th>
                                        <th className="px-3 py-2 text-left">Memo</th>
                                        <th className="px-3 py-2 text-right">Debit</th>
                                        <th className="px-3 py-2 text-right">Credit</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {v.lines.map((l) => (
                                        <tr key={l.id} className="border-b border-border/50">
                                            <td className="px-3 py-2">
                                                <Link to={`/accounts/${l.account.id}`} className="hover:text-primary hover:underline">
                                                    <span className="font-mono text-muted-foreground">{l.account.code}</span> {l.account.name}
                                                </Link>
                                            </td>
                                            <td className="px-3 py-2 text-muted-foreground">
                                                {[l.person?.name, l.property && `Plot ${l.property.block ? `${l.property.block}-` : ''}${l.property.number}`].filter(Boolean).join(' · ') || '—'}
                                            </td>
                                            <td className="px-3 py-2 text-muted-foreground">{l.memo ?? ''}</td>
                                            <td className="px-3 py-2 text-right tabular-nums">{Number(l.debit) ? formatAmount(l.debit) : ''}</td>
                                            <td className="px-3 py-2 text-right tabular-nums">{Number(l.credit) ? formatAmount(l.credit) : ''}</td>
                                        </tr>
                                    ))}
                                    <tr className="font-semibold">
                                        <td className="px-3 py-2" colSpan={3}>Total</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{formatAmount(totalDebit)}</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{formatAmount(totalCredit)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <div className="mt-10 grid grid-cols-3 gap-6 text-center text-xs text-muted-foreground">
                            <div className="border-t border-border pt-1">Prepared by{v.createdByName ? `: ${v.createdByName}` : ''}</div>
                            <div className="border-t border-border pt-1">Checked by</div>
                            <div className="border-t border-border pt-1">Approved by</div>
                        </div>
                    </Card>

                    {v.status === 'POSTED' && !REVERSIBLE.includes(v.sourceType) && v.sourceType !== 'REVERSAL' && (
                        <p className="mt-4 text-sm text-muted-foreground print:hidden">
                            This voucher was posted automatically. To correct it, change the payment, sale or transfer it came from.
                        </p>
                    )}

                    {canReverse && (
                        <div className="mt-4 print:hidden">
                            <Button variant="secondary" onClick={() => setReversing(true)}>
                                <Undo2 size={16} className="mr-2" /> Reverse this voucher
                            </Button>
                        </div>
                    )}

                    <Modal isOpen={reversing} onClose={() => setReversing(false)} title={`Reverse ${entryNo(v.entryNo)}`} maxWidth="md">
                        <form
                            className="space-y-4"
                            onSubmit={(e) => {
                                e.preventDefault();
                                reverse.mutate(
                                    { id: v.id, date, reason: reason.trim() },
                                    { onSuccess: (rev) => { setReversing(false); navigate(`/vouchers/${rev.id}`); } },
                                );
                            }}
                        >
                            <p className="text-sm text-muted-foreground">
                                Posts a new voucher with every debit and credit swapped. Both stay in the books, so the history is kept.
                            </p>
                            <TextField label="Reversal date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                            <Textarea label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Posted to the wrong account" required />
                            {reverse.error && <p role="alert" className="text-sm text-danger">{errorMessage(reverse.error)}</p>}
                            <div className="flex gap-3 border-t border-border pt-4">
                                <Button type="button" variant="secondary" className="flex-1" onClick={() => setReversing(false)}>Cancel</Button>
                                <Button type="submit" variant="danger" className="flex-1" loading={reverse.isPending}>Reverse</Button>
                            </div>
                        </form>
                    </Modal>
                </>
            )}
        </DashboardLayout>
    );
};

export default VoucherDetail;
