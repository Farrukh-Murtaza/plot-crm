export const REPORT_TYPES = [
    { value: 'inventory', label: 'Property Inventory', description: 'Every property with its status, price and owner.' },
    { value: 'payments', label: 'Payments Received', description: 'All payments in a date range, with method and type.' },
    { value: 'customers', label: 'Customer Balances', description: 'What each customer has paid and still owes.' },
    { value: 'installments', label: 'Installment Schedule', description: 'Next due installment per plan, flagging overdue ones.' },
] as const;

export type ReportType = (typeof REPORT_TYPES)[number]['value'];
