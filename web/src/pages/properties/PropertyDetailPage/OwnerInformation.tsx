import { Briefcase, Calendar, Edit, FileText, Mail, MapPin, Phone, User } from 'lucide-react';
import { Card, Button } from '../../../components/ui';

import { formatDate } from '../../../utils/helper';
import type { Person } from '../../../types/types';

interface OwnerInformationProps {
    owner: Person;
    registeredAt?: string;
    nominee?: { name: string; relation: string; relationName: string };
    onEdit?: () => void;
}

export const OwnerInformation = ({ owner, registeredAt, nominee, onEdit }: OwnerInformationProps) => {
    return (
        <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                    <User size={20} className="text-primary" />
                    Owner Information
                </h2>
                {onEdit && (
                    <Button
                        variant="secondary"
                        className="flex items-center gap-1"
                        onClick={onEdit}
                    >
                        <Edit size={14} />
                        Edit Owner
                    </Button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                            <span className="text-lg font-semibold text-primary">
                                {owner.name.charAt(0)}
                            </span>
                        </div>
                        <div>
                            <p className="font-medium text-foreground">
                                {owner.title} {owner.name}
                            </p>
                            <p className="text-xs text-muted-foreground">Owner</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                        <Phone size={14} className="text-muted-foreground" />
                        <span>{owner.phone}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                        <Mail size={14} className="text-muted-foreground" />
                        <span>{owner.email || '—'}</span>
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm">
                        <FileText size={14} className="text-muted-foreground" />
                        <span>CNIC: {owner.cnic}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                        <MapPin size={14} className="text-muted-foreground" />
                        <span className="text-sm">{owner.address}</span>
                    </div>
                    {nominee && (
                        <div className="flex items-center gap-2 text-sm">
                            <User size={14} className="text-muted-foreground" />
                            <span>Nominee: {nominee.name} ({nominee.relation} {nominee.relationName})</span>
                        </div>
                    )}
                    {registeredAt && (
                        <div className="flex items-center gap-2 text-sm">
                            <Calendar size={14} className="text-muted-foreground" />
                            <span>Owner since: {formatDate(registeredAt)}</span>
                        </div>
                    )}
                    {owner.occupation && (
                        <div className="flex items-center gap-2 text-sm">
                            <Briefcase size={14} className="text-muted-foreground" />
                            <span>{owner.occupation}</span>
                        </div>
                    )}
                </div>
            </div>
        </Card>
    );
};

export default OwnerInformation;
