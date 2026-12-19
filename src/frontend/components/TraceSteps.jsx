import React from 'react';
import { Stack, Inline, Text, Lozenge } from '@forge/react';
import { explainTrace } from './explain.js';

const APPEARANCE = { info: 'default', drop: 'moved', block: 'removed', ok: 'success' };

/** The resolution trace as numbered plain-language steps — what the engine did, in order. */
export function TraceSteps({ trace, testId }) {
  const steps = explainTrace(trace);
  if (steps.length === 0) return null;
  return (
    <Stack space="space.075" testId={testId}>
      {steps.map((s, i) => (
        <Inline key={`${i}-${s.title}`} space="space.100" alignBlock="start">
          <Lozenge appearance={APPEARANCE[s.tone] ?? 'default'}>{String(i + 1)}</Lozenge>
          <Stack space="space.0">
            <Text weight="semibold" size="small">{s.title}</Text>
            <Text size="small" color="color.text.subtle">{s.detail}</Text>
          </Stack>
        </Inline>
      ))}
    </Stack>
  );
}
