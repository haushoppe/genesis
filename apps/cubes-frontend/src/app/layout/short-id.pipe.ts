import { Pipe, PipeTransform } from '@angular/core';
import { shortenId } from 'ordpool-sdk';

/**
 * A txid, outpoint half or inscription id shortened in the middle
 * (`abc123...def456`), the family rule for an identifier in running text, a
 * notice or a picker row. The element that shows it carries the full value in
 * `title`, and a link or copy button keeps using the full value.
 *
 * Not for an address someone sends to: that one is shown whole, because the
 * hidden middle is exactly where a lookalike differs.
 */
@Pipe({ name: 'shortId', standalone: true })
export class ShortIdPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return shortenId(value ?? '');
  }
}
