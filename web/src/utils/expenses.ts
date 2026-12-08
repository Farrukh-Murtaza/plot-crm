/** Accounts money can be spent on: expenses, plus capital work and fixed assets. Not cash, bank or receivables. */
export const isSpendAccount = (a: { type: string; code: string; isGroup: boolean; isActive: boolean }) =>
    !a.isGroup && a.isActive &&
    (a.type === 'EXPENSE' || (a.type === 'ASSET' && !a.code.startsWith('11') && !['1210', '1220', '1230'].includes(a.code)));
