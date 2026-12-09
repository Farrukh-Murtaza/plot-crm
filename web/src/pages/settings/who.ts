import { useUrlState } from '../../utils/useUrlState';

export type Who = 'staff' | 'customers';

/** Staff / Customer portal, kept in the address (?who=customers) so refresh keeps it. */
export const useWho = () => {
    const [who, setWho] = useUrlState('who', 'staff');
    return [(who === 'customers' ? 'customers' : 'staff') as Who, setWho] as const;
};
