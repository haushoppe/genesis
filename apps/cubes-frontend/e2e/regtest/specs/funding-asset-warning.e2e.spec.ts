/**
 * @test-kind e2e
 * Real:   cubes app on the Angular dev server (ng serve -c regtest), regtest stack (bitcoind
 *         30, ordpool-electrs, cat21-ord, stock ord, ordpool-backend); no wallet extension, a
 *         per-run watch-only xpub account
 * Faked:  nothing
 * Proves: a one-address wallet whose only coin carries an inscription, cat, rune or rare sat
 *         keeps the mint button disabled, shows the named-assets warning and a coin picker
 *         naming the seeded asset, and enables only after an explicit pick
 */
import { test, expect, Browser, Page } from '@playwright/test';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { randomBytes } from '@noble/hashes/utils';

import {
  connectWatchOnly,
  CUBES_URL,
  fillCubeSides,
  openDetails,
  openMintCheckout,
  RENDERABLE_SIDE_IDS,
  stateShots,
  STATE_SHOTS,
} from '../regtest-helpers';
import {
  getOrdInscription,
  makeWatchOnlyTestAccount,
  seedDirtyCoin,
  type DirtyCoinAsset,
  mineBlocks,
  rpc,
  waitForElectrsSync,
  installContextErrorGuard,
  launchOfflineBrowser,
} from 'ordpool-sdk/e2e';

/**
 * What the reader is TOLD when the only coin that can fund the mint carries
 * something they would lose by spending it.
 *
 * Every other spec here funds with a clean coin, so the guard resolves to
 * `auto` and says nothing, which is the correct silent default and proves
 * nothing about this path. Here the wallet holds a dirty coin and NOTHING
 * ELSE, so the guard has to choose between informing and blocking.
 *
 * Watch-only derives one address and uses it for both payment and ordinals, so
 * `isOneAddressWallet` is true and this is the BLOCKING case: assets and
 * spending money share a lane, an accidental spend is easy and invisible, and
 * the CTA must stay disabled until the reader picks a coin explicitly.
 *
 * The notice case (a wallet with a separate payment address, informed and
 * allowed to proceed) needs an extension wallet and lives with those specs.
 */

const CUBE_SIDE_IDS = RENDERABLE_SIDE_IDS;

/** Covers the ~6 300-sat requirement many times over, so nothing here turns on size. */
const DIRTY_SATS = 300_000;

/**
 * All four classes, which watch-only makes safe to loop: it derives a FRESH
 * account per case, so no case inherits the previous one's coin. The sibling
 * notice spec cannot do this, because Leather's seed is fixed and its address
 * accumulates across runs.
 */
const ASSETS: DirtyCoinAsset[] = ['inscription', 'cat', 'rune', 'rareSat'];


let browser: Browser;

test.beforeAll(async () => {
  const tip = Number(rpc('getblockcount').trim());
  if (tip < 101) {
    throw new Error(`regtest tip is ${tip} (<101). Run: bash e2e/regtest/regtest-bootstrap.sh`);
  }
  // No wallet extension, so launchOfflineBrowser instead of launchWalletContext,
  // with the same guarantees: the dead proxy is checked first, nothing but
  // loopback and the regtest stack resolves, and with ORDPOOL_E2E_NET_LOG_DIR
  // set the net log records what the browser sent.
  browser = await launchOfflineBrowser({ name: 'funding-warning' });
});

test.afterAll(async () => {
  await browser?.close();
});

for (const asset of ASSETS) {
  test(`funding-warning: a one-address wallet whose only coin carries ${asset} is BLOCKED and told why`, async () => {
  const account = makeWatchOnlyTestAccount({ seed: randomBytes(32) });
  const address = account.addressAt(0);

  // The ONLY coin. No clean coin anywhere, which is what forces the decision.
  const dirty = await seedDirtyCoin({ asset, address, valueSats: DIRTY_SATS });
  await waitForElectrsSync(mineBlocks(1));

  const context = await browser.newContext();
  // Fails the test on any console.error or uncaught exception from a page of this context.
  const errorGuard = installContextErrorGuard(context);
  const page: Page = await context.newPage();

  await page.goto(CUBES_URL, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-testid="page-title"]')).toBeVisible();
  await connectWatchOnly(page, account.accountExtendedPublicKey);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-testid="page-title"]')).toBeVisible();
  await openDetails(page, 'configurator-advanced');
  await fillCubeSides(page, CUBE_SIDE_IDS);
  await openMintCheckout(page);

  // The warning, not the notice: this wallet cannot separate the two lanes.
  const warning = page.locator('[data-testid="mint-expert-required"]');
  await expect(warning).toBeVisible();
  await expect(page.locator('[data-testid="mint-asset-notice"]')).toHaveCount(0);
  // Worded for THIS cause: the scan named the asset, and the wallet keeps it on
  // the address that pays. The page passes the SDK's cause through to the
  // warning, so a wrong or fixed cause shows the reader another reason.
  await expect(warning).toHaveAttribute('data-cause', 'named-assets');
  await expect(warning).toContainText('This wallet keeps them on the same address as its spending money');
  // Its one action leads to the coin list, where each card names what its
  // coin carries.
  await expect(warning.getByRole('button', { name: 'Choose a coin' })).toBeVisible();

  // BLOCKED. The whole point: an asset-bearing coin is never spent by default.
  await expect(page.locator('[data-testid="mint-btn"]')).toBeDisabled();

  // The picker opens itself and offers the coin, so the block is a decision the
  // reader can make rather than a dead end.
  await expect(page.locator('[data-testid="mint-expert-details"]')).toHaveAttribute('open', '');
  if (asset === 'inscription') {
    await stateShots(page, page.locator('[data-testid="mint-expert-details"]'), 'checkout-picker-open');
  }

  // Framed so the WARNING and the DISABLED button are in one viewport. A
  // screenshot of the right page scrolled to the wrong place documents nothing,
  // and if the two cannot be seen together that is a finding about the layout
  // rather than about the framing.
  await warning.scrollIntoViewIfNeeded();
  const shot = page.locator('[data-testid="mint-checkout"]');
  if (asset === 'inscription') {
    fs.mkdirSync(STATE_SHOTS, { recursive: true });
    await shot.screenshot({ path: path.resolve(STATE_SHOTS, 'funding-warning-one-address.png') });
    await stateShots(page, warning, 'funding-warning-one-address');
  }

  // Names the SPECIFIC asset, which is the difference between a warning and a
  // useful one. Asserting that "a warning appeared" would pass against a panel
  // describing a different coin, which is exactly the two-source failure the
  // SDK removed by putting the assets on the recommendation.
  // What identifies a coin's contents differs BY CLASS, so assert what that
  // class actually shows rather than forcing one shape on all four.
  //
  // A cat is named by its cat NUMBER, the one a holder knows, linked to its
  // cat page. The number is read here from the regtest cat21-ord, the index
  // the app's scan reads too, so the assertion names THIS cat rather than "a
  // cat", without taking the expected value from the code under test. A fresh
  // chain's first cat is #0, which also keeps the falsy-number trap in view.
  const picker = page.locator('[data-testid="mint-expert-details"]');
  if (asset === 'cat') {
    const { number } = await getOrdInscription(dirty.assetId);
    await expect(picker).toContainText(`Cat #${number}`);
    await expect(picker.locator(`a[href$="/cat/${number}"]`)).toHaveCount(1);
  } else if (asset === 'rune') {
    await expect(picker).toContainText(dirty.assetId);
  } else if (asset === 'rareSat') {
    await expect(picker).toContainText(/rare sat:/);
    await expect(picker).toContainText(dirty.assetId);
  } else {
    // An inscription id is shortened in the middle, the full id in title.
    await expect(picker).toContainText(`${dirty.assetId.slice(0, 6)}...${dirty.assetId.slice(-6)}`);
    await expect(picker.locator(`[title="${dirty.assetId}"]`)).toHaveCount(1);
  }

  // THE FEE COLUMN. Per-coin cost is a consequence of picking that coin exactly
  // as its assets are, so it belongs on the row. The qualifier is not decoration
  // here: a cube is commit + reveal, and the same figure on a mint surface is
  // one transaction, so the word is what stops a reader comparing two different
  // things across two sites.
  if (asset === 'inscription') {
    const fee = page.locator('[data-testid="mint-row-fee"]').first();
    await expect(fee).toBeVisible();
    await expect(fee).toContainText('(commit + reveal)');
    // The family money shape: space-grouped sats. The fiat half is absent when
    // no rate is known, and must never appear as 0 or a dash.
    await expect(fee).toContainText(/\d[\d\u202f\u00a0 ]* sat/);
    await expect(fee).not.toContainText(/~\$0\b|~\$-|\(\s*-\s*\)/);
  }

  // The EXPERT state: the reader overrides the block by picking the coin the
  // guard refused. Asserted, not just photographed: after the explicit pick the
  // CTA must become usable, or picking the card is a choice that does nothing.
  if (asset === 'inscription') {
    await page.locator('[data-testid="mint-expert-details"] label.coin-card')
      .filter({ has: page.locator('.coin-card-asset') }).first()
      .locator('input[type="radio"]').check();
    await expect(page.locator('[data-testid="mint-btn"]')).toBeEnabled();
    await expect(page.locator('[data-testid="mint-checkout"]')).toContainText(/You picked this coin/i);
    // The picked coin is named by outpoint under "Paid from" in Details, the
    // txid shortened in the middle and the full outpoint in title.
    const paidFrom = page.locator('[data-testid="mint-found-funds-source"]');
    await expect(paidFrom).toHaveText(/^[0-9a-f]{6}\.\.\.[0-9a-f]{6}:\d+$/);
    await expect(paidFrom).toHaveAttribute('title', /^[0-9a-f]{64}:\d+$/);
    fs.mkdirSync(STATE_SHOTS, { recursive: true });
    await page.locator('[data-testid="mint-checkout"]').screenshot({
      path: path.resolve(STATE_SHOTS, 'funding-expert-picked.png'),
    });
    await stateShots(page, page.locator('[data-testid="mint-asset-notice"]'), 'funding-expert-picked');
  }

  if (asset === 'inscription') {
    const contrast = await page.evaluate(() => {
      // A measurement is code and can be wrong in the same shape as the thing
      // it measures. This one reads colours as OPAQUE: given rgba() it would
      // ignore the alpha and compute a confident ratio for a colour nobody
      // sees. Rather than composite (which needs the full stack and is its own
      // source of error), refuse to answer, so a translucent layer surfaces as
      // an explicit gap instead of a number that looks fine.
      const lum = (c: string) => {
        const m = c.match(/\d+(\.\d+)?/g)!.map(Number);
        if (m.length > 3 && m[3] < 1) throw new Error(`translucent colour ${c}: this measurement assumes opaque`);
        const [r, g, b] = m.slice(0, 3).map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const groundOf = (el: Element): string => {
        let n: Element | null = el;
        while (n) {
          const bg = getComputedStyle(n).backgroundColor;
          if (bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) return bg;
          n = n.parentElement;
        }
        return 'rgb(255,255,255)';
      };
      const out: Record<string, unknown> = {};
      for (const [k, sel] of [['assetLine', '[data-testid="mint-expert-details"] .coin-card-asset'],
                              // Measured after the pick, where the notice's action is the way back to the cards.
                              ['chooseAnotherCoin', '[data-testid="mint-asset-notice-choose"]']] as const) {
        const el = document.querySelector(sel);
        if (!el) { out[k] = 'ABSENT'; continue; }
        const cs = getComputedStyle(el);
        const fg = cs.color;
        const bg = /rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) ? groundOf(el.parentElement!) : cs.backgroundColor;
        const l1 = lum(fg), l2 = lum(bg);
        out[k] = { text: (el as HTMLElement).innerText.trim().slice(0, 20), fg, bg,
                   ratio: Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2)) };
      }
      return out;
    });
    // WCAG AA: 4.5:1 for normal text. Asserted, not logged, because the
    // failure mode is a pairing rather than a value: every colour involved is
    // individually valid and only the combination fails, so it survives being
    // looked at. The asset line is the card's one signal that the coin
    // carries something; the notice's action is the way back to the cards.
    for (const [key, m] of Object.entries(contrast as Record<string, { text: string; fg: string; bg: string; ratio: number }>)) {
      expect(
        m.ratio,
        `${key} ("${m.text}") renders ${m.fg} on ${m.bg} at ${m.ratio}:1, under the 4.5:1 AA floor`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  }

  errorGuard.assertClean();
  await context.close();
  });
}
