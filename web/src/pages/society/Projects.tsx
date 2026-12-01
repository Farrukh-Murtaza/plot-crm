import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HardHat, Plus } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal } from '../../components/ui';
import { useProjects, type ProjectListItem } from '../../api/society';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { STATUS_LABEL, STATUS_STYLE } from './projectStatus';
import { BudgetBar } from './BudgetBar';
import { ProjectForm } from './ProjectForm';

/** Phases of the society, each with its development works. */
export const Projects = () => {
    const { can } = useAuth();
    const { data: projects = [], isLoading, error } = useProjects();
    const [adding, setAdding] = useState(false);
    const phases = projects.filter((p) => !p.parentId);
    const worksOf = (id: string) => projects.filter((p) => p.parentId === id);

    return (
        <DashboardLayout title="Projects" icon={HardHat}>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <p className="text-sm text-muted-foreground">
                    Phases of the society and the development works in them: roads, sewerage, electrification, parks. Spending comes from recorded expenses.
                </p>
                {can('projects:write') && (
                    <Button className="flex items-center gap-2" onClick={() => setAdding(true)}>
                        <Plus size={18} /> Add Project
                    </Button>
                )}
            </div>

            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}
            {isLoading && <p className="text-muted-foreground">Loading…</p>}
            {!isLoading && projects.length === 0 && (
                <Card className="p-8 text-center text-muted-foreground">
                    No projects yet. Add a phase (e.g. "Phase 1"), then the development works in it.
                </Card>
            )}

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                {phases.map((p) => (
                    <Card key={p.id} className="p-6">
                        <ProjectHeader project={p} />
                        <div className="mt-4"><BudgetBar budget={p.budget} spent={p.spent} /></div>
                        {worksOf(p.id).length > 0 && (
                            <ul className="mt-5 space-y-3 border-t border-border pt-4">
                                {worksOf(p.id).map((w) => (
                                    <li key={w.id}>
                                        <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                                            <Link to={`/projects/${w.id}`} className="font-medium text-foreground hover:text-primary hover:underline">{w.name}</Link>
                                            <span className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[w.status]}`}>{STATUS_LABEL[w.status]}</span>
                                        </div>
                                        <BudgetBar budget={w.budget} spent={w.spent} />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                ))}
            </div>

            <Modal isOpen={adding} onClose={() => setAdding(false)} title="Add Project" maxWidth="lg">
                {adding && <ProjectForm projects={projects} onDone={() => setAdding(false)} />}
            </Modal>
        </DashboardLayout>
    );
};

const ProjectHeader = ({ project: p }: { project: ProjectListItem }) => (
    <div className="flex items-start justify-between gap-3">
        <div>
            <Link to={`/projects/${p.id}`} className="text-lg font-semibold text-foreground hover:text-primary hover:underline">{p.name}</Link>
            <p className="text-sm text-muted-foreground">
                {p.kind === 'PHASE' ? `Phase · ${p.plotCount} plot${p.plotCount === 1 ? '' : 's'}` : 'Development work'}
                {p.description ? ` · ${p.description}` : ''}
            </p>
        </div>
        <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
    </div>
);

export default Projects;
