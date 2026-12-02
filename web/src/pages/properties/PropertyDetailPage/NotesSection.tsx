import { useState } from 'react';
import { ChevronDown, ChevronUp, FileText, Plus } from 'lucide-react';
import { Card, Button } from '../../../components/ui';
import type { Note } from '../../../types/types';

interface NotesSectionProps {
    notes: Note[];
    onAddNote?: () => void;
    expanded?: boolean;
}

const PREVIEW_COUNT = 3;

export const NotesSection = ({ notes, onAddNote, expanded = false }: NotesSectionProps) => {
    const [showAll, setShowAll] = useState(expanded);
    const displayedNotes = showAll ? notes : notes.slice(0, PREVIEW_COUNT);

    return (
        <Card className="p-6">
            <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <FileText size={16} className="text-primary" />
                Notes & Activity
            </h2>

            <div className="space-y-3">
                {displayedNotes.map((note) => (
                    <div key={note.id} className="p-3 bg-muted rounded-lg">
                        <p className="text-sm text-foreground">{note.content}</p>
                        <div className="flex justify-between mt-2 text-xs text-muted-foreground">
                            <span>{note.createdBy}</span>
                            <span>{note.createdAt}</span>
                        </div>
                    </div>
                ))}

                {notes.length === 0 && (
                    <p className="text-sm text-muted-foreground">No notes yet.</p>
                )}

                {notes.length > PREVIEW_COUNT && (
                    <button
                        type="button"
                        onClick={() => setShowAll((prev) => !prev)}
                        className="text-sm text-primary hover:text-primary-hover transition-colors flex items-center gap-1"
                    >
                        {showAll ? (
                            <>Show Less <ChevronUp size={14} /></>
                        ) : (
                            <>View All Notes ({notes.length}) <ChevronDown size={14} /></>
                        )}
                    </button>
                )}

                {onAddNote && (
                    <Button variant="secondary" className="w-full justify-start" onClick={onAddNote}>
                        <Plus size={14} className="mr-2" />
                        Add Note
                    </Button>
                )}
            </div>
        </Card>
    );
};

export default NotesSection;
