import { Component, input, output } from '@angular/core';
import type { CoinCardView, UtxoScanBucket } from 'ordpool-sdk';

/**
 * One card of the coin list (HQ FORM-CONCEPT.md, "The coin list"). Every
 * string on it is the SDK's `coinCardView`, rendered verbatim; this component
 * owns the layout, the radio and the scan action only. A coin is unpickable
 * only when it cannot pay for the mint (`disabledReason`); a coin of unchecked
 * or unnamed content stays pickable, a deliberate pick being the way out of
 * the expert-required stop. What the coin carries is its one signal, in the
 * attention colour, and only when it carries assets.
 */
@Component({
  selector: 'app-coin-card',
  template: `
    <label class="coin-card"
           [class.coin-card-off]="view().disabledReason !== null"
           [attr.data-testid]="'mint-expert-row-' + index()"
           [attr.data-outpoint]="view().outpoint">
      <input type="radio" class="form-check-input" name="fundingCoin"
             [attr.data-testid]="'mint-expert-pick-' + index()"
             [attr.aria-label]="view().amountLabel"
             [checked]="view().picked"
             [disabled]="view().disabledReason !== null"
             (change)="pick.emit()" />
      <span class="coin-card-body">
        <span class="coin-card-head">
          <span data-role="amount" [attr.data-testid]="'mint-row-value-' + index()">{{ view().amountLabel }}</span>
          @if (view().badge; as badge) {
            <span class="form-small form-muted" data-role="badge" [attr.data-testid]="'mint-row-badge-' + index()">{{ badge }}</span>
          }
        </span>
        <span class="coin-card-meta" data-role="meta" [attr.data-testid]="'mint-row-meta-' + index()" [title]="view().outpointTitle">{{ view().metaLine }}</span>
        <span class="coin-card-meta" [attr.data-testid]="'mint-expert-assets-' + index()">
          @for (line of view().contentLines; track line.text) {
            <span data-role="content" [class.coin-card-asset]="bucket() === 'assets'">
              @if (line.href; as href) {
                <a [href]="href" target="_blank" rel="noopener" [attr.title]="line.title">{{ line.text }}</a>
              } @else {
                <span [attr.title]="line.title">{{ line.text }}</span>
              }
            </span>
          }
        </span>
        @if (view().disabledReason; as reason) {
          <span class="coin-card-meta" data-role="disabled-reason" [attr.data-testid]="'mint-row-unavailable-' + index()">{{ reason }}</span>
        }
        @if (view().statusNotes.length > 0 || canScan()) {
          <span class="coin-card-meta" [attr.data-testid]="'mint-row-status-' + index()">
            @for (note of view().statusNotes; track note; let last = $last) {
              <span data-role="note">{{ note }}</span>@if (!last) {<span> · </span>}
            }
            @if (canScan()) {
              <!-- The one action a card has besides its radio: ask the scan
                   (again) what this coin carries. -->
              <button type="button" class="form-link coin-card-action" [attr.data-testid]="'mint-row-scan-' + index()"
                      (click)="scan.emit(); $event.preventDefault()">{{ bucket() === 'failed' ? 'Retry scan' : 'Scan' }}</button>
            }
          </span>
        }
      </span>
    </label>
  `,
})
export class CoinCard {
  readonly view = input.required<CoinCardView>();
  /** The card's place in the list, for its test ids. */
  readonly index = input.required<number>();
  /** The coin's scan bucket: the content line's colour and whether a scan can be asked for. */
  readonly bucket = input.required<UtxoScanBucket>();
  readonly pick = output<void>();
  readonly scan = output<void>();

  protected canScan(): boolean {
    return this.bucket() === 'failed' || this.bucket() === 'unscanned';
  }
}
