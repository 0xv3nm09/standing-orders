import React, { useState, useEffect, useRef } from 'react';
import {
  Stack,
  Inline,
  Text,
  Textfield,
  TextArea,
  Select,
  Label,
  HelperMessage,
  ErrorMessage,
  Button,
  SectionMessage,
  User,
  Code,
} from '@forge/react';

const MAX_STATEMENT = 280;

function today() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The short form — not a document editor. The common case is two fields and
 * a save: scope and evidence arrive pre-filled from the issue (UC-02).
 */
export function CommitmentForm({
  mode = 'create',
  prefill = {},
  ownerAccountId,
  onSubmit,
  onCancel,
  busy = false,
  error = null,
  banner = null,
  overlapLookup = null,
  onSupersedeInstead = null,
}) {

  const [statement, setStatement] = useState(prefill.statement ?? '');
  const [kind, setKind] = useState(prefill.kind ?? 'decision');
  const [scopeText, setScopeText] = useState((prefill.scope ?? []).join(', '));
  const [effectiveFrom, setEffectiveFrom] = useState(prefill.effective_from ?? today());
  const [evidenceText, setEvidenceText] = useState((prefill.evidence ?? []).join(', '));
  const [localError, setLocalError] = useState(null);
  // UC-15: advisory overlap warning. Never blocks — two commitments can
  // legitimately coexist; the form's job is to show them.
  const [overlaps, setOverlaps] = useState([]);
  const [overlapDismissed, setOverlapDismissed] = useState(false);
  useEffect(() => {
    if (!overlapLookup) return undefined;
    const list = scopeText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length === 0) {
      setOverlaps([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await overlapLookup(list);
        setOverlaps(res.ok ? res.overlaps ?? [] : []);
      } catch {
        setOverlaps([]); // advisory lookup failing must not block the form
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [scopeText, overlapLookup]);
  const hasOverlaps = overlaps.length > 0 && !overlapDismissed;

  const over = statement.length > MAX_STATEMENT;

  const submit = (asDraft = false) => {
    setLocalError(null);
    if (!statement.trim()) return setLocalError('a statement is required');
    if (over) return setLocalError(`statement is ${statement.length} characters; the maximum is ${MAX_STATEMENT}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) return setLocalError('effective date must be YYYY-MM-DD');
    if (!asDraft && evidenceText.split(',').map((s) => s.trim()).filter(Boolean).length === 0) {
      return setLocalError('a binding decision needs at least one evidence link — or save it as a draft instead');
    }
    onSubmit({
      statement,
      kind,
      scope: scopeText.split(',').map((s) => s.trim()).filter(Boolean),
      effectiveFrom,
      evidence: evidenceText.split(',').map((s) => s.trim()).filter(Boolean),
      status: asDraft ? 'draft' : 'active',
    });
  };

  return (
    <Stack space="space.150">
      {banner ? (
        <SectionMessage appearance="warning" title="This replaces an existing decision">
          {banner}
        </SectionMessage>
      ) : null}

      <Stack space="space.050">
        <Label label htmlFor="so-statement">
          Statement — write it as a rule, not a summary
        </Label>
        <TextArea
          id="so-statement"
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
          minimumRows={3}
          maxLength={MAX_STATEMENT + 40}
        />
        <HelperMessage>
          Present-tense constraint, max {MAX_STATEMENT} characters — currently{' '}
          <Code>{statement.length}</Code>.
        </HelperMessage>
      </Stack>

      <Stack space="space.050">
        <Label label htmlFor="so-kind">
          Kind
        </Label>
        <Select
          id="so-kind"
          isSearchable={false}
          value={[{ label: kind === 'requirement' ? 'Requirement' : 'Decision', value: kind }]}
          onChange={(opt) => setKind(opt.value)}
          options={[
            { label: 'Decision', value: 'decision' },
            { label: 'Requirement', value: 'requirement' },
          ]}
        />
      </Stack>

      <Stack space="space.050">
        <Label label htmlFor="so-scope">
          Scope
        </Label>
        <Textfield
          id="so-scope"
          value={scopeText}
          onChange={(e) => setScopeText(e.target.value)}
          placeholder="project:SHIP, component:payments"
          isMonospaced
        />
        <HelperMessage>
          Comma-separated selectors like <Code>project:KEY</Code>, <Code>component:name</Code>. Empty
          means site-wide.
        </HelperMessage>
      </Stack>

      <Stack space="space.050">
        <Label label htmlFor="so-date">
          Effective from
        </Label>
        <Textfield
          id="so-date"
          value={effectiveFrom}
          onChange={(e) => setEffectiveFrom(e.target.value)}
          placeholder="YYYY-MM-DD"
          isMonospaced
        />
      </Stack>

      <Stack space="space.050">
        <Label label htmlFor="so-evidence">
          Evidence
        </Label>
        <Textfield
          id="so-evidence"
          value={evidenceText}
          onChange={(e) => setEvidenceText(e.target.value)}
          placeholder="https://your-site.atlassian.net/browse/SHIP-4"
        />
        <HelperMessage>At least one link is required for a binding record.</HelperMessage>
      </Stack>

      <Inline space="space.050" alignBlock="center">
        <Text size="small" color="color.text.subtlest">
          OWNER
        </Text>
        <User accountId={ownerAccountId} />
      </Inline>

      {localError || error ? <ErrorMessage>{localError || error}</ErrorMessage> : null}

      {hasOverlaps ? (
        <SectionMessage appearance="warning" title="Decisions already bind this scope">
          <Stack space="space.100">
            {overlaps.map((w) => (
              <Stack key={w.selector} space="space.050">
                <Text size="small" color="color.text.subtlest">
                  BINDING {w.selector} ALREADY:
                </Text>
                {w.existing.map((e) => (
                  <Text key={e.id}>
                    {e.displayId} — {e.statement}
                  </Text>
                ))}
              </Stack>
            ))}
            <Text>
              Two decisions can legitimately coexist. Supersede the old one instead, or create
              alongside — the register will show both.
            </Text>
            {onSupersedeInstead && overlaps[0]?.existing?.[0] ? (
              <Inline space="space.100" alignBlock="center">
                <Button
                  appearance="primary"
                  onClick={() => onSupersedeInstead(overlaps[0].existing[0])}
                >
                  Supersede {overlaps[0].existing[0].displayId} instead
                </Button>
                <Button appearance="subtle" onClick={() => setOverlapDismissed(true)}>
                  Create alongside
                </Button>
              </Inline>
            ) : null}
          </Stack>
        </SectionMessage>
      ) : null}

      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" onClick={() => submit(false)} isDisabled={busy}>
          {mode === 'supersede' ? 'Replace the old decision' : 'Save decision'}
        </Button>
        {mode === 'create' ? (
          <Button appearance="subtle" onClick={() => submit(true)} isDisabled={busy}>
            Save as draft instead
          </Button>
        ) : null}
        <Button onClick={onCancel} isDisabled={busy}>
          Cancel
        </Button>
      </Inline>
    </Stack>
  );
}
