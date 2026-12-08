import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, Download, FileSpreadsheet, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal } from '../../components/ui';
import { REPORT_TYPES } from '../../constants/report';
import { useDeleteReport, useSaveReport, useSavedReports } from '../../data/reports';
import { usePortfolio } from '../../api/queries';
import { errorMessage } from '../../api/client';
import type { SavedReport } from '../../types/types';
import { formatDate } from '../../utils/helper';
import { downloadCsv, downloadExcel, runReport } from '../../utils/reports';
import { ReportForm } from './ReportForm';

const typeLabel = (type: SavedReport['type']) => REPORT_TYPES.find((t) => t.value === type)?.label ?? type;

const filterSummary = (report: SavedReport) => {
    const parts: string[] = [];
    if (report.from) parts.push(`from ${formatDate(report.from)}`);
    if (report.to) parts.push(`to ${formatDate(report.to)}`);
    if (report.propertyStatus && report.propertyStatus !== 'all') parts.push(`status: ${report.propertyStatus}`);
    return parts.join(' · ');
};

export const Reports = () => {
    const reports = useSavedReports();
    const save = useSaveReport();
    const remove = useDeleteReport();
    // Live data from the server; the report rows are computed from it in the browser.
    const { data: properties = [], isLoading: loadingData, error: dataError } = usePortfolio();

    const [selectedId, setSelectedId] = useState<string | null>(null);
    // null = closed, 'new' = create, SavedReport = edit
    const [formTarget, setFormTarget] = useState<SavedReport | 'new' | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<SavedReport | null>(null);

    // ?report=payments&from=…&to=… (from the dashboard) opens that kind of report for that period,
    // without changing the saved report. Picking a report in the list goes back to the saved settings.
    const [search, setSearch] = useSearchParams();
    const urlType = search.get('report');
    const fromUrl = !selectedId && urlType ? reports.find((r) => r.type === urlType) : undefined;
    const override = fromUrl && (search.get('from') || search.get('to'))
        ? { from: search.get('from') ?? undefined, to: search.get('to') ?? undefined }
        : null;
    const select = (id: string) => {
        setSelectedId(id);
        if (urlType) setSearch({}, { replace: true });
    };

    // Fall back to the first report when nothing is selected or the selected one was deleted.
    const base = reports.find((r) => r.id === selectedId) ?? fromUrl ?? reports[0];
    const selected = base && override && base === fromUrl ? { ...base, ...override } : base;

    const result = useMemo(() => (selected ? runReport(selected, properties) : null), [selected, properties]);

    const editing = formTarget && formTarget !== 'new' ? formTarget : undefined;

    const handleSave = (data: Parameters<typeof save.mutate>[0]) => {
        save.mutate(editing ? { ...data, id: editing.id, createdAt: editing.createdAt } : data, {
            onSuccess: (saved) => {
                select(saved.id);
                setFormTarget(null);
            },
        });
    };

    const handleDelete = () => {
        if (deleteTarget) remove.mutate(deleteTarget.id);
        setDeleteTarget(null);
    };

    return (
        <DashboardLayout title="Reports" icon={BarChart3}>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
                <div>
                    <p className="text-sm text-muted-foreground">
                        Saved reports are shared by all staff and always calculated from your current data.
                    </p>
                </div>
                <Button className="flex items-center gap-2" onClick={() => setFormTarget('new')}>
                    <Plus size={18} />
                    New Report
                </Button>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
                {/* Saved reports */}
                <div className="space-y-2 lg:col-span-1 print:hidden">
                    {reports.map((report) => (
                        <div
                            key={report.id}
                            className={`rounded-dashboard border p-3 transition-colors ${report.id === selected?.id
                                ? 'border-primary bg-primary/5'
                                : 'border-border bg-card hover:bg-muted/50'
                                }`}
                        >
                            <button type="button" onClick={() => select(report.id)} className="block w-full text-left">
                                <p className="text-sm font-semibold text-foreground">{report.name}</p>
                                <p className="text-xs text-muted-foreground">{typeLabel(report.type)}</p>
                            </button>
                            <div className="mt-2 flex gap-1">
                                <button
                                    type="button"
                                    onClick={() => setFormTarget(report)}
                                    className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                                    aria-label={`Edit ${report.name}`}
                                >
                                    <Pencil size={14} className="text-muted-foreground" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDeleteTarget(report)}
                                    className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                                    aria-label={`Delete ${report.name}`}
                                >
                                    <Trash2 size={14} className="text-danger" />
                                </button>
                            </div>
                        </div>
                    ))}

                    {reports.length === 0 && (
                        <p className="text-sm text-muted-foreground">No saved reports yet. Create one to get started.</p>
                    )}
                </div>

                {/* Result */}
                <div className="lg:col-span-3">
                    {dataError ? (
                        <Card className="p-6 text-sm text-danger">Couldn't load data: {errorMessage(dataError)}</Card>
                    ) : loadingData ? (
                        <Card className="p-6 text-sm text-muted-foreground">Loading data…</Card>
                    ) : selected && result ? (
                        <Card className="p-6">
                            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                                <div>
                                    <h2 className="text-xl font-bold text-foreground">{selected.name}</h2>
                                    <p className="text-sm text-muted-foreground">
                                        {typeLabel(selected.type)}
                                        {filterSummary(selected) && ` · ${filterSummary(selected)}`}
                                    </p>
                                </div>
                                <div className="flex gap-2 print:hidden">
                                    <Button
                                        variant="secondary"
                                        className="flex items-center gap-1"
                                        onClick={() => downloadExcel(selected.name, result)}
                                    >
                                        <FileSpreadsheet size={14} />
                                        Excel
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        className="flex items-center gap-1"
                                        onClick={() => downloadCsv(selected.name, result)}
                                    >
                                        <Download size={14} />
                                        CSV
                                    </Button>
                                    <Button variant="secondary" className="flex items-center gap-1" onClick={() => window.print()}>
                                        <Printer size={14} />
                                        Print
                                    </Button>
                                </div>
                            </div>

                            <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
                                {result.summary.map((item) => (
                                    <div key={item.label} className="rounded-lg bg-muted p-3">
                                        <p className="text-xs text-muted-foreground">{item.label}</p>
                                        <p className="text-base font-bold text-foreground">{item.value}</p>
                                    </div>
                                ))}
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="text-xs text-muted-foreground border-b border-border">
                                            {result.columns.map((column, i) => (
                                                <th
                                                    key={column}
                                                    className={`py-2 px-3 whitespace-nowrap ${result.rightAligned.includes(i) ? 'text-right' : 'text-left'}`}
                                                >
                                                    {column}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {result.rows.map((row, r) => (
                                            <tr key={r} className="border-b border-border/50 hover:bg-muted/50 transition-colors">
                                                {row.map((cell, c) => (
                                                    <td
                                                        key={c}
                                                        className={`py-2.5 px-3 text-sm text-foreground ${result.rightAligned.includes(c) ? 'text-right whitespace-nowrap' : 'text-left'}`}
                                                    >
                                                        {cell}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                        {result.rows.length === 0 && (
                                            <tr>
                                                <td colSpan={result.columns.length} className="py-10 text-center text-sm text-muted-foreground">
                                                    No data for this report.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    ) : (
                        <Card className="p-12 text-center">
                            <BarChart3 size={40} className="mx-auto mb-3 text-muted-foreground" />
                            <p className="text-sm text-muted-foreground">Create a report to see it here.</p>
                        </Card>
                    )}
                </div>
            </div>

            <Modal
                isOpen={formTarget !== null}
                onClose={() => setFormTarget(null)}
                title={editing ? 'Edit Report' : 'New Report'}
                maxWidth="lg"
            >
                {formTarget !== null && (
                    <ReportForm
                        key={editing?.id ?? 'new'}
                        initialData={editing}
                        onSave={handleSave}
                        onCancel={() => setFormTarget(null)}
                    />
                )}
                {save.error && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(save.error)}</p>}
            </Modal>

            <Modal isOpen={deleteTarget !== null} onClose={() => setDeleteTarget(null)} title="Delete Report" maxWidth="md">
                {deleteTarget && (
                    <div className="space-y-4">
                        <p className="text-sm text-foreground">
                            Delete <span className="font-semibold">{deleteTarget.name}</span>? Only the saved report is removed, not any data.
                        </p>
                        <div className="flex gap-3">
                            <Button variant="secondary" className="flex-1" onClick={() => setDeleteTarget(null)}>
                                Cancel
                            </Button>
                            <Button variant="danger" className="flex-1" onClick={handleDelete}>
                                Delete
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </DashboardLayout>
    );
};

export default Reports;
