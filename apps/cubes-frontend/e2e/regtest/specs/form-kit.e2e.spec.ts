/**
 * @test-kind e2e
 * Real:   cubes app on the Angular dev server (ng serve -c regtest), regtest stack (bitcoind
 *         30, ordpool-electrs, cat21-ord, stock ord, ordpool-backend); no wallet extension, a
 *         per-run watch-only xpub account holding one plain coin
 * Faked:  nothing
 * Proves: the form and the connect dialog as a visitor sees them, before a wallet, with a
 *         clean coin, with Details open and with the coin list open (HQ FORM-CONCEPT.md,
 *         "One family, one kit")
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
import {
  connectWatchOnly,
  CUBES_URL,
  fillCubeSides,
  openDetails,
  openMintCheckout,
  RENDERABLE_SIDE_IDS,
  stateShots,
} from '../regtest-helpers';

const COIN_BTC = 0.02;
const COIN_SATS = 2_000_000;

let browser: Browser;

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

  await page.getByTestId('wallet-connect-btn').click();
  const dialog = page.locator('.modal-content');
  await expect(page.getByTestId('wallet-picker-list')).toBeVisible();
  await stateShots(page, dialog, 'connect-dialog');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await connectWatchOnly(page, account.accountExtendedPublicKey);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-testid="page-title"]')).toBeVisible();
  await openDetails(page, 'configurator-advanced');
  await fillCubeSides(page, RENDERABLE_SIDE_IDS);

  await openMintCheckout(page);
  const checkout = page.getByTestId('mint-checkout');
  await expect(page.getByTestId('mint-total-cost')).toBeVisible();
  await expect(page.getByTestId('mint-btn')).toBeEnabled();
  await stateShots(page, checkout, 'form-clean');

  await openDetails(page, 'mint-advanced');
  await expect(page.getByTestId('mint-found-funds-source')).toBeVisible();
  await stateShots(page, page.getByTestId('mint-advanced'), 'form-details-open');

  await page.getByTestId('mint-change-coin').click();
  await expect(page.locator('[data-testid^="mint-expert-row-"]').first()).toBeVisible();
  await stateShots(page, page.getByTestId('mint-expert-details'), 'picker-open');

  errorGuard.assertClean();
  await context.close();
});
