import { useState } from 'react';
import { Button, Select, TextField } from '../../components/ui';
import { useSaveProject, type Project, type ProjectInput, type ProjectKind, type ProjectStatus } from '../../api/society';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';

const STATUS_OPTIONS = [
    { value: 'PLANNED', label: 'Planned' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'ON_HOLD', label: 'On hold' },
    { value: 'COMPLETED', label: 'Completed' },
];

interface ProjectFormProps {
    projects: Project[];
    project?: Project;
    /** Adding a development work from a phase's page. */
    parentId?: string;
    onDone: () => void;
}

export const ProjectForm = ({ projects, project, parentId, onDone }: ProjectFormProps) => {
    const save = useSaveProject();
    const [form, setForm] = useState({
        name: project?.name ?? '',
        kind: (project?.kind ?? (parentId ? 'DEVELOPMENT_WORK' : 'PHASE')) as ProjectKind,
        status: (project?.status ?? 'ACTIVE') as ProjectStatus,
        description: project?.description ?? '',
        budget: project?.budget ? String(Number(project.budget)) : '',
        startDate: day(project?.startDate) ?? '',
        endDate: day(project?.endDate) ?? '',
        parentId: project?.parentId ?? parentId ?? '',
    });
    const [error, setError] = useState<string | null>(null);
    const phases = projects.filter((p) => !p.parentId && p.id !== project?.id);

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                const problem =
                    (!form.name.trim() ? 'Enter a name.' : null) ??
                    (form.budget && !/^\d{1,12}(\.\d{1,2})?$/.test(form.budget.trim()) ? 'The budget is a number in rupees.' : null) ??
                    (form.startDate && form.endDate && form.endDate < form.startDate ? 'The end date is before the start date.' : null);
                setError(problem);
                if (problem) return;
                const input: ProjectInput = {
                    name: form.name.trim(),
                    kind: form.kind,
                    status: form.status,
                    description: form.description.trim() || null,
                    budget: form.budget.trim() || null,
                    startDate: form.startDate || null,
                    endDate: form.endDate || null,
                    parentId: form.kind === 'DEVELOPMENT_WORK' ? form.parentId || null : null,
                };
                save.mutate({ id: project?.id, input }, { onSuccess: onDone });
            }}
        >
            <TextField label="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={form.kind === 'PHASE' ? 'e.g. Phase 1' : 'e.g. Main boulevard carpeting'} required />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Select
                    label="Kind"
                    value={form.kind}
                    onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as ProjectKind }))}
                    options={[{ value: 'PHASE', label: 'Phase (holds plots)' }, { value: 'DEVELOPMENT_WORK', label: 'Development work' }]}
                    placeholder=""
                />
                <Select label="Status" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ProjectStatus }))} options={STATUS_OPTIONS} placeholder="" />
            </div>
            {form.kind === 'DEVELOPMENT_WORK' && (
                <Select
                    label="In phase (optional)"
                    value={form.parentId}
                    onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}
                    options={[{ value: '', label: 'Society-wide' }, ...phases.map((p) => ({ value: p.id, label: p.name }))]}
                    placeholder=""
                />
            )}
            <TextField label="Budget (PKR, optional)" inputMode="decimal" value={form.budget} onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))} />
            <div className="grid grid-cols-2 gap-4">
                <TextField label="Start date" type="date" value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
                <TextField label="End date" type="date" value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
            </div>
            <TextField label="Description (optional)" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            {(error || save.error) && <p role="alert" className="text-sm text-danger">{error || errorMessage(save.error)}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" className="flex-1" onClick={onDone}>Cancel</Button>
                <Button type="submit" className="flex-1" loading={save.isPending}>{project ? 'Save' : 'Add Project'}</Button>
            </div>
        </form>
    );
};
