import { useState } from 'react';
import { Download, ExternalLink, File, FileImage, FileText, Share2, Trash2 } from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import { fetchDocumentFile } from '../../api/queries';
import { errorMessage } from '../../api/client';
import type { Document } from '../../types/types';
import { formatDate } from '../../utils/helper';

interface ViewDocumentModalProps {
    document: Document | null;
    onClose: () => void;
    /** Shown only to users who may delete documents. */
    onDelete?: (doc: Document) => void;
    /** Shown only to users who may change documents. */
    onToggleShare?: (doc: Document) => void;
    deleting?: boolean;
    deleteError?: string | null;
}

const fileIcon = (doc: Document) => {
    if (doc.mimeType === 'application/pdf') return <FileText size={48} className="text-danger" />;
    if (doc.mimeType?.startsWith('image/')) return <FileImage size={48} className="text-primary" />;
    return <File size={48} className="text-muted-foreground" />;
};

const fileSize = (bytes?: number | null) =>
    !bytes ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/**
 * The API needs the access token, so files are fetched as a Blob and opened
 * from a temporary object URL rather than linked directly.
 */
export const ViewDocumentModal = ({ document: doc, onClose, onDelete, onToggleShare, deleting, deleteError }: ViewDocumentModalProps) => {
    const [busy, setBusy] = useState<'view' | 'download' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);

    const close = () => {
        setError(null);
        setConfirmDelete(false);
        onClose();
    };

    const open = async (mode: 'view' | 'download') => {
        if (!doc?.id) return;
        setBusy(mode);
        setError(null);
        // Open the tab now, while the click still counts as a user action; pop-up blockers stop it after an await.
        const tab = mode === 'view' ? window.open('', '_blank') : null;
        try {
            const url = URL.createObjectURL(await fetchDocumentFile(doc.id));
            if (tab) {
                tab.location.href = url;
            } else {
                const a = window.document.createElement('a');
                a.href = url;
                a.download = doc.name;
                a.click();
            }
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch (err) {
            tab?.close();
            setError(errorMessage(err));
        } finally {
            setBusy(null);
        }
    };

    return (
        <Modal isOpen={!!doc} onClose={close} title="Document" maxWidth="md">
            {doc && (
                <div className="text-center">
                    <div className="mb-4 flex justify-center">{fileIcon(doc)}</div>
                    <h3 className="mb-2 break-all text-lg font-bold text-foreground">{doc.name}</h3>
                    <div className="space-y-1 text-sm text-muted-foreground">
                        <p>{doc.type}{doc.size ? ` · ${fileSize(doc.size)}` : ''}</p>
                        <p>Uploaded {formatDate(doc.uploadedAt)}{doc.uploadedBy ? ` by ${doc.uploadedBy}` : ''}</p>
                        <p className={doc.sharedWithOwner ? 'text-success' : ''}>
                            {doc.sharedWithOwner ? "Shared with the plot's owner (customer portal)" : 'Office only'}
                        </p>
                    </div>
                    {onToggleShare && (
                        <button
                            type="button"
                            onClick={() => onToggleShare(doc)}
                            className="mt-2 inline-flex items-center gap-1 text-sm text-primary hover:underline"
                        >
                            <Share2 size={14} /> {doc.sharedWithOwner ? 'Stop sharing with the owner' : 'Share with the owner'}
                        </button>
                    )}

                    {(error || deleteError) && (
                        <p role="alert" className="mt-4 text-sm text-danger">{error || deleteError}</p>
                    )}

                    <div className="mt-6 flex gap-3 border-t border-border pt-6">
                        <Button onClick={() => void open('view')} loading={busy === 'view'} className="flex-1">
                            <ExternalLink size={18} className="mr-2" />
                            Open
                        </Button>
                        <Button variant="secondary" onClick={() => void open('download')} loading={busy === 'download'} className="flex-1">
                            <Download size={18} className="mr-2" />
                            Download
                        </Button>
                    </div>

                    {onDelete && (
                        <div className="mt-4">
                            {confirmDelete ? (
                                <div className="flex items-center justify-center gap-2 text-sm">
                                    <span className="text-foreground">Delete this document?</span>
                                    <Button variant="danger" loading={deleting} onClick={() => onDelete(doc)}>Delete</Button>
                                    <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Keep</Button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setConfirmDelete(true)}
                                    className="inline-flex items-center gap-1 text-sm text-danger hover:underline"
                                >
                                    <Trash2 size={14} /> Delete document
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
};
