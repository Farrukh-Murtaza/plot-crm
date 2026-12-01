import { useState } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { Select } from '../components/ui/Select';
import { DOCUMENT_ACCEPT, DOCUMENT_TYPES, MAX_DOCUMENT_MB, type DocumentType } from '../constants/document';

interface UploadDocumentFormProps {
    onSave: (input: { file: File; name: string; type: DocumentType; share: boolean }) => void;
    onCancel: () => void;
    isLoading?: boolean;
    error?: string | null;
}

const TYPE_OPTIONS = DOCUMENT_TYPES.map((t) => ({ value: t, label: t }));

export const UploadDocumentForm = ({ onSave, onCancel, isLoading, error: serverError }: UploadDocumentFormProps) => {
    const [file, setFile] = useState<File | null>(null);
    const [name, setName] = useState('');
    const [type, setType] = useState<DocumentType>('Allotment Letter');
    const [share, setShare] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const pick = (f: File | null) => {
        setError(null);
        if (f && !DOCUMENT_ACCEPT.split(',').includes(f.type)) {
            setError('Choose a PDF, JPG, PNG or WebP file.');
            f = null;
        } else if (f && f.size > MAX_DOCUMENT_MB * 1024 * 1024) {
            setError(`The file is larger than ${MAX_DOCUMENT_MB} MB.`);
            f = null;
        }
        setFile(f);
        if (f) setName(f.name);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!file) return setError('Choose a file.');
        if (!name.trim()) return setError('Enter a name for the document.');
        onSave({ file, name: name.trim(), type, share });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div>
                <label htmlFor="document-file" className="mb-1.5 block text-sm font-medium text-foreground">File</label>
                <input
                    id="document-file"
                    type="file"
                    accept={DOCUMENT_ACCEPT}
                    onChange={(e) => pick(e.target.files?.[0] ?? null)}
                    className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-medium file:text-primary-foreground hover:file:bg-primary-hover"
                />
                <p className="mt-1 text-xs text-muted-foreground">PDF, JPG, PNG or WebP, up to {MAX_DOCUMENT_MB} MB.</p>
            </div>

            <Select label="Document Type" value={type} onChange={(e) => setType(e.target.value as DocumentType)} options={TYPE_OPTIONS} placeholder="" />
            <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Allotment letter - Plot 12.pdf" />
            <label className="flex items-start gap-2 text-sm text-foreground">
                <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="mt-0.5 h-4 w-4 accent-(--primary)" />
                <span>
                    Share with the plot's owner
                    <span className="block text-xs text-muted-foreground">They can download it from the customer portal. Leave off for internal papers.</span>
                </span>
            </label>

            {(error || serverError) && <p role="alert" className="text-sm text-danger">{error || serverError}</p>}

            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">Cancel</Button>
                <Button type="submit" loading={isLoading} disabled={!file} className="flex-1">
                    <Upload size={18} className="mr-2" />
                    Upload
                </Button>
            </div>
        </form>
    );
};
