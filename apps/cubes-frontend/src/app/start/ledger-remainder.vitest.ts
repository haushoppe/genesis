/**
 * @test-kind unit
 * Real:   ledgerRemainder
 * Faked:  nothing; the previews are the two fields the SDK's InscribePreview carries
 * Proves: the ledger names change when some comes back, the leftover when the
 *         miners keep it, and no row at all for an exact spend (never "0 sat")
 */
import { describe, expect, it } from 'vitest';

import { ledgerRemainder } from './ledger-remainder';

describe('ledgerRemainder', () => {
  it('names the change that comes back', () => {
    expect(ledgerRemainder({ changeSats: 1_993_704, absorbedSubDustSats: 0 })).toEqual({ kind: 'change', sats: 1_993_704 });
  });

  it('names the leftover the miners keep when the change is below dust', () => {
    expect(ledgerRemainder({ changeSats: null, absorbedSubDustSats: 273 })).toEqual({ kind: 'leftover', sats: 273 });
  });

  it('shows no row for an exact spend, whichever field carries the 0', () => {
    expect(ledgerRemainder({ changeSats: 0, absorbedSubDustSats: 0 })).toBeNull();
    expect(ledgerRemainder({ changeSats: null, absorbedSubDustSats: 0 })).toBeNull();
  });
});
