import { SectionMessage, Stack, Inline, Text, User, Code, LoadingButton, Link } from '@forge/react';
import { MicroLabel } from './bits.jsx';

/**
 * The check's outcomes. A block names the person and the date before it
 * names the app — a decision by a human, not a system error. Ids and dates
 * render monospace; unavailable never resembles an empty list (FR-14).
 */
export function CheckResultCard({ result, onOverride, onRetry, overriding = false }) {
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
      <SectionMessage appearance="confirmation" title="Allowed">
        <Text>Nothing binds this context. The relevant standing decisions are listed above.</Text>
      </SectionMessage>
    );
  }

  const c = result.citing;
  return (
    <SectionMessage
      appearance={result.advisory ? 'warning' : 'error'}
      title={result.advisory ? 'Blocked — enforcement is off (advisory only)' : 'Blocked by a standing decision'}
    >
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
      </Stack>
    </SectionMessage>
  );
}
