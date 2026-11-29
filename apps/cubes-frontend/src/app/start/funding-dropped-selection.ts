import { Component, computed, input } from '@angular/core';
import { DroppedSelection, droppedPickLine } from 'ordpool-sdk';

/**
 * The line over the coin list when the coin the reader PICKED is not the coin
 * that will be spent (HQ FORM-CONCEPT.md, "The coin list"). The fact and its
 * reason are the SDK's (`droppedSelection` on the orchestrator snapshot, from
 * `describeFundingPick`), the same fact an agent reads, and the sentence is
 * the SDK's too (`droppedPickLine`), so the page never compares outpoints or
 * words a reason itself. The coin spent instead is the checked card right
 * under it; with none checked, no coin is picked for the reader.
 */
@Component({
  selector: 'app-funding-dropped-selection',
  template: `
    @if (line(); as text) {
      <p class="form-small form-muted" data-testid="mint-dropped-selection" [attr.data-reason]="dropped().reason">{{ text }}</p>
    }
  `,
})
export class FundingDroppedSelection {
  readonly dropped = input.required<DroppedSelection>();

  protected readonly line = computed(() => droppedPickLine(this.dropped()));
}
