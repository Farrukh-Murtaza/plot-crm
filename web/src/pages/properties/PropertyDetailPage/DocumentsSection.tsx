import { useState } from 'react';
import { ChevronDown, ChevronUp, Eye, FileText, Upload } from 'lucide-react';
import { Card } from '../../../components/ui';
import type { Document } from '../../../types/types';
import { formatDate } from '../../../utils/helper';

interface DocumentsSectionProps {
    documents: Document[];
    onSelect: (doc: Document) => void;
    onUpload?: () => void;
    expanded?: boolean;
}

const PREVIEW_COUNT = 3;

export const DocumentsSection = ({ documents, onSelect, onUpload, expanded = false }: DocumentsSectionProps) => {
    const [showAll, setShowAll] = useState(expanded);
    const displayedDocs = showAll ? documents : documents.slice(0, PREVIEW_COUNT);

    return (
        <Card className="p-6">
            <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <FileText size={16} className="text-primary" />
                    Documents ({documents.length})
                </h2>
                {onUpload && (
                    <button
                        type="button"
                        onClick={onUpload}
                        className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10 print:hidden"
                    >
                        <Upload size={14} /> Upload
                    </button>
                )}
            </div>

            <div className="space-y-2">
                {displayedDocs.map((doc) => (
                    <div
                        key={doc.id ?? doc.name}
                        className="flex items-center justify-between p-2 bg-muted rounded-lg hover:bg-muted/80 transition-colors cursor-pointer"
                        onClick={() => onSelect(doc)}
                    >
                        <div>
                            <p className="text-sm font-medium text-foreground">{doc.name}</p>
                            <p className="text-xs text-muted-foreground">
                                {doc.type} • {formatDate(doc.uploadedAt)}
                                {doc.sharedWithOwner && <span className="ml-1 text-success">• Shared</span>}
                            </p>
                        </div>
                        <button
                            type="button"
                            className="p-1 hover:bg-primary/10 rounded transition-colors"
                            aria-label={`View ${doc.name}`}
                        >
                            <Eye size={14} className="text-muted-foreground hover:text-primary" />
                        </button>
                    </div>
                ))}

                {documents.length === 0 && (
                    <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
                )}

                {documents.length > PREVIEW_COUNT && (
                    <button
                        type="button"
                        onClick={() => setShowAll((prev) => !prev)}
                        className="text-sm text-primary hover:text-primary-hover transition-colors flex items-center gap-1"
                    >
                        {showAll ? (
                            <>Show Less <ChevronUp size={14} /></>
                        ) : (
                            <>View All ({documents.length}) <ChevronDown size={14} /></>
                        )}
                    </button>
                )}
            </div>
        </Card>
    );
};
