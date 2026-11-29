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
 *         the SDK's LEDGER_LABELS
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
import { LEDGER_LABELS } from 'ordpool-sdk';
import { connectDialogViolations, formColumnViolations, ledgerTextEdgeViolations, numberBreaks } from '../form-alignment';
import {
  connectWatchOnly,
  CUBES_URL,
  fillCubeSides,
  openDetails,
  openMintCheckout,
  RENDERABLE_SIDE_IDS,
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
  await stateShots(page, checkout, 'form-clean');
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
  await page.setViewportSize({ width: 390, height: 844 });
  for (const width of [390, 1280]) {
    if (width === 1280) await page.setViewportSize({ width: 1280, height: 900 });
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
    if (width === 390) await expect(page.getByTestId('mint-found-funds-commit-vsize')).toBeHidden();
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
    const ledger = await ledgerEl.boundingBox();
    const paid = await page.getByTestId('mint-paid-from').boundingBox();
    expect(ledger && paid && paid.x + paid.width - (ledger.x + ledger.width), `Paid from at ${width} px runs past the ledger's right edge`).toBeLessThanOrEqual(0.5);
  }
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
