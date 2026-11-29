/**
 * The ledger row for what is left of the coin after the cube, the fees and
 * the tip: change back to the payment address, or the leftover below its
 * dust floor that the miners keep. A row with 0 sat says nothing, so an
 * exact spend shows neither.
 */
export type LedgerRemainder =
  | { kind: 'change'; sats: number }
  | { kind: 'leftover'; sats: number }
  | null;

export function ledgerRemainder(preview: { changeSats: number | null; absorbedSubDustSats: number }): LedgerRemainder {
  if (preview.changeSats !== null && preview.changeSats > 0) return { kind: 'change', sats: preview.changeSats };
  if (preview.absorbedSubDustSats > 0) return { kind: 'leftover', sats: preview.absorbedSubDustSats };
  return null;
}
