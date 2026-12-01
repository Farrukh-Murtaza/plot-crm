/** Labels and colours for a project's status. */
export const STATUS_LABEL = { PLANNED: 'Planned', ACTIVE: 'Active', ON_HOLD: 'On hold', COMPLETED: 'Completed' } as const;
export const STATUS_STYLE = {
    PLANNED: 'bg-muted text-muted-foreground',
    ACTIVE: 'bg-success/10 text-success',
    ON_HOLD: 'bg-warning/10 text-warning',
    COMPLETED: 'bg-primary/10 text-primary',
} as const;
