import { Component, effect, input } from '@angular/core';

/**
 * A failed mint, on the form above the button, in plain words (HQ
 * FORM-CONCEPT.md, "After the click"): the SDK's sentence for the reader, and
 * a neutral one when the SDK has none.
 *
 * The SDK writes every failure twice, once for the reader (`userMessage`) and
 * once for an agent or a log (`errorMessage`, with its `failureCode`). The
 * second never reaches the page: it is a raw text ("GET … HTTP 503") a person
 * cannot act on. It goes to the browser console instead, once per failure,
 * so the diagnosis stays one keypress away.
 */
@Component({
  selector: 'app-mint-error',
  template: `
    <div class="alert alert-danger" role="alert" data-testid="mint-error" [attr.data-failure-code]="failureCode()">
      <p class="mb-0" data-testid="mint-error-message">❌ {{ userMessage() ?? fallback }}</p>
    </div>
  `,
})
export class MintError {
  readonly userMessage = input.required<string | null>();
  readonly errorMessage = input.required<string>();
  readonly failureCode = input<string | null>(null);

  /** Said when the SDK names no sentence: no claim about what happened, only what to do. */
  protected readonly fallback = 'Something went wrong with this mint. Try again, or reload the page if it keeps happening.';

  constructor() {
    effect(() => {
      console.error(`[cubes] mint failed (${this.failureCode() ?? 'no code'}): ${this.errorMessage()}`);
    });
  }
}
