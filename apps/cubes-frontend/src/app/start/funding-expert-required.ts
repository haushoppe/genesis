import { Component, input, output } from '@angular/core';
import { ExpertRequiredCause } from 'ordpool-sdk';

/**
 * The box over a blocked mint (`expert-required`), worded by WHY it is
 * blocked. The cause is the SDK's `expertRequiredCause`, the same fact an
 * agent's error message is built from, so a person and an agent are told the
 * same thing (HQ CLAUDE.md, "An agent gets the same answer and the same facts
 * as a person").
 *
 * It has the family notice's shape (HQ FORM-CONCEPT.md, "The funding
 * states"): a title and the one required sentence. The assets themselves are
 * named on the coin cards, and the list stands open above this box while the
 * mint is blocked, so the box offers no link to it.
 *
 * - `named-assets`: every covering coin carries assets the scan named, on a
 *   wallet that keeps ordinals and spending money on one address, which one
 *   muted line says.
 * - `unnamed-assets`: the scan says the coins carry something and cannot say
 *   what.
 * - `unknown-content`: the scan failed, nothing is known about the coins. The
 *   one action asks the scan again.
 */
@Component({
  selector: 'app-funding-expert-required',
  template: `
    <div class="alert alert-warning py-2 px-3 small" role="alert"
         data-testid="mint-expert-required" [attr.data-cause]="cause()">
      @switch (cause()) {
        @case ('named-assets') {
          <strong class="d-block">Every coin that can pay this carries assets</strong>
          <p class="mb-1">Whichever you pick, they leave the coin and go to whoever this transaction pays, back to you as change, or to the miners.</p>
          <p class="mb-0 text-muted">Your wallet keeps coins and assets at one address.</p>
        }
        @case ('unnamed-assets') {
          <strong class="d-block">Every coin that can pay this carries assets the scan cannot name</strong>
          <p class="mb-0">Whichever you pick, they leave the coin and go to whoever this transaction pays, back to you as change, or to the miners.</p>
        }
        @case ('unknown-content') {
          <p class="mb-1">What the coins that can pay this carry could not be checked, so no coin is picked for you.</p>
          <button type="button" class="btn btn-link btn-sm p-0" data-testid="mint-expert-required-retry" (click)="retryScan.emit()">Try again</button>
        }
      }
    </div>
  `,
})
export class FundingExpertRequired {
  readonly cause = input.required<ExpertRequiredCause>();

  /** "Try again": the page asks the scan again for the coins it could not check. */
  readonly retryScan = output<void>();
}
