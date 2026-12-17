import React from 'react';
import { Lozenge, Text, Link, Inline, Box, Code, SectionMessage, Stack, LoadingButton } from '@forge/react';

/**
 * The design grammar (docs/design.md): flat border-defined cards, uppercase
 * micro-labels, monospace for anything that identifies something, soft
 * secondary actions, counts as content. Colour never carries meaning alone.
 */

/** Tiny caps label for metadata — Vultr console style. */
export function MicroLabel({ children }) {
  return (
    <Text size="small" color="color.text.subtlest">
      {children}
    </Text>
  );
}

/** Monospace treatment for ids, selectors, keys, dates, timestamps. */
export function Mono({ children }) {
  return <Code>{children}</Code>;
}

/** A selector rendered as a neutral monospace chip. */
export function MonoChip({ children }) {
  return (
    <Box
      xcss={{
        backgroundColor: 'color.background.neutral',
        borderRadius: 'border.radius',
        padding: 'space.025',
      }}
    >
      <Code>{children}</Code>
    </Box>
  );
}

export function StatusLozenge({ status, advisory = false }) {
  if (status === 'active') {
    return (
      <Lozenge appearance={advisory ? 'new' : 'success'}>
        {advisory ? 'Binding · advisory' : 'Binding'}
      </Lozenge>
    );
  }
  if (status === 'superseded') return <Lozenge appearance="moved">Replaced</Lozenge>;
  if (status === 'draft') return <Lozenge appearance="default">Draft — not binding</Lozenge>;
  if (status === 'retired') return <Lozenge appearance="default">Retired</Lozenge>;
  return <Lozenge appearance="default">{status}</Lozenge>;
}

export function KindLabel({ kind }) {
  return <MicroLabel>{kind === 'requirement' ? 'REQUIREMENT' : 'DECISION'}</MicroLabel>;
}

export function ScopeChips({ scope }) {
  if (!scope || scope.length === 0) {
    return (
      <Inline space="space.050" alignBlock="center">
        <MicroLabel>SCOPE</MicroLabel>
        <Text size="small" color="color.text.subtle">
          Site-wide
        </Text>
      </Inline>
    );
  }
  return (
    <Inline space="space.050" alignBlock="center">
      <MicroLabel>SCOPE</MicroLabel>
      {scope.map((s) => (
        <MonoChip key={s}>{s}</MonoChip>
      ))}
    </Inline>
  );
}

/** Evidence links carry the target's title (SHIP-18), never "click here". */
export function EvidenceLinks({ evidence }) {
  const links = (evidence || []).filter(Boolean);
  return (
    <Inline space="space.050" alignBlock="center">
      <MicroLabel>EVIDENCE</MicroLabel>
      {links.length === 0 ? (
        <Text size="small" color="color.text.subtlest">
          none recorded
        </Text>
      ) : (
        links.map((url, i) => {
          const label = url.includes('/browse/') ? url.split('/browse/')[1] : `source ${i + 1}`;
          return (
            <Link key={url} href={url} openNewTab>
              {label}
            </Link>
          );
        })
      )}
    </Inline>
  );
}

/**
 * The fourth state: explicit, amber, retryable — and never shaped like an
 * empty list (FR-14).
 */
export function UnavailableCard({ message, onRetry, retrying = false }) {
  return (
    <SectionMessage appearance="warning" title="Unavailable">
      <Stack space="space.100">
        <Text>
          {message ||
            'Something is unavailable right now. Nothing was verified — an empty list would lie to you.'}
        </Text>
        {onRetry ? (
          <LoadingButton appearance="subtle" isLoading={retrying} onClick={onRetry}>
            Retry
          </LoadingButton>
        ) : null}
      </Stack>
    </SectionMessage>
  );
}
