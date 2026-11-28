/**
 * @test-kind unit
 * Real:   MintError rendered through Angular's TestBed (jsdom)
 * Faked:  console.error -> a spy, so the diagnosis line can be read
 * Proves: a failed mint shows the SDK's sentence for the reader and never the raw text
 *         (errorMessage) or its code; the raw text and the failureCode go to the console in one
 *         line; with no sentence from the SDK a neutral one stands in
 */
import { Input, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MintError } from './mint-error';

/** What the SDK writes when electrs answers 503 on the UTXO list (inscribe-mint-orchestrator.ts). */
const RAW = 'Failed to load UTXOs: GET http://127.0.0.1:3010/api/address/bcrt1q/utxo HTTP 503';
const SENTENCE = 'The coins in your wallet could not be loaded. Check your connection and reload the page.';

function render(userMessage: string | null, failureCode: string | null): HTMLElement {
  const fixture = TestBed.createComponent(MintError);
  fixture.componentRef.setInput('userMessage', userMessage);
  fixture.componentRef.setInput('errorMessage', RAW);
  fixture.componentRef.setInput('failureCode', failureCode);
  fixture.detectChanges();
  TestBed.tick();
  return fixture.nativeElement as HTMLElement;
}

describe('MintError: the reader gets a sentence, the console gets the raw text', () => {
  let logged: string[];

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    // JIT cannot see signal inputs before the class is instantiated; the CLI
    // adds exactly these decorators for JIT builds.
    Input({ isSignal: true, alias: 'userMessage', required: true } as never)(MintError.prototype, 'userMessage');
    Input({ isSignal: true, alias: 'errorMessage', required: true } as never)(MintError.prototype, 'errorMessage');
    Input({ isSignal: true, alias: 'failureCode', required: false } as never)(MintError.prototype, 'failureCode');
    logged = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { logged.push(args.join(' ')); });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the SDK sentence on a failed coin read, and the raw text and code only in the console', () => {
    const el = render(SENTENCE, 'coins-unavailable');
    expect(el.querySelector('[data-testid="mint-error-message"]')?.textContent?.trim()).toBe(`❌ ${SENTENCE}`);
    expect(el.textContent).not.toContain('HTTP 503');
    expect(el.textContent).not.toContain('coins-unavailable');
    expect(logged).toEqual([`[cubes] mint failed (coins-unavailable): ${RAW}`]);
  });

  it('stands in with a neutral sentence when the SDK has none', () => {
    const el = render(null, null);
    expect(el.querySelector('[data-testid="mint-error-message"]')?.textContent?.trim())
      .toBe('❌ Something went wrong with this mint. Try again, or reload the page if it keeps happening.');
    expect(el.textContent).not.toContain('HTTP 503');
    expect(logged).toEqual([`[cubes] mint failed (no code): ${RAW}`]);
  });
});
