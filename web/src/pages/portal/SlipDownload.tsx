import { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadSlip } from '../../api/queries';
import { errorMessage } from '../../api/client';

/** Download icon for a customer's own payment slip (PDF). */
export const SlipDownload = ({ payment }: { payment: { id: string; receiptNo: string } }) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    return (
        <button
            type="button"
            disabled={busy}
            onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                    await downloadSlip(payment, true);
                } catch (err) {
                    setError(errorMessage(err));
                } finally {
                    setBusy(false);
                }
            }}
            className={`rounded p-1 hover:bg-primary/10 hover:text-primary disabled:opacity-50 ${error ? 'text-danger' : 'text-muted-foreground'}`}
            title={error ?? 'Download slip (PDF)'}
            aria-label={`Download slip ${payment.receiptNo}`}
        >
            <Download size={14} />
        </button>
    );
};
