/**
 * Rovo action inputs — found live. With no `inputs` declared, the Decision
 * Recorder had nowhere to put the issue key: the action answered "pass the
 * issueKey" and Rovo re-asked for confirmation in a loop.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse as load } from 'yaml';
import { firstText, invokingAccountId, resolveDecisionId, viewedIssueKey } from '../src/actions/rovo-input';
import type { Commitment } from '../src/core/types';

const manifest = load(readFileSync('manifest.yml', 'utf8')) as {
  modules: { action: { key: string; inputs?: Record<string, { type: string; required?: boolean }> }[] };
};

describe('every Rovo action declares its inputs', () => {
  it('each action has inputs, and none is named "context" (Rovo uses payload.context for the viewed issue)', () => {
    for (const a of manifest.modules.action) {
      expect(a.inputs, a.key).toBeTruthy();
      expect(Object.keys(a.inputs!), a.key).not.toContain('context');
    }
  });

  it('propose-commitment takes the issue key, and an override must name the decision and a reason', () => {
    const by = Object.fromEntries(manifest.modules.action.map((a) => [a.key, a.inputs!]));
    expect(by['propose-commitment']!.issueKey!.type).toBe('string');
    expect(by['record-override']!.commitmentId!.required).toBe(true);
    expect(by['record-override']!.reason!.required).toBe(true);
  });
});

describe('viewedIssueKey', () => {
  it('reads the issue Rovo says the person is viewing', () => {
    expect(viewedIssueKey({ context: { cloudId: 'c', jira: { issueKey: 'SHIP-5' } } })).toBe('SHIP-5');
  });
  it('is undefined off an issue, or when context is a plain string', () => {
    expect(viewedIssueKey({})).toBeUndefined();
    expect(viewedIssueKey({ context: 'project:SHIP' })).toBeUndefined();
    expect(viewedIssueKey({ context: { confluence: { contentId: '1' } } })).toBeUndefined();
  });
});

describe('firstText', () => {
  it('skips empty and non-string values', () => {
    expect(firstText(undefined, '  ', 3, ' SHIP-4 ')).toBe('SHIP-4');
  });
});

describe('resolveDecisionId', () => {
  const rec = (id: string) => ({ id }) as Commitment;
  const register = [rec('00000000-0000-4000-8000-000000000007'), rec('00000000-0000-4000-8000-000000000cad')];
  it('resolves a display id, any case', () => {
    expect(resolveDecisionId('cmt-0007', register)).toEqual({ ok: true, id: '00000000-0000-4000-8000-000000000007' });
    expect(resolveDecisionId('CMT-0CAD', register)).toEqual({ ok: true, id: '00000000-0000-4000-8000-000000000cad' });
  });
  it('passes a full id through', () => {
    expect(resolveDecisionId('00000000-0000-4000-8000-000000000007', register)).toEqual({ ok: true, id: '00000000-0000-4000-8000-000000000007' });
  });
  it('refuses an unknown or ambiguous display id rather than guessing', () => {
    expect(resolveDecisionId('CMT-9999', register).ok).toBe(false);
    const dup = [rec('a-0007'), rec('b-0007')];
    expect(resolveDecisionId('CMT-0007', dup)).toEqual({ ok: false, message: 'CMT-0007 matches 2 decisions — pass the full id' });
  });
});

describe('invokingAccountId — found live', () => {
  it('reads Forge\'s principal.accountId, where the invoking user actually is', () => {
    expect(invokingAccountId({ principal: { accountId: 'acc-1' }, installContext: 'ari:x' })).toBe('acc-1');
  });
  it('still honours a top-level accountId, and is undefined when neither is set', () => {
    expect(invokingAccountId({ accountId: 'acc-2' })).toBe('acc-2');
    expect(invokingAccountId({ installContext: 'ari:x' })).toBeUndefined();
  });
  it('no action reads context.accountId directly any more', () => {
    for (const f of ['checkCommitment', 'proposeCommitment', 'recordOverride']) {
      const src = readFileSync(`src/actions/${f}.ts`, 'utf8');
      expect(src, f).not.toMatch(/context\.accountId/);
      expect(src, f).toContain('invokingAccountId(context)');
    }
  });
});
