import { Component, input } from '@angular/core';
import type { CoinCardContentLine } from 'ordpool-sdk';

/**
 * The words of one asset line, a coin card's or a notice's, from the SDK's
 * `parts`: the label in the text face and the shortened identifier in the
 * identifier face (HQ FORM-CONCEPT.md: an inscription id is compared character
 * by character; "Cat #7" is a name and stays in the text face). A line without
 * an identifier is its `text`. The text content is `line.text` either way, so
 * a copy reads the same.
 */
@Component({
  selector: 'app-asset-line-text',
  template: `@if (line().parts; as parts) {@if (parts.short !== null) {<ng-container>{{ parts.label }}</ng-container>&ngsp;<span class="form-id" data-role="asset-id">{{ parts.short }}</span>} @else {<ng-container>{{ parts.label }}</ng-container>}} @else {<ng-container>{{ line().text }}</ng-container>}`,
})
export class AssetLineText {
  readonly line = input.required<CoinCardContentLine>();
}
