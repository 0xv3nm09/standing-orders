/**
 * The resolution trace in plain words (src/frontend/components/explain.js), on
 * the receipt the live site produced for SHIP-4 — so the words a judge reads
 * are checked against a real trace, not an invented one.
 */
import { describe, it, expect } from 'vitest';
import { explainTrace, summarizeTrace, displayIds } from '../src/frontend/components/explain.js';
import live from '../evidence/live/receipt-2026-12-17T13-30-42-325Z.json';

describe('the trace in plain words', () => {
  it('shows record ids as the CMT- ids a person sees elsewhere', () => {
    expect(displayIds('superseded: 00000000-0000-4000-8000-000000000003, 0ed41a6f-81c7-4a34-9993-e3cb6338a71e')).toBe(
      'superseded: CMT-0003, CMT-A71E'
    );
  });

  it('reads the live SHIP-4 receipt step by step, in order', () => {
    const steps = explainTrace(live.trace);
    expect(steps.map((s) => s.title)).toEqual([
      'Read the work',
      'Looked up decisions by scope',
      'Re-read every record',
      'Kept only what you can see',
      'Set aside drafts and retired records',
      'Not in force yet',
      'Replaced, so no longer binding',
      'Still binding',
      'Cited the narrowest',
    ]);
    expect(steps[1]!.detail).toBe('3 scope keys → 6 decisions that might apply');
    expect(steps[5]!.detail).toContain('CMT-0013');
    expect(steps[6]!.detail).toContain('CMT-0003, CMT-0005');
    expect(steps[7]!.detail).toBe('CMT-0011, CMT-0007, CMT-0009');
    expect(steps[8]!.detail).toBe('CMT-0007 — the most specific of the 3 that bind');
  });

  it('summarises the same receipt in one line', () => {
    expect(summarizeTrace(live.trace)).toBe('6 might apply → 1 not in force yet, 2 replaced → 3 bind → cites CMT-0007');
  });

  it('says plainly when nothing binds, and when it could not verify', () => {
    expect(summarizeTrace([{ step: 'binding', detail: 'none' }])).toBe('nothing binds');
    expect(explainTrace([{ step: 'unavailable', detail: 'store_read_failed' }])[0]!.title).toMatch(/refused rather than guess/);
  });
});
