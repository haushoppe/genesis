/**
 * @test-kind e2e
 * Real:   cubes app on the Angular dev server (ng serve -c regtest), regtest stack (bitcoind
 *         30, ordpool-electrs, cat21-ord, stock ord, ordpool-backend); no wallet extension, a
 *         per-run watch-only xpub account holding one plain coin
 * Faked:  nothing
 * Proves: the form and the connect dialog as a visitor sees them, before a wallet, with a
 *         clean coin, with Details open and with the coin list open (HQ FORM-CONCEPT.md,
 *         "One family, one kit"); in each state the checkout keeps one left edge, one right
 *         edge and its two gaps, and the dialog's row buttons keep one width; and the check
 *         turns red when one element is pushed 4 px off its line; the ledger's row labels are
 *         the SDK's LEDGER_LABELS; the backend's cold-start price answer (USD -1) renders as
 *         sats only, without an error
 */
import { test, expect, Browser, Page } from '@playwright/test';
import { randomBytes } from '@noble/hashes/utils';

import {
  makeWatchOnlyTestAccount,
  fundCommonSats,
  rpc,
  waitForUtxoAt,
  installContextErrorGuard,
  launchOfflineBrowser,
} from 'ordpool-sdk/e2e';
import { FEE_TIER_LABELS, formatFiatAmount, formatSatAmount, LEDGER_LABELS } from 'ordpool-sdk';
import { connectDialogViolations, costLineReading, feeStripReading, ledgerSum, formColumnViolations, ledgerSizeViolations, ledgerTextEdgeViolations, numberBreaks } from '../form-alignment';
import {
  connectWatchOnly,
  CUBES_URL,
  fillCubeSides,
  openDetails,
  openMintCheckout,
  RENDERABLE_SIDE_IDS,
  STATE_SHOTS,
  stateShots,
} from '../regtest-helpers';

/** The pieces of the checkout that start on the column's left edge, per state. */
const LEFT_CLEAN = [
  'mint-checkout-title', 'wallet-connected', 'mint-fee-label', 'mint-fee-bar', 'mint-fee-field',
  'mint-found-funds', 'mint-advanced-summary', 'mint-btn', 'mint-cancel',
];
const LEFT_DETAILS = [...LEFT_CLEAN, 'mint-ledger', 'mint-paid-from-label', 'mint-reveal-weight-bar', 'mint-reveal-weight'];
const LEFT_PICKER = [...LEFT_DETAILS, 'mint-coin-list-title', 'mint-expert-details', 'mint-expert-row-*'];

/** The pieces that end on its right edge: fields, the cost figure, the ledger, the cards, the button. */
const RIGHT_CLEAN = ['mint-fee-bar', 'mint-fee-field', 'mint-total-vsize', 'mint-btn'];
// "Paid from" is the ledger's last row: the outpoint and "Change" end on the
// right edge, on the numbers' edge (HQ FORM-CONCEPT.md, "One left edge").
const RIGHT_DETAILS = [...RIGHT_CLEAN, 'mint-ledger', 'mint-reveal-weight', 'mint-reveal-weight-bar', 'mint-paid-from', 'mint-change-coin'];
const RIGHT_PICKER = [...RIGHT_DETAILS, 'mint-expert-details', 'mint-expert-row-*'];

/** The fee bar comes from the backend's fee estimate, so it is checked where it renders, not required. */
const REQUIRED_CLEAN = LEFT_CLEAN.filter((id) => id !== 'mint-fee-bar');

const COIN_BTC = 0.02;
const COIN_SATS = 2_000_000;

let browser: Browser;

/**
 * The header's wallet button at phone and desktop width: its height, its right
 * edge, and how far it reaches into the wordmark (positive is an overlap).
 */
async function headerButton(page: Page, testId: string): Promise<Record<390 | 1280, { height: number; right: number; overlap: number }>> {
  const out = {} as Record<390 | 1280, { height: number; right: number; overlap: number }>;
  for (const width of [390, 1280] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const button = await page.getByTestId(testId).boundingBox();
    const logo = await page.locator('.header-bar .logo').boundingBox();
    if (!button || !logo) throw new Error(`${testId} or the wordmark is not laid out at ${width} px`);
    out[width] = { height: button.height, right: button.x + button.width, overlap: logo.x + logo.width - button.x };
  }
  return out;
}

test.beforeAll(async () => {
  const tip = Number(rpc('getblockcount').trim());
  if (tip < 101) {
    throw new Error(`regtest tip is ${tip} (<101). Run: bash e2e/regtest/regtest-bootstrap.sh`);
  }
  browser = await launchOfflineBrowser({ name: 'form-kit' });
});

test.afterAll(async () => {
  await browser?.close();
});

test('form-kit: the form and the connect dialog in each state a visitor meets', async () => {
  const account = makeWatchOnlyTestAccount({ seed: randomBytes(32) });
  const address = account.addressAt(0);
  await fundCommonSats(address, COIN_BTC);
  await waitForUtxoAt(address, COIN_SATS);

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  // Fails the test on any console.error or uncaught exception from a page of this context.
  const errorGuard = installContextErrorGuard(context);
  const page: Page = await context.newPage();
  // The app asks the stack's ordpool-backend for the BTC rate on load.
  const pricesAnswer = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/v1/prices');

  await page.goto(CUBES_URL, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-testid="page-title"]')).toBeVisible();
  await openDetails(page, 'configurator-advanced');
  await fillCubeSides(page, RENDERABLE_SIDE_IDS);
  await expect(page.getByTestId('mint-cta')).toBeEnabled();
  await stateShots(page, page.getByTestId('mint-cta'), 'form-no-wallet');

  const unconnected = await headerButton(page, 'wallet-connect-btn');

  await page.getByTestId('wallet-connect-btn').click();
  const dialog = page.locator('.modal-content');
  await expect(page.getByTestId('wallet-picker-list')).toBeVisible();
  await stateShots(page, dialog, 'connect-dialog');
  expect(await connectDialogViolations(dialog)).toEqual([]);
  // The check itself can fail: one row button 4 px narrower is named. Narrower,
  // because a wider one widens the shared button column and every button with
  // it, which is the layout doing its job; its least width goes too, or the
  // stylesheet's minimum holds it at full size.
  await dialog.locator('.connect-action').first().evaluate((el: HTMLElement) => {
    el.style.minWidth = '0';
    el.style.maxWidth = `${el.getBoundingClientRect().width - 4}px`;
  });
  expect(await connectDialogViolations(dialog)).toContainEqual(expect.stringContaining('not one width'));
  await dialog.locator('.connect-action').first().evaluate((el: HTMLElement) => { el.style.minWidth = ''; el.style.maxWidth = ''; });
  expect(await connectDialogViolations(dialog)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await connectWatchOnly(page, account.accountExtendedPublicKey);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-testid="page-title"]')).toBeVisible();
  await openDetails(page, 'configurator-advanced');
  await fillCubeSides(page, RENDERABLE_SIDE_IDS);

  // Connected, the header button shows the wallet's logo and name, at the
  // height of "Connect" on every width, and the wordmark makes room for it.
  await expect(page.getByTestId('wallet-connected-name')).toHaveText('Watch-only (xpub)');
  const connected = await headerButton(page, 'wallet-connected-btn');
  for (const width of [390, 1280] as const) {
    expect(Math.abs(connected[width].height - unconnected[width].height), `header button at ${width} px: ${connected[width].height} px connected, ${unconnected[width].height} px unconnected`).toBeLessThanOrEqual(0.5);
    expect(connected[width].overlap, `the connected header button overlaps the wordmark at ${width} px`).toBeLessThanOrEqual(0);
    expect(connected[width].right, `the connected header button runs past the screen at ${width} px`).toBeLessThanOrEqual(width);
  }

  await openMintCheckout(page);
  const checkout = page.getByTestId('mint-checkout');
  await expect(page.getByTestId('mint-total-cost')).toBeVisible();
  await expect(page.getByTestId('mint-btn')).toBeEnabled();
  // The regtest backend has no rate: it answers with its cold-start sentinel
  // (every currency -1), as api.ordpool.space does right after a start. The
  // app shows sats only, with no fiat half on the cost line and no fiat
  // column in Details, and logs no error (the context's error guard).
  const prices = await pricesAnswer;
  expect(prices.status()).toBe(200);
  expect((await prices.json()).USD, 'the regtest backend answers the cold-start sentinel').toBe(-1);
  await expect(page.getByTestId('mint-total-fiat')).toHaveText('');
  await expect(page.getByTestId('mint-ledger')).toHaveClass(/\bledger-no-fiat\b/);
  await stateShots(page, checkout, 'form-clean');
  // The fee strip names its tiers with the SDK's words, slowest first.
  await expect(page.getByTestId('mint-fee-bar').locator('.fee-bar-label')).toHaveText(FEE_TIER_LABELS.map((tier) => tier.label));
  // Its words and rates fit their segments at every width, 320 px included,
  // with the widest rates a live mempool shows (two decimals, the widest a
  // whole-number regtest rate hides). The strip clips, so a word pushed out
  // would be hidden, not scrolled.
  const feeBar = page.getByTestId('mint-fee-bar');
  const regtestRates = await feeBar.evaluate((el) => [...el.querySelectorAll('strong')].map((r) => r.textContent));
  await feeBar.evaluate((el) => {
    const widest: Record<string, string> = { 'fee-tier-eco': '0.12', 'fee-tier-hour': '8.76', 'fee-tier-half': '10.12', 'fee-tier-fast': '12.34' };
    for (const segment of el.querySelectorAll<HTMLElement>('.fee-bar-segment')) {
      const rate = segment.querySelector('strong');
      if (rate) rate.textContent = widest[segment.getAttribute('data-testid') ?? ''] ?? rate.textContent;
    }
  });
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    const reading = await feeStripReading(feeBar);
    console.log(`fee strip reserves at ${width} px: ${JSON.stringify(reading.reserves)}`);
    expect(reading.violations, `the fee strip at ${width} px`).toEqual([]);
    if (width === 320) {
      await feeBar.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${STATE_SHOTS}/form-clean-fee-strip-320.png` });
    }
  }
  // The check itself can fail. Less room is a narrower screen: at 300 px the
  // tightest segment keeps under 4 px beside its text (sweep on the CI
  // runner: "Medium" with 10.12 keeps 6.9 px at 320 and drops below 4 at
  // about 306 px). And one rate set 2 px lower than its row is named.
  await page.setViewportSize({ width: 300, height: 844 });
  expect((await feeStripReading(feeBar)).violations).toContainEqual(expect.stringMatching(/ keeps [0-3]\.\d px beside its text, under 4$/));
  await page.setViewportSize({ width: 320, height: 844 });
  const highRate = page.getByTestId('fee-tier-fast').locator('strong');
  await highRate.evaluate((el: HTMLElement) => { el.style.position = 'relative'; el.style.top = '2px'; });
  expect((await feeStripReading(feeBar)).violations).toContainEqual(expect.stringMatching(/^the rates of the row at .* stand 2\.0 px apart/));
  await highRate.evaluate((el: HTMLElement) => { el.style.position = ''; el.style.top = ''; });
  await feeBar.evaluate((el, rates) => el.querySelectorAll('strong').forEach((r, i) => { r.textContent = rates[i]; }), regtestRates);
  await page.setViewportSize({ width: 1280, height: 900 });
  const clean = { leftEdge: LEFT_CLEAN, rightEdge: RIGHT_CLEAN, required: REQUIRED_CLEAN };
  expect(await formColumnViolations(checkout, clean)).toEqual([]);

  // The check itself can fail, for each of its two rules: the cost line pushed
  // 4 px off the left edge, and the fee rate pushed 4 px down from the section
  // above it. Each is named, and the page is whole again afterwards.
  const costLine = page.getByTestId('mint-found-funds');
  await costLine.evaluate((el: HTMLElement) => { el.style.marginLeft = '4px'; });
  expect(await formColumnViolations(checkout, clean)).toContainEqual(expect.stringContaining('mint-found-funds starts 4.0 px off the left edge'));
  await costLine.evaluate((el: HTMLElement) => { el.style.marginLeft = ''; });
  const fee = page.getByTestId('mint-fee');
  await fee.evaluate((el: HTMLElement) => { el.style.marginTop = '4px'; });
  expect(await formColumnViolations(checkout, clean)).toContainEqual(expect.stringMatching(/^section gap: .* and mint-fee,/));
  await fee.evaluate((el: HTMLElement) => { el.style.marginTop = ''; });
  expect(await formColumnViolations(checkout, clean)).toEqual([]);

  await openDetails(page, 'mint-advanced');
  await expect(page.getByTestId('mint-found-funds-source')).toBeVisible();
  await stateShots(page, page.getByTestId('mint-advanced'), 'form-details-open');
  // The main rows add up to "You pay" (the change comes back and is not part of it).
  const ledgerTotal = await ledgerSum(page);
  expect(Object.values(ledgerTotal.parts).reduce((a, b) => a + b, 0), `${JSON.stringify(ledgerTotal.parts)} against You pay ${ledgerTotal.total}`).toBe(ledgerTotal.total);
  // The ledger names its rows with the SDK's labels, word for word, so cubes,
  // cat21.space and ordpool.space call the same row the same thing. The clean
  // coin leaves change above the dust floor, so the change row is the SDK's too.
  await expect(page.getByTestId('mint-ledger').locator('.ledger-label')).toHaveText([
    LEDGER_LABELS.commit,
    LEDGER_LABELS.reveal,
    LEDGER_LABELS.newAsset('cube'),
    LEDGER_LABELS.change,
    LEDGER_LABELS.paidFrom,
  ]);
  // At phone width too, "Paid from" is one line (the outpoint and "Change"
  // share a baseline) and no ledger value runs out of its cell: the edge
  // checks measure boxes, and text spilling out of a box is not a box moving.
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    // No sideways scroll, and the ledger's box stands on the column's edges.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `sideways scroll at ${width} px`).toBe(0);
    const column = await checkout.boundingBox();
    const ledgerBox = await page.getByTestId('mint-ledger').boundingBox();
    expect(column && ledgerBox && Math.abs(ledgerBox.x - column.x), `the ledger's left edge at ${width} px`).toBeLessThanOrEqual(0.5);
    expect(column && ledgerBox && Math.abs(ledgerBox.x + ledgerBox.width - (column.x + column.width)), `the ledger's right edge at ${width} px`).toBeLessThanOrEqual(0.5);
    const source = await page.getByTestId('mint-found-funds-source').boundingBox();
    const change = await page.getByTestId('mint-change-coin').boundingBox();
    // One line: the two boxes overlap vertically by more than half the smaller
    // one. Their edges differ on a shared line, the outpoint being set smaller.
    const overlap = source && change
      ? Math.min(source.y + source.height, change.y + change.height) - Math.max(source.y, change.y)
      : 0;
    expect(source && change && overlap - Math.min(source.height, change.height) / 2, `Paid from at ${width} px is not one line`).toBeGreaterThan(0);
    expect(source && change && change.x - (source.x + source.width), `"Change" at ${width} px is not set apart from the outpoint`).toBeGreaterThan(0);
    // Every ledger row on one line, as on ordpool.space: no cell (label or
    // value) wraps, and none is wider than its cell.
    const cells = await page.getByTestId('mint-ledger').evaluate((ledger) =>
      [...ledger.querySelectorAll('.ledger-label, .ledger-value')].flatMap((cell) => {
        const name = cell.getAttribute('data-testid') ?? (cell.textContent ?? '').trim();
        const lineHeight = parseFloat(getComputedStyle(cell).lineHeight);
        const out: string[] = [];
        if (cell.scrollWidth > cell.clientWidth + 0.5) out.push(`${name} is ${cell.scrollWidth} px in a ${cell.clientWidth} px cell`);
        if (cell.getBoundingClientRect().height > lineHeight * 1.5) out.push(`${name} wraps onto a second line`);
        return out;
      }));
    expect(cells, `ledger rows not on one line at ${width} px`).toEqual([]);
    // The vB column only from 576 px up (HQ FORM-CONCEPT.md, as ordpool.space).
    if (width < 576) await expect(page.getByTestId('mint-found-funds-commit-vsize')).toBeHidden();
    else await expect(page.getByTestId('mint-found-funds-commit-vsize')).toBeVisible();
    expect(await numberBreaks(checkout), `a number broke from its unit at ${width} px`).toEqual([]);
    if (width === 390) {
      // The check itself can fail: a pair with a plain space in a column
      // narrower than the pair is named.
      await checkout.evaluate((el) => {
        const probe = document.createElement('p');
        probe.setAttribute('data-testid', 'number-break-probe');
        probe.style.width = '4ch';
        probe.textContent = '12 345 sat';
        el.appendChild(probe);
      });
      expect(await numberBreaks(checkout)).toContainEqual(expect.stringContaining('number-break-probe breaks across lines'));
      await page.getByTestId('number-break-probe').evaluate((el) => el.remove());
    }
    // The numbers end on the right edge, where the cost line, the fee field
    // and "Change" end; and the check turns red when they stop 4 px short.
    const ledgerEl = page.getByTestId('mint-ledger');
    expect(await ledgerTextEdgeViolations(ledgerEl), `ledger numbers at ${width} px`).toEqual([]);
    await ledgerEl.evaluate((el: HTMLElement) => { el.style.paddingRight = '4px'; });
    expect(await ledgerTextEdgeViolations(ledgerEl)).toContainEqual(expect.stringContaining('end 4.0 px before its right edge'));
    await ledgerEl.evaluate((el: HTMLElement) => { el.style.paddingRight = ''; });
    // Main rows in body size, "Paid from" in small; and the check turns red
    // when a main row is set in the small size.
    expect(await ledgerSizeViolations(ledgerEl), `ledger sizes at ${width} px`).toEqual([]);
    await page.getByTestId('mint-found-funds-commit-fee').evaluate((el: HTMLElement) => { el.style.fontSize = 'var(--form-text-small)'; });
    expect(await ledgerSizeViolations(ledgerEl)).toContainEqual(expect.stringContaining('mint-found-funds-commit-fee is'));
    await page.getByTestId('mint-found-funds-commit-fee').evaluate((el: HTMLElement) => { el.style.fontSize = ''; });
    const ledger = await ledgerEl.boundingBox();
    const paid = await page.getByTestId('mint-paid-from').boundingBox();
    expect(ledger && paid && paid.x + paid.width - (ledger.x + ledger.width), `Paid from at ${width} px runs past the ledger's right edge`).toBeLessThanOrEqual(0.5);
  }
  // A rate makes a fiat amount on every row. Below 576 px it stands under the
  // sat amount in the same cell, right-aligned and small, so a wide one does
  // not take room from the labels: every amount stays whole, the sat amount on
  // its label's first line, and nothing runs past the column. Regtest has no
  // rate, so the fiat cells are filled here with a wide figure.
  const wideFiat = formatFiatAmount(1_993_704, 100_000_000, { currency: 'USD' });
  expect(wideFiat).not.toBeNull();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const fit = await page.getByTestId('mint-ledger').evaluate((ledger, fiatText) => {
      const restore: (() => void)[] = [];
      ledger.classList.remove('ledger-no-fiat');
      restore.push(() => ledger.classList.add('ledger-no-fiat'));
      for (const cell of ledger.querySelectorAll<HTMLElement>('.ledger-fiat')) {
        const text = cell.textContent;
        cell.textContent = fiatText;
        restore.push(() => { cell.textContent = text; });
      }
      const out: string[] = [];
      const cells = [...ledger.querySelectorAll<HTMLElement>('.ledger-label, .ledger-value')];
      // Lines are read off the text (a Range), not the cell: a grid cell
      // stretches to its row, so beside a two-line label every cell is two
      // lines tall while its text is on one.
      const range = document.createRange();
      const textLines = (cell: Element): number[] => {
        range.selectNodeContents(cell);
        const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top));
        return [...new Set(tops)].sort((a, b) => a - b);
      };
      let wrapped = 0;
      let stacked = 0;
      for (const cell of cells) {
        const name = cell.getAttribute('data-testid') ?? (cell.textContent ?? '').trim();
        if (cell.getBoundingClientRect().width === 0) continue;
        if (cell.scrollWidth > cell.clientWidth + 0.5) out.push(`${name} is ${cell.scrollWidth} px in a ${cell.clientWidth} px cell`);
        const lines = textLines(cell);
        // Glyphs of two sizes on one line (the outpoint beside "Change") sit a
        // few px apart; a second line is a line height down.
        const half = parseFloat(getComputedStyle(cell).lineHeight) / 2;
        if (cell.classList.contains('ledger-label')) {
          if (lines.length > 1 && lines[lines.length - 1] - lines[0] > half) wrapped++;
          continue;
        }
        if (lines.length === 0) continue;
        if (lines[lines.length - 1] - lines[0] > half) out.push(`${name} breaks onto a second line`);
        // The fiat amount stands under its sat amount in the same cell,
        // right-aligned with it.
        const amount = cell.closest('.ledger-amount');
        if (cell.classList.contains('ledger-fiat') && amount) {
          const sat = amount.querySelector('.ledger-value:not(.ledger-fiat)');
          const satLines = sat ? textLines(sat) : [];
          if (!sat || satLines.length === 0 || !(lines[0] - satLines[satLines.length - 1] > half)) {
            out.push(`${name} does not stand under its sat amount`);
          } else {
            range.selectNodeContents(sat);
            const satRight = Math.max(...[...range.getClientRects()].map((r) => r.right));
            range.selectNodeContents(cell);
            const fiatRight = Math.max(...[...range.getClientRects()].map((r) => r.right));
            const size = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
            if (Math.abs(satRight - fiatRight) > 0.5) out.push(`${name} ends ${(satRight - fiatRight).toFixed(1)} px off its sat amount's right edge`);
            else if (!(size(cell) < size(sat)) && !sat.classList.contains('ledger-sub')) out.push(`${name} is ${size(cell)} px, not smaller than its sat amount`);
            else stacked++;
          }
          continue;
        }
        // On its label's first line: the nearest label before its cell in the row.
        let label = (amount ?? cell).previousElementSibling;
        while (label && !label.classList.contains('ledger-label')) label = label.previousElementSibling;
        const labelTop = label ? textLines(label)[0] : undefined;
        if (labelTop === undefined || Math.abs(labelTop - lines[0]) > half) out.push(`${name} does not stand on its label's first line`);
      }
      if (ledger.scrollWidth > ledger.clientWidth + 0.5) out.push(`the ledger is ${ledger.scrollWidth - ledger.clientWidth} px wider than the column`);
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      if (overflow > 0) out.push(`the page scrolls ${overflow} px sideways`);
      restore.reverse().forEach((undo) => undo());
      return { out, wrapped, stacked };
    }, wideFiat ?? '');
    expect(fit.out, `the ledger at ${width} px with a wide fiat figure`).toEqual([]);
    // The probe is only evidence if the fiat amounts did stack, one under each
    // sat amount of a main row (Commit, Reveal, the new cube, and Change or the
    // leftover).
    expect(fit.stacked, `fiat amounts under their sat amount at ${width} px`).toBeGreaterThanOrEqual(3);
    // A picture of the stacked amounts, filled the same way and put back.
    const ledgerLoc = page.getByTestId('mint-ledger');
    await ledgerLoc.evaluate((ledger, fiatText) => {
      ledger.classList.remove('ledger-no-fiat');
      for (const cell of ledger.querySelectorAll<HTMLElement>('.ledger-fiat')) {
        cell.dataset['text'] = cell.textContent ?? '';
        cell.textContent = fiatText;
      }
    }, wideFiat ?? '');
    await ledgerLoc.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${STATE_SHOTS}/form-ledger-wide-fiat-${width}.png` });
    await ledgerLoc.evaluate((ledger) => {
      ledger.classList.add('ledger-no-fiat');
      for (const cell of ledger.querySelectorAll<HTMLElement>('.ledger-fiat')) {
        cell.textContent = cell.dataset['text'] ?? '';
        delete cell.dataset['text'];
      }
    });
    console.log(`wide fiat at ${width} px: ${fit.stacked} stacked, ${fit.wrapped} labels on two lines`);
  }
  // The cost line with a rate and a large amount: regtest has no rate, so
  // the price and its fiat half are filled with wide figures. Where the
  // column does not hold the line it breaks between "You pay N sat", "($x)"
  // and "M vB" only, each whole, the size on the right edge.
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await costLine.evaluate((line, texts) => {
      for (const [id, text] of Object.entries(texts)) {
        const el = line.querySelector<HTMLElement>(`[data-testid="${id}"]`);
        if (!el) continue;
        el.dataset['text'] = el.textContent ?? '';
        el.textContent = text;
      }
    }, { 'mint-total-cost': formatSatAmount(199_370_400), 'mint-total-fiat': `(${wideFiat})` });
    const reading = await costLineReading(costLine);
    await costLine.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${STATE_SHOTS}/form-cost-line-wide-${width}.png` });
    await costLine.evaluate((line) => {
      for (const el of line.querySelectorAll<HTMLElement>('[data-text]')) {
        el.textContent = el.dataset['text'] ?? '';
        delete el.dataset['text'];
      }
    });
    console.log(`cost line at ${width} px with a wide price: ${reading.lines} lines`);
    expect(reading.violations, `the cost line at ${width} px with a wide price`).toEqual([]);
    // The probe is only evidence if the line did have to break.
    if (width === 320) expect(reading.lines, 'the wide cost line fits on one line at 320 px').toBeGreaterThan(1);
  }
  // At every width as rendered, the check holds too.
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    expect((await costLineReading(costLine)).violations, `the cost line at ${width} px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  expect(await formColumnViolations(checkout, {
    leftEdge: LEFT_DETAILS, rightEdge: RIGHT_DETAILS, required: [...REQUIRED_CLEAN, 'mint-ledger', 'mint-paid-from-label', 'mint-paid-from', 'mint-change-coin'],
  })).toEqual([]);

  await page.getByTestId('mint-change-coin').click();
  await expect(page.locator('[data-testid^="mint-expert-row-"]').first()).toBeVisible();
  // The coin's amount lives on its card, grouped like every count in the
  // checkout (a space every three digits, never a locale comma).
  await expect(page.getByTestId('mint-row-value-0')).toHaveText(/^\d{1,3}([ \u00a0]\d{3})*[ \u00a0]sat$/);
  await stateShots(page, page.getByTestId('mint-expert-details'), 'picker-open');
  // The coin cards at phone width: their strings are the SDK's, and a number
  // in them stays with its unit too.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await numberBreaks(checkout), 'a number broke from its unit at 390 px with the coin list open').toEqual([]);
  await page.setViewportSize({ width: 1280, height: 900 });
  expect(await formColumnViolations(checkout, {
    leftEdge: LEFT_PICKER, rightEdge: RIGHT_PICKER, required: [...REQUIRED_CLEAN, 'mint-ledger', 'mint-paid-from-label', 'mint-paid-from', 'mint-change-coin', 'mint-coin-list-title', 'mint-expert-row-*'],
  })).toEqual([]);

  errorGuard.assertClean();
  await context.close();
});
