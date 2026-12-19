import React, { useState } from 'react';
import { SectionMessage, Stack, Inline, Text, User, Code, CodeBlock, LoadingButton, Link, Button } from '@forge/react';
import { MicroLabel } from './bits.jsx';
import { TraceSteps } from './TraceSteps.jsx';

/**
 * The check's outcomes. A block names the person and the date before it
 * names the app — a decision by a human, not a system error. Ids and dates
 * render monospace; unavailable never resembles an empty list (FR-14).
 * Every verdict ships its resolution receipt behind a disclosure.
 */
export function CheckResultCard({ result, onOverride, onRetry, overriding = false }) {
  const [showTrace, setShowTrace] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  if (!result) return null;

  if (result.verdict === 'unavailable') {
    return (
      <SectionMessage appearance="warning" title="Could not check standing decisions">
        <Stack space="space.100">
          <Text>
            {result.message || 'Nothing was verified. Proceed only if a human accepts that.'}
          </Text>
          {onRetry ? (
            <LoadingButton appearance="subtle" isLoading={overriding} onClick={onRetry}>
              Retry check
            </LoadingButton>
          ) : null}
        </Stack>
      </SectionMessage>
    );
  }

  if (result.verdict === 'allow') {
    return (
      <SectionMessage appearance="success" title="Allowed">
        <Stack space="space.100">
          <Text>Nothing binds this context. The relevant standing decisions are listed above.</Text>
          <TraceDisclosure trace={result.trace} show={showTrace} onToggle={() => setShowTrace(!showTrace)} />
        </Stack>
      </SectionMessage>
    );
  }

  const c = result.citing;
  // An override is a decision too: it replaced the blocker and now binds this
  // scope, so the verdict is still 'block' (the check resolves scope, not
  // meaning). Say so plainly instead of presenting it as a fresh refusal.
  const isOverride = typeof c.statement === 'string' && c.statement.startsWith('Override:');
  const title = result.advisory
    ? 'Blocked — enforcement is off (advisory only)'
    : isOverride
      ? 'Overridden on the record — the override is now the standing decision'
      : 'Blocked by a standing decision';
  return (
    <SectionMessage appearance={result.advisory || isOverride ? 'warning' : 'error'} title={title}>
      <Stack space="space.100">
        <Text weight="semibold">{c.statement}</Text>
        <Inline space="space.050" alignBlock="center">
          <MicroLabel>DECIDED BY</MicroLabel>
          <User accountId={c.owner} />
          <MicroLabel>· EFFECTIVE</MicroLabel>
          <Code>{c.effective_from}</Code>
          <MicroLabel>·</MicroLabel>
          <Code>{c.displayId}</Code>
        </Inline>
        <Inline space="space.050" alignBlock="center">
          <MicroLabel>EVIDENCE</MicroLabel>
          {c.evidence.filter(Boolean).map((url) => (
            <Link key={url} href={url} openNewTab>
              {url.includes('/browse/') ? url.split('/browse/')[1] : 'source'}
            </Link>
          ))}
        </Inline>
        {result.explanation ? <Text>{result.explanation}</Text> : null}
        {result.bindingCount > 1 ? (
          <Text size="small" color="color.text.subtlest">
            {result.bindingCount} decisions bind this context; the narrowest scope is cited above.
          </Text>
        ) : null}
        {result.unresolved && result.unresolved.length > 0 ? (
          <Text size="small" color="color.text.warning">
            A supersession chain could not be fully resolved — review it in the register.
          </Text>
        ) : null}
        {onOverride ? (
          <LoadingButton appearance="warning" isLoading={overriding} onClick={onOverride}>
            Override with a reason
          </LoadingButton>
        ) : null}
        <TraceDisclosure trace={result.trace} show={showTrace} onToggle={() => setShowTrace(!showTrace)} />
        {result.receipt ? (
          <Stack space="space.050">
            <Button appearance="subtle" spacing="none" onClick={() => setShowReceipt(!showReceipt)} aria-expanded={showReceipt}>
              {showReceipt ? 'Hide' : 'View'} receipt JSON — exportable, replayable
            </Button>
            {showReceipt ? (
              <CodeBlock testId="so-receipt-json" language="json" text={JSON.stringify(result.receipt, null, 2)} shouldWrapLongLines />
            ) : null}
          </Stack>
        ) : null}
      </Stack>
    </SectionMessage>
  );
}

/** Receipt-grade provenance: the deterministic resolution steps, view-only. */
function TraceDisclosure({ trace, show, onToggle }) {
  if (!trace || trace.length === 0) return null;
  return (
    <Stack space="space.050">
      <Button appearance="subtle" spacing="none" onClick={onToggle} aria-expanded={show}>
        {show ? 'Hide' : 'Show'} how it decided — every step, deterministic and replayable
      </Button>
      {show ? <TraceSteps trace={trace} testId="so-check-trace" /> : null}
    </Stack>
  );
}
