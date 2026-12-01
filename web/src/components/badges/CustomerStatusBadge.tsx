import { CheckCircle, XCircle } from 'lucide-react';
import type { CustomerStatus } from '../../constants/customer';

interface CustomerStatusBadgeProps {
    status: CustomerStatus;
}

const CONFIG: Record<CustomerStatus, { label: string; icon: typeof CheckCircle; className: string }> = {
    active: {
        label: 'Active',
        icon: CheckCircle,
        className: 'bg-success/10 text-success border-success/20',
    },
    inactive: {
        label: 'Inactive',
        icon: XCircle,
        className: 'bg-neutral-500/10 text-neutral-500 border-neutral-500/20',
    },
};

export const CustomerStatusBadge: React.FC<CustomerStatusBadgeProps> = ({ status }) => {
    const config = CONFIG[status] ?? CONFIG.active;
    const Icon = config.icon;

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${config.className}`}>
            <Icon size={12} />
            {config.label}
        </span>
    );
};
