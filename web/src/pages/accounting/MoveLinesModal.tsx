import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, Select, TextField } from '../../components/ui';
import { useAccounts, usePostVoucher, type ApiAccount, type LedgerRow } from '../../api/accounting';
import { errorMessage } from '../../api/client';
import { todayISO } from '../../utils/helper';
import { entryNo, formatAmount } from '../../utils/accounting';

interface Props {
    account: ApiAccount;
    lines: LedgerRow[];
    onClose: () => void;
    onDone: () => void;
}

/**
 * Moves several ledger lines to another head in one reclassification
 * voucher. Each line gets its own pair (out of this head, into the new one),
 * keeping its payee and work, so party and work totals stay right and every
 * original voucher can be traced.
 */
export const MoveLinesModal = ({ account, lines, onClose, onDone }: Props) => {
    const navigate = useNavigate();
    const { data: accounts = [] } = useAccounts();
    const post = usePostVoucher();
    const [targetId, setTargetId] = useState('');
    const [date, setDate] = useState(todayISO);
    const target = accounts.find((a) => a.id === targetId);
    const [description, setDescription] = useState('');

    const options = useMemo(
        () => accounts.filter((a) => !a.isGroup && a.isActive && a.id !== account.id).map((a) => ({ value: a.id, label: `${a.code} ${a.name}` })),
        [accounts, account.id],
    );
    const net = lines.reduce((s, l) => s + Number(l.debit) - Number(l.credit), 0);
    const defaultDescription = `Reclassify ${lines.length} entr${lines.length === 1 ? 'y' : 'ies'} from ${account.code} ${account.name}${target ? ` to ${target.code} ${target.name}` : ''}`;

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!targetId) return;
        post.mutate(
            {
                date,
                sourceType: 'MANUAL',
                description: (description.trim() || defaultDescription).slice(0, 300),
                lines: lines.flatMap((l) => {
                    const debit = Number(l.debit) > 0;
                    const amount = debit ? l.debit : l.credit;
                    const from = entryNo(l.entryNo);
                    const tags = { vendorId: l.vendor?.id, projectId: l.project?.id };
                    // A debit on this head is moved by crediting it here and debiting the new head (and the other way round).
                    return [
                        { accountId: targetId, ...(debit ? { debit: amount } : { credit: amount }), memo: `From ${from}: ${l.description}`.slice(0, 200), ...tags },
                        { accountId: account.id, ...(debit ? { credit: amount } : { debit: amount }), memo: `Moved to ${target?.code ?? ''} (${from})`, ...tags },
                    ];
                }),
            },
            { onSuccess: (v) => { onDone(); navigate(`/vouchers/${v.id}`); } },
        );
    };

    return (
        <Modal isOpen onClose={onClose} title={`Move ${lines.length} line${lines.length === 1 ? '' : 's'} to another head`} maxWidth="lg">
            <form onSubmit={submit} className="space-y-4">
                <p className="text-sm text-muted-foreground">
                    Posts one voucher that moves {formatAmount(Math.abs(net))} out of {account.code} {account.name}. The original vouchers stay as they
                    are, so the history is kept; payees and works go with each line.
                </p>
                <Select label="Move to head" value={targetId} onChange={(e) => setTargetId(e.target.value)} options={options} placeholder="Choose head" required />
                <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={defaultDescription} />
                {post.error && <p role="alert" className="text-sm text-danger">{errorMessage(post.error)}</p>}
                <div className="flex gap-3 border-t border-border pt-4">
                    <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button>
                    <Button type="submit" className="flex-1" loading={post.isPending} disabled={!targetId}>Post voucher</Button>
                </div>
            </form>
        </Modal>
    );
};
