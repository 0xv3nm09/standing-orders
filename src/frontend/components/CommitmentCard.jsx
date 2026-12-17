import React, { useState } from 'react';
import { Stack, Inline, Text, User, Box, Button, Lozenge, CodeBlock } from '@forge/react';
import { StatusLozenge, KindLabel, ScopeChips, EvidenceLinks, MicroLabel, Mono } from './bits.jsx';

/**
 * View-only technical surface: the stored KVS document behind the card.
 * Read-only by design — records change through supersession and override,
 * which are audited flows, never by editing JSON.
 */
export function RecordDisclosure({ json }) {
  const [open, setOpen] = useState(false);
  if (!json) return null;
  return (
    <Stack space="space.050">
      <Button appearance="subtle" spacing="none" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Hide record JSON' : 'View record JSON'}
      </Button>
      {open ? (
        <CodeBlock testId="so-record-json" language="json" text={json} shouldWrapLongLines />
      ) : null}
    </Stack>
  );
}

/**
 * One commitment card — flat, border-defined, monospace technicals, caps
 * micro-labels (docs/design.md). The statement is the content; metadata
 * steps down and stays quiet. Four treatments: binding solid / draft dashed
 * discovery / superseded struck with a forward pointer / block (in
 * CheckResultCard).
 */
export function CommitmentCard({ c, variant = 'binding', actions = null }) {
  const superseded = variant === 'superseded' || c.status === 'superseded';
  const draft = variant === 'draft' || c.status === 'draft';
  return (
    <Box
      xcss={{
        borderWidth: 'border.width',
        borderStyle: draft ? 'dashed' : 'solid',
        borderColor: draft ? 'color.border.discovery' : 'color.border',
        borderRadius: 'radius.small',
        backgroundColor: 'color.background.neutral.subtle',
        padding: 'space.200',
      }}
    >
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Inline space="space.100" alignBlock="center">
            <StatusLozenge status={c.status} effectiveFrom={c.effective_from} />
            <KindLabel kind={c.kind} />
            <Mono>{c.displayId}</Mono>
          </Inline>
          <Inline space="space.050" alignBlock="center">
            <MicroLabel>EFFECTIVE</MicroLabel>
            <Mono>{c.effective_from}</Mono>
          </Inline>
        </Inline>

        <Text
          weight="semibold"
          maxLines={3}
          as={superseded ? 'strike' : undefined}
          color={superseded ? 'color.text.subtlest' : 'color.text'}
        >
          {c.statement}
        </Text>
        {c.review_by && c.review_by < new Date().toISOString().slice(0, 10) ? (
          <Text size="small" color="color.text.subtlest">
            Review was due {c.review_by} — it still binds; a review date is a fact, not a score.
          </Text>
        ) : null}
        {c.unresolvedChain ? (
          <Text size="small" color="color.text.warning">
            Supersession chain could not be fully resolved — this record still binds. Review it in
            the register.
          </Text>
        ) : null}

        <Inline space="space.100" alignBlock="center">
          <MicroLabel>DECIDED BY</MicroLabel>
          <User accountId={c.owner} />
          {c.replacedBy ? (
            <Inline space="space.050" alignBlock="center">
              <MicroLabel>· REPLACED BY</MicroLabel>
              <Mono>{c.replacedBy}</Mono>
            </Inline>
          ) : null}
        </Inline>

        <ScopeChips scope={c.scope} />
        <EvidenceLinks evidence={c.evidence} />

        {actions ? (
          <Inline space="space.100" alignBlock="center">
            {actions}
          </Inline>
        ) : null}
        <RecordDisclosure json={c.recordJson} />
      </Stack>
    </Box>
  );
}
