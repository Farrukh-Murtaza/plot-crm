import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ExternalLink, Mail } from 'lucide-react';
import { Button, Modal, TextField } from '../../../../components/ui';
import { downloadSlip, useEmailSlip } from '../../../../api/queries';
import { errorMessage } from '../../../../api/client';
import type { Payment } from '../../../../types/types';
import { formatCurrency, formatDate } from '../../../../utils/helper';

interface SlipModalProps {
    payment: Payment | null;
    propertyId: string;
    /** The owner's email on file, pre-filled for sending. */
    defaultEmail?: string;
    canEmail: boolean;
    onClose: () => void;
}

/** One payment's slip: open it to print, download the PDF, or email it to the customer. */
export const SlipModal = ({ payment, propertyId, defaultEmail, canEmail, onClose }: SlipModalProps) => {
    const email = useEmailSlip();
    const [to, setTo] = useState(defaultEmail ?? '');
    const [downloading, setDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState<string | null>(null);

    const close = () => {
        email.reset();
        setDownloadError(null);
        onClose();
    };

    return (
        <Modal isOpen={!!payment} onClose={close} title={payment ? `Payment Slip ${payment.receiptNo}` : ''} maxWidth="md">
            {payment && (
                <div className="space-y-5">
                    <div className="rounded-lg bg-muted p-4 text-sm">
                        <p className="font-medium text-foreground">{payment.description}</p>
                        <p className="text-muted-foreground">
                            {formatDate(payment.date)} · {formatCurrency(payment.amount)}
                            {payment.status !== 'paid' && <span className="ml-1 text-warning">· {payment.status}: the slip says it's not yet received</span>}
                        </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <Link to={`/payments/${payment.id}/receipt`} target="_blank">
                            <Button variant="secondary" className="w-full"><ExternalLink size={16} className="mr-2" /> View &amp; Print</Button>
                        </Link>
                        <Button
                            variant="secondary"
                            loading={downloading}
                            onClick={async () => {
                                setDownloading(true);
                                setDownloadError(null);
                                try {
                                    await downloadSlip({ id: payment.id!, receiptNo: payment.receiptNo });
                                } catch (err) {
                                    setDownloadError(errorMessage(err));
                                } finally {
                                    setDownloading(false);
                                }
                            }}
                        >
                            <Download size={16} className="mr-2" /> Download PDF
                        </Button>
                    </div>
                    {downloadError && <p role="alert" className="text-sm text-danger">{downloadError}</p>}

                    {canEmail && (
                        <form
                            className="space-y-3 border-t border-border pt-4"
                            onSubmit={(e) => {
                                e.preventDefault();
                                email.mutate({ paymentId: payment.id!, propertyId, to: to.trim() || undefined });
                            }}
                        >
                            <TextField
                                label="Email the slip to"
                                type="email"
                                value={to}
                                onChange={(e) => { setTo(e.target.value); email.reset(); }}
                                placeholder="customer@example.com"
                                helperText={defaultEmail ? undefined : 'No email on file for this customer. Type one, or add it to their details.'}
                            />
                            <Button type="submit" loading={email.isPending} disabled={!to.trim()}>
                                <Mail size={16} className="mr-2" /> Send Slip
                            </Button>
                            {email.data && (
                                <p role="status" className="text-sm text-success">
                                    {email.data.delivered === 'smtp'
                                        ? `Sent to ${email.data.to}.`
                                        : `Email isn't set up on the server yet, so it was saved for checking instead of sent: ${email.data.file}`}
                                </p>
                            )}
                            {email.error && <p role="alert" className="text-sm text-danger">{errorMessage(email.error)}</p>}
                        </form>
                    )}
                </div>
            )}
        </Modal>
    );
};
