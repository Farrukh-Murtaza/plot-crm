import type { PlotRef } from '../api/types';

/** "Plot A-12", or "Plot 12" when there is no block. */
export const plotName = (p: Pick<PlotRef, 'number' | 'block'>) => `Plot ${p.block ? `${p.block}-` : ''}${p.number}`;
