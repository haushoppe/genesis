import { Component, input, output } from '@angular/core';
import type { ExpertRequiredCause, FundingNoticeView } from 'ordpool-sdk';

/**
 * The box over a blocked mint (`expert-required`). Every string in it is the
 * SDK's `fundingNoticeView` for the coin the SDK recommends (HQ
 * FORM-CONCEPT.md, "The funding states"): the heading, what the coin carries
 * as its card names it, where it goes, and the wallet's address layout. The
 * cause is the SDK's `expertRequiredCause`, the same fact an agent's error
 * message is built from.
 *
 * Its actions: "Choose a coin", which brings the coin list (open while the
 * mint is blocked) into view; and, when the content could not be checked,
 * "Try again", which asks the scan again.
 */
@Component({
  selector: 'app-funding-expert-required',
  template: `
    <div class="alert alert-warning form-notice" role="alert"
         data-testid="mint-expert-required" [attr.data-cause]="cause()">
      <strong data-testid="mint-expert-required-heading">{{ view().heading }}</strong>
      @if (view().assetLines.length > 0) {
        <ul class="form-notice-list">
          @for (line of view().assetLines; track line.text) {
            <li>
              @if (line.href; as href) {
                <a [href]="href" target="_blank" rel="noopener" [attr.title]="line.title">{{ line.text }}</a>
              } @else {
                <span [attr.title]="line.title">{{ line.text }}</span>
              }
            </li>
          }
        </ul>
      }
      <p>{{ view().sentence }}</p>
      @if (view().layoutLine; as layout) {
        <p class="form-muted">{{ layout }}</p>
      }
      <p>
        <button type="button" class="form-link" data-testid="mint-expert-required-choose" (click)="chooseCoin.emit()">Choose a coin</button>
        @if (cause() === 'unknown-content') {
          &ngsp;<button type="button" class="form-link" data-testid="mint-expert-required-retry" (click)="retryScan.emit()">Try again</button>
        }
      </p>
    </div>
  `,
})
export class FundingExpertRequired {
  readonly view = input.required<FundingNoticeView>();
  readonly cause = input.required<ExpertRequiredCause>();

  /** "Choose a coin": the page brings the coin list into view. */
  readonly chooseCoin = output<void>();

  /** "Try again": the page asks the scan again for the coins it could not check. */
  readonly retryScan = output<void>();
}
