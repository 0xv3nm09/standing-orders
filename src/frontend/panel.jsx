import React, { useState, useEffect } from 'react';
import ForgeReconciler, {
  Text,
  Button,
  LoadingButton,
  Stack,
  Inline,
  Box,
  Heading,
  SectionMessage,
  Spinner,
  Textfield,
  useProductContext,
  ErrorMessage,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { CommitmentCard } from './components/CommitmentCard.jsx';
import { CommitmentForm } from './components/CommitmentForm.jsx';
import { CheckResultCard } from './components/CheckResultCard.jsx';
import { UnavailableCard, MicroLabel, Mono } from './components/bits.jsx';

/**
 * The issue panel (UC-03, FR-10). Header row carries the context and the
 * primary actions (Vultr-style page header); a compact stat strip makes the
 * counts legible; the four states — binding, draft, blocked, unavailable —
 * stay visually distinct (docs/design.md).
 */
const App = () => {
  const context = useProductContext();
  const ext = context?.extension ?? {};
  const issueKey = ext?.issue?.key ?? '';
  const accountId = context?.accountId ?? '';
  const siteUrl = context?.siteUrl ?? ext?.siteUrl ?? '';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  // list | create | supersede | override (override renders within the list)
  const [mode, setMode] = useState('list');
  const [supersedeTarget, setSupersedeTarget] = useState(null);
  const [check, setCheck] = useState(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showSuperseded, setShowSuperseded] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [capturing, setCapturing] = useState(false);

  const reload = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('getPanelData', { issueKey });
      setData(result);
    } catch (e) {
      setData({ unavailable: true, message: String(e) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (issueKey) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issueKey]);

  if (!issueKey) {
    return <Text>Open this panel on a Jira issue to see the decisions that bind it.</Text>;
  }

  if (loading) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" />
        <Text>Loading standing decisions…</Text>
      </Inline>
    );
  }

  if (!data || data.unavailable) {
    return <UnavailableCard message={data?.message} onRetry={reload} retrying={loading} />;
  }

  const issueUrl = siteUrl ? `${siteUrl.replace(/\/$/, '')}/browse/${issueKey}` : issueKey;
  const startCreate = () => {
    setMode('create');
    setNotice(null);
    setError(null);
  };

  const startSupersede = (c) => {
    setSupersedeTarget(c);
    setMode('supersede');
    setNotice(null);
    setError(null);
  };

  const doCreate = async (input) => {
    setBusy(true);
    setError(null);
    try {
      const res = await invoke('createCommitment', {
        ...input,
        owner: accountId,
        status: input.status === 'draft' ? 'draft' : 'active',
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        setMode('list');
        setNotice(
          input.status === 'draft'
            ? { appearance: 'information', text: 'Draft saved — it binds nothing until a human confirms it.' }
            : { appearance: 'success', text: 'Decision recorded — it is binding as of its effective date.' }
        );
        await reload();
      }
    } finally {
      setBusy(false);
    }
  };

  const doSupersede = async (input) => {
    setBusy(true);
    setError(null);
    try {
      const res = await invoke('supersedeCommitment', {
        id: supersedeTarget.id,
        ...input,
        owner: accountId,
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        setMode('list');
        setSupersedeTarget(null);
        setNotice({
          appearance: 'success',
          text: `Replaced — ${supersedeTarget.displayId} no longer binds; the chain shows both records.`,
        });
        await reload();
      }
    } finally {
      setBusy(false);
    }
  };

  const doConfirm = async (id) => {
    setBusy(true);
    try {
      const res = await invoke('confirmDraft', { id });
      if (!res.ok) setError(res.error);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const doDiscard = async (id) => {
    setBusy(true);
    try {
      await invoke('discardDraft', { id });
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const doCapture = async () => {
    setCapturing(true);
    setNotice(null);
    try {
      const res = await invoke('proposeFromThread', { issueKey });
      if (res.ok) {
        setNotice({
          appearance: 'success',
          text: `Draft ${res.draft.displayId} proposed from this thread — it binds nothing until you confirm it.`,
        });
        await reload();
      } else {
        setNotice({ appearance: 'warning', text: res.message });
      }
    } finally {
      setCapturing(false);
    }
  };

  const doCheck = async () => {
    setChecking(true);
    setNotice(null);
    try {
      const res = await invoke('runCheck', { issueKey });
      setCheck(res);
    } finally {
      setChecking(false);
    }
  };

  const startOverride = () => {
    setOverrideReason('');
    setMode('override');
  };

  const submitOverride = async () => {
    if (!overrideReason.trim()) {
      setError('Add a reason to record the override. Overrides are never silent.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await invoke('overrideBlock', { id: check.citing.id, reason: overrideReason });
      if (res.ok) {
        setMode('list');
        setNotice({
          appearance: 'success',
          text: `Override recorded — ${res.newCommitment.displayId} replaces the blocker, with your name and reason on it.`,
        });
        await doCheck();
        await reload();
      } else {
        setError(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const supersededCount = (data.superseded ?? []).length;
  const draftCount = (data.drafts ?? []).length;
  const bindingCount = (data.binding ?? []).length;
  const inListMode = mode === 'list' || mode === 'override';

  return (
    <Stack space="space.200">
      {data.advisory ? (
        <SectionMessage appearance="warning" title="Advisory mode">
          <Text>Enforcement is off site-wide. Verdicts still compute, but nothing is blocked.</Text>
        </SectionMessage>
      ) : null}

      {notice ? <SectionMessage appearance={notice.appearance}>{notice.text}</SectionMessage> : null}
      {error && mode === 'list' ? <SectionMessage appearance="error">{error}</SectionMessage> : null}

      {inListMode ? (
        <>
          {/* Panel width is narrow: the title row and the action row stack
              rather than competing for one line. */}
          <Stack space="space.100">
            <Stack space="space.0">
              <MicroLabel>STANDING DECISIONS</MicroLabel>
              <Heading size="small">{issueKey}</Heading>
            </Stack>
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Button appearance="primary" onClick={startCreate}>
                Record a decision
              </Button>
              <LoadingButton appearance="subtle" isLoading={capturing} onClick={doCapture}>
                Propose from this thread
              </LoadingButton>
            </Inline>
            <Text size="small" color="color.text.subtlest">
              Record a decision your team has settled, or let the app draft one from this issue's
              comments. A draft binds nothing until someone confirms it.
            </Text>
          </Stack>

          <Box
            xcss={{
              borderWidth: 'border.width',
              borderStyle: 'solid',
              borderColor: 'color.border',
              borderRadius: 'radius.small',
              padding: 'space.050',
              backgroundColor: 'color.background.neutral.subtle',
            }}
          >
            <Inline spread="space-between" alignBlock="center" shouldWrap>
              <Inline space="space.150" alignBlock="center">
                <Inline space="space.050" alignBlock="center">
                  <Text size="large" weight="semibold">
                    {bindingCount}
                  </Text>
                  <MicroLabel>BINDING</MicroLabel>
                </Inline>
                <MicroLabel>·</MicroLabel>
                <Inline space="space.050" alignBlock="center">
                  <Text size="large" weight="semibold" color="color.text.subtlest">
                    {supersededCount}
                  </Text>
                  <MicroLabel>REPLACED</MicroLabel>
                </Inline>
                <MicroLabel>·</MicroLabel>
                <Inline space="space.050" alignBlock="center">
                  <Text size="large" weight="semibold" color="color.text.subtlest">
                    {draftCount}
                  </Text>
                  <MicroLabel>{draftCount === 1 ? 'DRAFT' : 'DRAFTS'}</MicroLabel>
                </Inline>
              </Inline>
              <Inline space="space.050" alignBlock="center" shouldWrap>
                <MicroLabel>THIS ISSUE'S SCOPE</MicroLabel>
                {(data.selectors ?? []).length === 0 ? (
                  <Mono>—</Mono>
                ) : (
                  (data.selectors ?? []).map((s) => <Mono key={s}>{s}</Mono>)
                )}
              </Inline>
            </Inline>
          </Box>

          {bindingCount === 0 ? (
            <Text color="color.text.subtlest">
              Nothing binds this issue yet. Record what the team has settled, so agents and teammates
              see it here.
            </Text>
          ) : (
            <Stack space="space.150">
              {data.binding.map((c) => (
                <CommitmentCard
                  key={c.id}
                  c={c}
                  actions={
                    <Button appearance="subtle" spacing="none" onClick={() => startSupersede(c)}>
                      Replace…
                    </Button>
                  }
                />
              ))}
            </Stack>
          )}

          {draftCount > 0 ? (
            <Stack space="space.150">
              <MicroLabel>
                DRAFTS — NOT BINDING UNTIL A HUMAN CONFIRMS
              </MicroLabel>
              {data.drafts.map((c) => (
                <CommitmentCard
                  key={c.id}
                  c={c}
                  variant="draft"
                  actions={
                    <Inline space="space.100" alignBlock="center">
                      <Button
                        appearance="primary"
                        spacing="none"
                        onClick={() => doConfirm(c.id)}
                        isDisabled={busy}
                      >
                        Confirm
                      </Button>
                      <Button
                        appearance="subtle"
                        spacing="none"
                        onClick={() => doDiscard(c.id)}
                        isDisabled={busy}
                      >
                        Discard
                      </Button>
                    </Inline>
                  }
                />
              ))}
            </Stack>
          ) : null}

          {supersededCount > 0 ? (
            <Stack space="space.100">
              <Button
                appearance="subtle"
                spacing="none"
                aria-expanded={showSuperseded}
                onClick={() => setShowSuperseded(!showSuperseded)}
              >
                {showSuperseded ? 'Hide' : 'Show'} {supersededCount} replaced decision
                {supersededCount > 1 ? 's' : ''}
              </Button>
              {showSuperseded
                ? data.superseded.map((c) => <CommitmentCard key={c.id} c={c} variant="superseded" />)
                : null}
            </Stack>
          ) : null}

          <Inline space="space.100" alignBlock="center">
            <LoadingButton appearance="subtle" isLoading={checking} onClick={doCheck}>
              Check this work
            </LoadingButton>
            <MicroLabel>THE SAME CHECK YOUR AGENTS RUN</MicroLabel>
          </Inline>

          {checking ? (
            <Inline space="space.100" alignBlock="center">
              <Spinner size="small" />
              <Text>Resolving scope — no model involved in the verdict.</Text>
            </Inline>
          ) : null}

          {check ? (
            <CheckResultCard
              result={check}
              onOverride={
                check.verdict === 'block' && !check.advisory && mode !== 'override'
                  ? startOverride
                  : undefined
              }
              onRetry={doCheck}
              overriding={checking || busy}
            />
          ) : null}

          {mode === 'override' && check && check.citing ? (
            <Box
              xcss={{
                borderWidth: 'border.width',
                borderStyle: 'solid',
                borderColor: 'color.border.warning',
                borderRadius: 'radius.small',
                padding: 'space.200',
              }}
            >
              <Stack space="space.100">
                <MicroLabel>OVERRIDE {check.citing.displayId}</MicroLabel>
                <Text>
                  This creates a new decision that replaces the current one. Your name and reason
                  will be on it — there is no dismiss and no ignore-once.
                </Text>
                <Textfield
                  value={overrideReason}
                  onChange={(e) => {
                    setOverrideReason(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Why does this decision no longer apply?"
                />
                {error ? <ErrorMessage>{error}</ErrorMessage> : null}
                <Inline space="space.100" alignBlock="center">
                  <Button appearance="warning" onClick={submitOverride} isDisabled={busy}>
                    Record override
                  </Button>
                  <Button onClick={() => setMode('list')} isDisabled={busy}>
                    Cancel
                  </Button>
                </Inline>
              </Stack>
            </Box>
          ) : null}
        </>
      ) : null}

      {mode === 'create' ? (
        <CommitmentForm
          prefill={{ scope: data.selectors, evidence: [issueUrl] }}
          ownerAccountId={accountId}
          onSubmit={doCreate}
          onCancel={() => setMode('list')}
          busy={busy}
          error={error}
          overlapLookup={async (scope) => invoke('checkOverlap', { scope })}
          onSupersedeInstead={(c) => startSupersede(c)}
        />
      ) : null}

      {mode === 'supersede' && supersedeTarget ? (
        <CommitmentForm
          mode="supersede"
          prefill={{
            statement: supersedeTarget.statement,
            kind: supersedeTarget.kind,
            scope: supersedeTarget.scope,
            evidence: supersedeTarget.evidence,
          }}
          ownerAccountId={accountId}
          banner={`This will replace ${supersedeTarget.displayId}, which stops binding immediately. Both records stay readable.`}
          onSubmit={doSupersede}
          onCancel={() => {
            setMode('list');
            setSupersedeTarget(null);
          }}
          busy={busy}
          error={error}
        />
      ) : null}
    </Stack>
  );
};

ForgeReconciler.render(<App />);
