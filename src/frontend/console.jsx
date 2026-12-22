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
  Lozenge,
  Tabs,
  TabList,
  Tab,
  TabPanel,
  Select,
  Toggle,
  DynamicTable,
  EmptyState,
  Link,
  LinkButton,
  CodeBlock,
  User,
  useProductContext,
  Code,
  ErrorMessage,
} from '@forge/react';
import { invoke } from '@forge/bridge';
// The same fixture the seed resolver writes, so the counts below cannot drift from it.
import seedData from '../store/seed-data.json';
import { CommitmentCard } from './components/CommitmentCard.jsx';
import { CommitmentForm } from './components/CommitmentForm.jsx';
import { UnavailableCard, MicroLabel, Mono, isScheduled } from './components/bits.jsx';
import { RecordDisclosure } from './components/CommitmentCard.jsx';
import { TraceSteps } from './components/TraceSteps.jsx';
import { summarizeTrace } from './components/explain.js';

/**
 * The register console (UC-01, UC-10, UC-11). Vultr-console grammar
 * (docs/design.md): hero header with the counts as a stat strip, tabs —
 * Register, Audit, Settings (three, not seven) — flat cards, monospace
 * technicals. The seed flow reports progress per step and a partial failure
 * is itemised, never shown as a complete register.
 */
const SEED_COUNTS = {
  issues: seedData.issues.length,
  comments: seedData.discussionComments.length,
  decisions: seedData.commitments.length,
  chains: seedData.commitments.filter((c) => c.status === 'superseded').length,
};
const SEED_STEPS = [
  { key: 'project', label: 'Create the SHIP project' },
  { key: 'components', label: 'Create payments and platform components' },
  { key: 'issues', label: `Create ${SEED_COUNTS.issues} example issues` },
  { key: 'discussion', label: `Write the ${SEED_COUNTS.comments}-comment decision thread` },
  { key: 'commitments', label: `Write ${SEED_COUNTS.decisions} standing decisions (${SEED_COUNTS.chains} of them replaced by newer ones)` },
  { key: 'finalize', label: 'Mark the example team ready' },
];

/** View-only receipt JSON for a use-case row. */
function ReceiptDisclosure({ receipt }) {
  const [steps, setSteps] = useState(false);
  const [open, setOpen] = useState(false);
  if (!receipt) return null;
  return (
    <Stack space="space.050">
      <Inline space="space.200">
        <Button appearance="subtle" spacing="none" onClick={() => setSteps(!steps)} aria-expanded={steps}>
          {steps ? 'Hide' : 'Show'} how it decided
        </Button>
        <Button appearance="subtle" spacing="none" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Hide' : 'View'} receipt JSON
        </Button>
      </Inline>
      {steps ? <TraceSteps trace={receipt.trace} testId="so-scenario-steps" /> : null}
      {open ? (
        <CodeBlock testId="so-scenario-receipt" language="json" text={JSON.stringify(receipt, null, 2)} shouldWrapLongLines />
      ) : null}
    </Stack>
  );
}

/**
 * The path a first-time viewer (or a demo video) takes through the product:
 * every step happens on a real Jira or Rovo surface, in the order that tells
 * the story — a decision binds, the check cites it, an agent proposes, a
 * human confirms or overrides on the record, the gate holds, the graph finds it.
 */
const DemoPath = ({ siteUrl, onUseCases, onAudit, onSettings }) => {
  const base = siteUrl.replace(/\/$/, '');
  const steps = [
    {
      title: 'See what binds a real issue',
      body: 'Open SHIP-4. Click the apps icon (a small grid) just under the issue title, then Standing Orders. The panel lists the 3 decisions that bind SHIP-4, newest first, and its description explains the work.',
      link: { href: `${base}/browse/SHIP-4`, label: 'Open SHIP-4' },
    },
    {
      title: 'Check the work — code decides, and cites',
      body: 'Click Check this work. The verdict is BLOCK, citing CMT-0007 with its owner, date and evidence. Expand the receipt: every step is deterministic.',
    },
    {
      title: 'Let an agent propose — a person confirms',
      body: 'Open SHIP-5 and ask the Decision Recorder in Rovo to propose a decision from the thread. It arrives here as a draft; it binds nothing until you confirm it.',
      link: { href: `${base}/browse/SHIP-5`, label: 'Open SHIP-5' },
    },
    {
      title: 'Override on the record',
      body: 'Back on SHIP-4, override the block with a reason. The override replaces CMT-0007 with your name and reason on it, and appears in the audit log.',
      action: { label: 'Open the audit log', onClick: onAudit },
    },
    {
      title: 'Find it from anywhere',
      body: 'Sync the Teamwork Graph mirror, then search Rovo for "production change": the site-wide decision CMT-0013 is there, readable by every agent.',
      action: { label: 'Open settings', onClick: onSettings },
    },
    {
      title: 'Prove it end to end',
      body: 'Run every use case against this site: each one runs the real write path and shows its receipt.',
      action: { label: 'Run the use cases', onClick: onUseCases },
    },
  ];
  return (
    <Stack space="space.100">
      <MicroLabel>THE DEMO PATH — SIX STEPS ON REAL SURFACES</MicroLabel>
      {steps.map((s, i) => (
        <Inline key={s.title} space="space.100" alignBlock="start">
          <Lozenge appearance="new">{String(i + 1)}</Lozenge>
          <Stack space="space.025">
            <Text weight="semibold">{s.title}</Text>
            <Text size="small" color="color.text.subtle">
              {s.body}
            </Text>
            {s.link ? (
              <Link href={s.link.href} openNewTab>
                {s.link.label}
              </Link>
            ) : null}
            {s.action ? (
              <Inline>
                <Button appearance="subtle" spacing="compact" onClick={s.action.onClick}>
                  {s.action.label}
                </Button>
              </Inline>
            ) : null}
          </Stack>
        </Inline>
      ))}
    </Stack>
  );
};

const ACTION_LABELS = {
  create: 'created',
  confirm: 'confirmed',
  discard: 'discarded a draft',
  'mirror-sync': 'ran a mirror sync',
  supersede: 'superseded',
  'supersede-failed': 'supersession failed',
  block: 'blocked an action',
  override: 'overrode',
  retire: 'retired',
  seed: 'seeded example data',
  unseed: 'removed example data',
  'advisory-on': 'disabled enforcement (advisory on)',
  'advisory-off': 'enabled enforcement',
  'check-failed': 'a check failed',
};

const App = () => {
  const context = useProductContext();
  const accountId = context?.accountId ?? '';
  const siteUrl = context?.siteUrl ?? context?.extension?.siteUrl ?? '';

  const [data, setData] = useState(null);
  const [audit, setAudit] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const [loading, setLoading] = useState(true);

  // Seed flow
  const [seeding, setSeeding] = useState(false);
  const [seedStepIndex, setSeedStepIndex] = useState(-1);
  const [seedResults, setSeedResults] = useState([]);
  const [seedFailed, setSeedFailed] = useState(false);
  const [seedDone, setSeedDone] = useState(false);
  const [removing, setRemoving] = useState(false);

  // Register
  const [scopeFilter, setScopeFilter] = useState(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showSuperseded, setShowSuperseded] = useState(true);
  const [selectedTab, setSelectedTab] = useState(0);
  const [seedFlow, setSeedFlow] = useState(false);
  const [reviewFilter, setReviewFilter] = useState('all');
  const [csv, setCsv] = useState(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [supersedeTarget, setSupersedeTarget] = useState(null);
  // WP-7: use-case rows, appended one at a time as each real run lands
  const [useCaseRows, setUseCaseRows] = useState([]);
  const [useCaseRunning, setUseCaseRunning] = useState(false);
  const [useCaseLoaded, setUseCaseLoaded] = useState(false);
  const [receiptOpenFor, setReceiptOpenFor] = useState(null);
  const [overlapTarget, setOverlapTarget] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [proof, setProof] = useState(null);
  const [proofBusy, setProofBusy] = useState(false);
  const [indexBusy, setIndexBusy] = useState(false);
  const [indexCheck, setIndexCheck] = useState(null);
  const toggleReceipt = (key) => setReceiptOpenFor(receiptOpenFor === key ? null : key);

  const reload = async () => {
    setLoading(true);
    try {
      const [d, a, diag] = await Promise.all([
        invoke('getConsoleData'),
        invoke('getAudit'),
        invoke('getDiagnostics').catch(() => null),
      ]);
      setData(d);
      setAudit(a);
      setDiagnostics(diag);
      setUpdatedAt(new Date());
    } catch (e) {
      setData({ unavailable: true, message: String(e) });
    } finally {
      setLoading(false);
    }
  };

  // Live register: a decision confirmed from an issue panel, a draft proposed
  // by the Rovo agent, or an override recorded elsewhere appears here without
  // a reload. A quiet refresh — no spinner, the page never jumps — and only
  // while nothing on this page is mid-edit.
  const refreshQuietly = async () => {
    try {
      const [d, a] = await Promise.all([invoke('getConsoleData'), invoke('getAudit')]);
      if (d && !d.unavailable) {
        setData(d);
        setAudit(a);
        setUpdatedAt(new Date());
      }
    } catch {
      /* keep the last good view; the next tick retries */
    }
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buildProof = async () => {
    setProofBusy(true);
    try {
      setProof(await invoke('getProofBundle', { siteUrl }));
    } catch (e) {
      setProof({ ok: false, message: String(e) });
    } finally {
      setProofBusy(false);
    }
  };

  const quiet = !seeding && !creating && !busy && !removing && !supersedeTarget && !overlapTarget;
  useEffect(() => {
    if (!quiet) return undefined;
    const id = setInterval(refreshQuietly, 10000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiet]);

  const runSeed = async () => {
    setSeeding(true);
    setSeedFailed(false);
    setSeedDone(false);
    const results = [];
    let failed = false;
    for (let i = 0; i < SEED_STEPS.length; i++) {
      setSeedStepIndex(i);
      try {
        const res = await invoke('seedStep', { step: SEED_STEPS[i].key, siteUrl });
        results.push({ step: SEED_STEPS[i].label, ok: res.ok, detail: res.detail });
        if (!res.ok) {
          failed = true;
          break;
        }
      } catch (e) {
        results.push({ step: SEED_STEPS[i].label, ok: false, detail: String(e) });
        failed = true;
        break;
      }
      setSeedResults([...results]);
    }
    setSeedResults([...results]);
    setSeedStepIndex(-1);
    setSeeding(false);
    setSeedFailed(failed);
    if (!failed) {
      setSeedDone(true);
      await reload();
    }
  };

  // Reload keeps the SHIP project and its issues and puts the decisions back
  // as seeded — overrides and drafts made since are removed.
  const [resetting, setResetting] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const resetExample = async () => {
    setResetting(true);
    setResetResult(null);
    try {
      setResetResult(await invoke('resetExampleDecisions', { siteUrl }));
      await reload();
    } catch (e) {
      setResetResult({ ok: false, detail: String(e) });
    } finally {
      setResetting(false);
    }
  };

  const removeSeed = async () => {
    setRemoving(true);
    try {
      await invoke('removeSeedData');
      await reload();
    } finally {
      setRemoving(false);
    }
  };

  if (loading) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" />
        <Text>Loading your team's decisions…</Text>
      </Inline>
    );
  }

  if (!data || data.unavailable) {
    return <UnavailableCard message={data?.message} onRetry={reload} retrying={loading} />;
  }

  // ── Seed screen (one click, no configuration) ──────────────────────────
  const needsSeed = seedFlow || (!data.seeded && (data.commitments ?? []).length === 0);
  if (needsSeed) {
    return (
      <Box
        xcss={{
          borderWidth: 'border.width',
          borderStyle: 'solid',
          borderColor: 'color.border',
          borderRadius: 'radius.small',
          backgroundColor: 'color.background.neutral.subtle',
          padding: 'space.400',
        }}
      >
        <Stack space="space.200" alignInline="center">
          <Stack space="space.050" alignInline="center">
            <Heading size="medium">Standing Orders</Heading>
            <Text color="color.text.subtlest">
              Your team&rsquo;s decisions, where your agents can&rsquo;t miss them.
            </Text>
          </Stack>

          <Text color="color.text.subtlest" align="center">
            Loading the example team creates one Jira project (<Mono>SHIP</Mono>), {SEED_COUNTS.issues} issues and{' '}
            {SEED_COUNTS.decisions} standing decisions in your site — including {SEED_COUNTS.chains} supersession chains. You can remove all of
            it with one action afterwards.
          </Text>

          {!seeding && seedResults.length === 0 ? (
            <Inline>
              <Button appearance="primary" onClick={runSeed}>
                Load the example team
              </Button>
            </Inline>
          ) : null}

          {seedResults.length > 0 || seeding ? (
            <Stack space="space.050">
              {SEED_STEPS.map((s, i) => {
                const done = seedResults[i];
                const current = seeding && i === seedStepIndex;
                return (
                  <Inline key={s.key} space="space.100" alignBlock="center">
                    {done ? (
                      done.ok ? (
                        <Lozenge appearance="success">DONE</Lozenge>
                      ) : (
                        <Lozenge appearance="removed">FAILED</Lozenge>
                      )
                    ) : current ? (
                      <Spinner size="small" />
                    ) : (
                      <Lozenge appearance="default">PENDING</Lozenge>
                    )}
                    <Text size="small">{s.label}</Text>
                    {done && done.detail ? (
                      <Text size="small" color="color.text.subtlest">
                        {done.detail}
                      </Text>
                    ) : null}
                  </Inline>
                );
              })}
            </Stack>
          ) : null}

          {seedFailed ? (
            <SectionMessage appearance="error" title="Seeding stopped part-way">
              <Stack space="space.100">
                <Text>
                  The register is not populated — the steps above show exactly what was created and
                  what was not. Every step is idempotent; retrying resumes.
                </Text>
                <Inline>
                  <Button appearance="primary" onClick={runSeed}>
                    Retry
                  </Button>
                </Inline>
              </Stack>
            </SectionMessage>
          ) : null}

          {seedDone ? (
            <SectionMessage appearance="success" title="Example team ready">
              <Stack space="space.100">
                <Text>
                  Open{' '}
                  <Link href={`${siteUrl.replace(/\/$/, '')}/browse/SHIP-4`} openNewTab>
                    SHIP-4
                  </Link>{' '}
                  to see standing decisions on a real issue.
                </Text>
                <Inline space="space.100">
                  <LoadingButton appearance="subtle" isLoading={removing} onClick={removeSeed}>
                    Remove example data
                  </LoadingButton>
                </Inline>
              </Stack>
            </SectionMessage>
          ) : null}
        </Stack>
      </Box>
    );
  }

  // ── Register data ──────────────────────────────────────────────────────
  const all = data.commitments ?? [];
  const active = all
    .filter((c) => c.status === 'active')
    .sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1));
  const drafts = all.filter((c) => c.status === 'draft');
  // Scheduled: active on the record, but its effective date is still ahead,
  // so the matcher drops it as not_effective. Counted apart from binding.
  const scheduled = active.filter(isScheduled);
  const superseded = all
    .filter((c) => c.status === 'superseded')
    .sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1));

  const filterSel = scopeFilter?.value ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const inScope = (c) => {
    if (filterSel && !(c.scope.length === 0 || c.scope.includes(filterSel))) return false;
    // WP-6: a review date is a fact; the filter surfaces it, the verdict never reads it.
    if (reviewFilter === 'due' && !(c.review_by && c.review_by < today)) return false;
    return true;
  };

  const scopeOptions = [
    { label: 'All scopes', value: null },
    ...(data.scopeCounts ?? []).map((s) => ({
      label: `${s.selector} (${s.count})`,
      value: s.selector,
    })),
  ];

  const startCreate = () => {
    setCreating(true);
    setError(null);
    setNotice(null);
  };

  // WP-5: 'Supersede instead' from the overlap warning — the form switches to
  // the fail-closed supersede path with the old record pre-filled.
  // (overlapTarget is declared with the other state above: a hook below an
  // early return crashed the register the first time it rendered.)
  const startSupersedeFromOverlap = (citation) => {
    setCreating(false);
    setOverlapTarget(citation);
    setError(null);
  };
  const doSupersedeFromOverlap = async (input) => {
    setBusy(true);
    setError(null);
    try {
      const res = await invoke('supersedeCommitment', {
        id: overlapTarget.id,
        ...input,
        owner: accountId,
      });
      if (!res.ok) setError(res.error);
      else {
        setOverlapTarget(null);
        setNotice({
          appearance: 'success',
          text: `Replaced — ${overlapTarget.displayId} no longer binds; the chain shows both records.`,
        });
        await reload();
      }
    } finally {
      setBusy(false);
    }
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
      if (!res.ok) setError(res.error);
      else {
        setCreating(false);
        setNotice(
          input.status === 'draft'
            ? { appearance: 'information', text: 'Draft saved — it binds nothing until a human confirms it.' }
            : { appearance: 'success', text: 'Decision recorded.' }
        );
        await reload();
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleAdvisory = async (e) => {
    const value = e?.target?.checked ?? false;
    await invoke('setAdvisory', { value });
    await reload();
  };

  const checkIndex = async () => {
    setIndexBusy(true);
    try {
      setIndexCheck(await invoke('checkMirrorIndex'));
    } catch (e) {
      setIndexCheck({ ok: false, records: [], error: String(e) });
    } finally {
      setIndexBusy(false);
    }
  };

  const syncMirror = async () => {
    setBusy(true);
    try {
      await invoke('syncMirrorNow', { siteUrl });
      await reload();
    } finally {
      setBusy(false);
    }
  };

  // What each audit entry was about, in words: the issue a block happened on,
  // the reason an override gave, or the decision's statement (only for
  // decisions this person can see — the register is already filtered).
  const statementById = new Map((data.commitments ?? []).map((c) => [c.id, c.statement]));
  const auditDetail = (e) => {
    const d = e.detail ?? {};
    if (e.action === 'block' && d.issueKey) return `on ${d.issueKey}`;
    if (e.action === 'override' && d.reason) return `reason: ${d.reason}`;
    if (e.action === 'seed' && d.project) return `${d.project}${d.commitments ? ` · ${d.commitments} decisions` : ''}`;
    if (e.action === 'mirror-sync' && d.pushed !== undefined) return `${d.pushed} pushed`;
    return d.statement ?? (e.commitmentId ? statementById.get(e.commitmentId) : undefined) ?? null;
  };
  const auditRows = (audit?.entries ?? []).map((e, i) => ({
    key: `${e.ts}-${i}`,
    cells: [
      { key: 'ts', content: <Mono>{e.ts}</Mono> },
      {
        key: 'actor',
        content:
          e.actor === 'app' ? (
            <Text size="small">the app</Text>
          ) : (
            <User accountId={e.actor} />
          ),
      },
      { key: 'action', content: <Text size="small">{ACTION_LABELS[e.action] ?? e.action}</Text> },
      {
        key: 'commitment',
        content: e.commitmentDisplayId ? (
          <Mono>{e.commitmentDisplayId}</Mono>
        ) : (
          <Text size="small" color="color.text.subtlest">
            —
          </Text>
        ),
      },
      {
        key: 'detail',
        content: auditDetail(e) ? (
          <Text size="small" color="color.text.subtlest">
            {String(auditDetail(e)).slice(0, 90)}
          </Text>
        ) : null,
      },
    ],
  }));

  const confirmDraft = async (id) => {
    setBusy(true);
    try {
      const res = await invoke('confirmDraft', { id });
      if (!res.ok) setError(res.error);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const discardDraft = async (id) => {
    setBusy(true);
    try {
      await invoke('discardDraft', { id });
      await reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="end">
        <Stack space="space.0">
          <MicroLabel>REGISTER</MicroLabel>
          <Heading size="large">Standing Orders</Heading>
          <Text color="color.text.subtlest">
            Your team&rsquo;s decisions, where your agents can&rsquo;t miss them.
          </Text>
        </Stack>
      </Inline>

      <Box
        xcss={{
          borderWidth: 'border.width',
          borderStyle: 'solid',
          borderColor: 'color.border',
          borderRadius: 'radius.small',
          backgroundColor: 'color.background.neutral.subtle',
          padding: 'space.050',
        }}
      >
        <Inline spread="space-between" shouldWrap>
          <Inline space="space.200" alignBlock="center">
            <Inline space="space.050" alignBlock="center">
              <Text size="large" weight="semibold">
                {active.length - scheduled.length}
              </Text>
              <MicroLabel>BINDING</MicroLabel>
            </Inline>
            {scheduled.length ? (
              <Inline space="space.050" alignBlock="center">
                <Text size="large" weight="semibold" color="color.text.subtlest">
                  {scheduled.length}
                </Text>
                <MicroLabel>SCHEDULED</MicroLabel>
              </Inline>
            ) : null}
            <Inline space="space.050" alignBlock="center">
              <Text size="large" weight="semibold" color="color.text.subtlest">
                {superseded.length}
              </Text>
              <MicroLabel>REPLACED</MicroLabel>
            </Inline>
            <Inline space="space.050" alignBlock="center">
              <Text size="large" weight="semibold" color="color.text.subtlest">
                {drafts.length}
              </Text>
              <MicroLabel>{drafts.length === 1 ? 'DRAFT' : 'DRAFTS'}</MicroLabel>
            </Inline>
          </Inline>
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Inline space="space.050" alignBlock="center">
              <MicroLabel>MODE</MicroLabel>
              {data.advisory ? (
                <Lozenge appearance="moved">ADVISORY</Lozenge>
              ) : (
                <Lozenge appearance="success">ENFORCING</Lozenge>
              )}
              <Text size="small" color="color.text.subtlest">
                {data.advisory ? 'checks only advise' : 'Jira refuses blocked work'}
              </Text>
            </Inline>
            <Inline space="space.050" alignBlock="center">
              <Lozenge appearance="inprogress">LIVE</Lozenge>
              <Text size="small" color="color.text.subtlest">
                {updatedAt ? `updated ${updatedAt.toLocaleTimeString()}` : 'loading'}
              </Text>
              <Button appearance="subtle" spacing="compact" onClick={refreshQuietly}>
                Refresh
              </Button>
            </Inline>
          </Inline>
        </Inline>
      </Box>

      {data.hiddenCount > 0 ? (
        <SectionMessage appearance="information" title={`${data.hiddenCount} decision${data.hiddenCount === 1 ? '' : 's'} outside your access`}>
          <Text>
            The register shows only what your product permissions can already see — the same filter
            your agents' checks run under. Nothing here was hidden by the app itself.
          </Text>
        </SectionMessage>
      ) : null}

      {notice ? <SectionMessage appearance={notice.appearance}>{notice.text}</SectionMessage> : null}

      <Box
        xcss={{
          borderWidth: 'border.width',
          borderStyle: 'solid',
          borderColor: 'color.border',
          borderRadius: 'radius.small',
          backgroundColor: 'color.background.neutral.subtle',
          padding: 'space.200',
        }}
      >
        <Stack space="space.100">
          <Text>
            Standing Orders turns the decisions your team has settled into records your people and
            your AI agents can find, verify and be bound by — each with an owner, a date, evidence,
            and what it replaced.
          </Text>
          <Text size="small" color="color.text.subtlest">
            93% of developers call source attribution at least somewhat important for trusting an AI answer; 44% want
            prior team decisions as AI context; 6.6% would trust an AI with an important decision
            (Stack Overflow Developer Survey 2026).
          </Text>
          {data.seeded && siteUrl ? <DemoPath siteUrl={siteUrl} onUseCases={() => setSelectedTab(3)} onAudit={() => setSelectedTab(1)} onSettings={() => setSelectedTab(2)} /> : null}
          <Inline space="space.100" alignBlock="center" shouldWrap>
            {!data.seeded ? (
              <Button appearance="primary" onClick={() => setSeedFlow(true)}>
                Load the example team
              </Button>
            ) : null}
            {siteUrl ? (
              <LinkButton
                appearance="subtle"
                href={`${siteUrl.replace(/\/$/, '')}/browse/SHIP-4`}
                target="_blank"
              >
                Open SHIP-4
              </LinkButton>
            ) : null}
            <Button appearance="subtle" onClick={() => setSelectedTab(3)}>
              Run the use cases
            </Button>
          </Inline>
        </Stack>
      </Box>

      <Tabs id="so-console-tabs" selected={selectedTab} onChange={(index) => setSelectedTab(index)}>
        <TabList>
          <Tab>Register</Tab>
          <Tab>Audit</Tab>
          <Tab>Settings</Tab>
          <Tab>Use cases</Tab>
        </TabList>

        <TabPanel>
          <Stack space="space.200">
            <Text size="small" color="color.text.subtlest">
              Every decision on this site. Filter by where it applies, or show only those past their
              review date. Open an issue to see just the ones that bind it.
            </Text>
            <Inline spread="space-between" alignBlock="center">
              <Inline space="space.100" alignBlock="center" shouldWrap>
                <MicroLabel>SCOPE</MicroLabel>
                <Select
                  isSearchable={false}
                  value={scopeFilter ? [scopeFilter] : [scopeOptions[0]]}
                  options={scopeOptions}
                  onChange={(opt) => setScopeFilter(opt.value === null ? null : opt)}
                />
                <MicroLabel>REVIEW</MicroLabel>
                <Select
                  isSearchable={false}
                  value={[{ label: reviewFilter === 'due' ? 'Due for review' : 'All', value: reviewFilter }]}
                  options={[
                    { label: 'All', value: 'all' },
                    { label: 'Due for review', value: 'due' },
                  ]}
                  onChange={(opt) => setReviewFilter(opt.value)}
                />
              </Inline>
              <Inline space="space.100" alignBlock="center" shouldWrap>
                <LoadingButton
                  appearance="subtle"
                  isLoading={csvBusy}
                  onClick={async () => {
                    setCsvBusy(true);
                    try {
                      const res = await invoke('getRegisterCsv');
                      setCsv(res.ok ? res.csv : null);
                    } finally {
                      setCsvBusy(false);
                    }
                  }}
                >
                  Export CSV
                </LoadingButton>
                <Button appearance="primary" onClick={startCreate}>
                  New decision
                </Button>
              </Inline>
            </Inline>
            {csv ? (
              <Stack space="space.050">
                <MicroLabel>REGISTER EXPORT — {String(csv).split('\n').length - 1} ROWS</MicroLabel>
                <CodeBlock testId="so-register-csv" language="json" text={csv} shouldWrapLongLines />
              </Stack>
            ) : null}

            {data.advisory ? (
              <SectionMessage appearance="warning" title="Advisory mode is on">
                <Text>Verdicts still compute and agents still see them, but nothing is blocked.</Text>
              </SectionMessage>
            ) : null}

            {creating ? (
              <CommitmentForm
                prefill={{ scope: scopeFilter ? [scopeFilter.value] : [] }}
                ownerAccountId={accountId}
                onSubmit={doCreate}
                onCancel={() => setCreating(false)}
                busy={busy}
                error={error}
                overlapLookup={async (scope) => invoke('checkOverlap', { scope })}
                onSupersedeInstead={startSupersedeFromOverlap}
              />
            ) : null}

            {overlapTarget ? (
              <CommitmentForm
                mode="supersede"
                prefill={{
                  statement: overlapTarget.statement,
                  kind: overlapTarget.kind,
                  scope: overlapTarget.scope,
                  evidence: overlapTarget.evidence,
                }}
                ownerAccountId={accountId}
                banner={`This will replace ${overlapTarget.displayId}, which stops binding immediately. Both records stay readable.`}
                onSubmit={doSupersedeFromOverlap}
                onCancel={() => setOverlapTarget(null)}
                busy={busy}
                error={error}
              />
            ) : null}

            {error && !creating ? <SectionMessage appearance="error">{error}</SectionMessage> : null}

            {active.filter(inScope).length === 0 && drafts.filter(inScope).length === 0 ? (
              <EmptyState
                header="Nothing committed here"
                description={
                  filterSel
                    ? `No standing decision names ${filterSel}. That is different from a failed load — this selector simply has no commitments.`
                    : 'No standing decisions exist yet.'
                }
              />
            ) : (
              <Stack space="space.150">
                {drafts.filter(inScope).length > 0 ? (
                  <MicroLabel>DRAFTS — NOT BINDING UNTIL A HUMAN CONFIRMS</MicroLabel>
                ) : null}
                {active.filter(inScope).map((c) => (
                  <CommitmentCard key={c.id} c={c} />
                ))}
                {drafts.filter(inScope).map((c) => (
                  <CommitmentCard
                    key={c.id}
                    c={c}
                    variant="draft"
                    actions={
                      <Inline space="space.100" alignBlock="center">
                        <Button
                          appearance="primary"
                          spacing="none"
                          isDisabled={busy}
                          onClick={() => confirmDraft(c.id)}
                        >
                          Confirm
                        </Button>
                        <Button
                          appearance="subtle"
                          spacing="none"
                          isDisabled={busy}
                          onClick={() => discardDraft(c.id)}
                        >
                          Discard
                        </Button>
                      </Inline>
                    }
                  />
                ))}
                {superseded.filter(inScope).length > 0 ? (
                  <Stack space="space.100">
                    <Button
                      appearance="subtle"
                      spacing="none"
                      onClick={() => setShowSuperseded(!showSuperseded)}
                    >
                      {showSuperseded ? 'Hide' : 'Show'} {superseded.filter(inScope).length} replaced
                      decision{superseded.filter(inScope).length === 1 ? '' : 's'}
                    </Button>
                    {showSuperseded
                      ? superseded
                          .filter(inScope)
                          .map((c) => (
                            <CommitmentCard
                              key={c.id}
                              c={{
                                ...c,
                                replacedBy: c.supersededById
                                  ? `CMT-${c.supersededById.slice(-4).toUpperCase()}`
                                  : null,
                              }}
                              variant="superseded"
                            />
                          ))
                      : null}
                  </Stack>
                ) : null}
              </Stack>
            )}
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.150">
            <MicroLabel>WHO DECIDED WHAT, AND WHEN — UTC</MicroLabel>
            {audit?.unavailable ? (
              <UnavailableCard message={audit.message} onRetry={reload} />
            ) : (audit?.entries ?? []).length === 0 ? (
              <Text color="color.text.subtlest">
                No entries yet — every create, confirm, supersede, block and override lands here.
              </Text>
            ) : (
              <DynamicTable
                caption="Audit log"
                head={{
                  cells: [
                    { key: 'ts', content: 'When (UTC)' },
                    { key: 'actor', content: 'Actor' },
                    { key: 'action', content: 'Action' },
                    { key: 'commitment', content: 'Decision' },
                    { key: 'detail', content: 'Detail' },
                  ],
                }}
                rows={auditRows}
                rowsPerPage={20}
                defaultPage={1}
                isLoading={false}
              />
            )}
            {audit?.truncated ? (
              <Text size="small" color="color.text.subtlest">
                Showing the newest {(audit.entries ?? []).length} entries. Older ones are kept and not shown here.
              </Text>
            ) : null}

            <Box
              xcss={{
                borderWidth: 'border.width',
                borderStyle: 'solid',
                borderColor: 'color.border',
                borderRadius: 'radius.small',
                padding: 'space.200',
              }}
            >
              <Stack space="space.100">
                <MicroLabel>PROOF BUNDLE — THIS SITE'S REGISTER AND AUDIT LOG AS ONE FILE</MicroLabel>
                <Text size="small" color="color.text.subtle">
                  Everything above, plus every decision you can see, as JSON with this site&rsquo;s real
                  issue and evidence links. Save it into the repository&rsquo;s evidence/live/ (make
                  live-import FILE=…) and the web build lists it on its Live on Jira page. Same
                  permission filter as this console; people appear as &ldquo;person&rdquo;, not by
                  account id.
                </Text>
                <Inline space="space.100" alignBlock="center">
                  <LoadingButton appearance="primary" isLoading={proofBusy} onClick={buildProof}>
                    Build proof bundle
                  </LoadingButton>
                  {proof && proof.ok ? (
                    <Text size="small" color="color.text.subtlest">
                      {proof.bundle.register.length} decisions · {proof.bundle.audit.length} audit
                      entries{proof.bundle.auditTruncated ? ' (newest only)' : ''} · exported{' '}
                      {proof.bundle.exportedAt}
                    </Text>
                  ) : null}
                </Inline>
                {proof && !proof.ok ? <SectionMessage appearance="error">{proof.message}</SectionMessage> : null}
                {proof && proof.ok ? (
                  <CodeBlock language="json" text={JSON.stringify(proof.bundle, null, 2)} />
                ) : null}
              </Stack>
            </Box>
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.300">
            <Stack space="space.100">
              <MicroLabel>ENFORCEMENT</MicroLabel>
              <Inline space="space.100" alignBlock="center">
                <Toggle id="so-advisory" isChecked={data.advisory} onChange={toggleAdvisory} />
                <Text>
                  Advisory mode — checks still compute verdicts and agents still read them, but
                  nothing is blocked. One action, site-wide, audited.
                </Text>
              </Inline>
            </Stack>

            <Stack space="space.100">
              <MicroLabel>ROVO SEARCH MIRROR</MicroLabel>
              <Text size="small" color="color.text.subtlest">
                Site-wide decisions are mirrored into the Teamwork Graph so Rovo Search finds them
                without this app being open. Best effort — the app works fully without it.
              </Text>
              <Inline space="space.100" alignBlock="center">
                <LoadingButton appearance="subtle" isLoading={busy} onClick={syncMirror}>
                  Sync mirror now
                </LoadingButton>
                {data.mirrorStatus?.skipped ? (
                  // A skipped sync pushed nothing — it must not read as a success.
                  <Text size="small" color="color.text.warning">
                    Not syncing — {data.mirrorStatus.skipped}. An admin connects it once in Atlassian
                    Administration → Connectors.
                  </Text>
                ) : data.mirrorStatus ? (
                  data.mirrorStatus.ok ? (
                    <Text size="small" color="color.text.subtlest">
                      LAST SYNC <Mono>{data.mirrorStatus.ts}</Mono>
                      {data.mirrorStatus.pushed != null
                        ? ` · ${data.mirrorStatus.pushed} ${data.mirrorStatus.pushed === 1 ? 'RECORD' : 'RECORDS'} PUSHED`
                        : ''}
                    </Text>
                  ) : (
                    <Text size="small" color="color.text.warning">
                      The mirror is stale — last attempt {data.mirrorStatus.ts} failed:{' '}
                      {data.mirrorStatus.error}
                    </Text>
                  )
                ) : (
                  <Text size="small" color="color.text.subtlest">
                    The mirror has not run yet.
                  </Text>
                )}
              </Inline>
              {(() => {
                // Pushed is not the same as findable: indexing runs after the push,
                // on Atlassian's schedule. This asks the graph, per record.
                const idx = indexCheck?.ok ? indexCheck : data.mirrorStatus?.index;
                return (
                  <Stack space="space.050">
                    <Inline space="space.100" alignBlock="center" shouldWrap>
                      <LoadingButton appearance="subtle" isLoading={indexBusy} onClick={checkIndex}>
                        Check search index
                      </LoadingButton>
                      {indexCheck && !indexCheck.ok ? (
                        <Text size="small" color="color.text.warning">
                          {indexCheck.error}
                        </Text>
                      ) : idx ? (
                        <Text size="small" color="color.text.subtlest">
                          CHECKED <Mono>{idx.checkedAt}</Mono>
                        </Text>
                      ) : null}
                    </Inline>
                    {idx && idx.records?.length ? (
                      <Inline space="space.100" shouldWrap>
                        {idx.records.map((r) => (
                          <Inline key={r.displayId} space="space.050" alignBlock="center">
                            <Mono>{r.displayId}</Mono>
                            <Lozenge appearance={r.status === 'INDEXED' ? 'success' : r.status === 'ERROR' || r.status === 'NOT_IN_GRAPH' ? 'removed' : 'inprogress'}>
                              {r.status === 'INDEXED'
                                ? 'Indexed — searchable'
                                : r.status === 'NOT_INDEXED'
                                  ? 'In the graph, not indexed yet'
                                  : r.status === 'NOT_IN_GRAPH'
                                    ? 'Not in the graph — sync it'
                                    : r.status}
                            </Lozenge>
                          </Inline>
                        ))}
                      </Inline>
                    ) : null}
                  </Stack>
                );
              })()}
            </Stack>

            <Stack space="space.100">
              <MicroLabel>WORKFLOW ENFORCEMENT</MicroLabel>
              <Text size="small" color="color.text.subtlest">
                A Jira admin can add the &quot;Standing Orders validator&quot; to any workflow
                transition (advanced workflow configuration). A transition that a standing decision
                still binds is refused, and the refusal names the decision.
              </Text>
            </Stack>

            <Stack space="space.100">
              <MicroLabel>DIAGNOSTICS — THE APP'S CURRENT SETTINGS, AS DATA</MicroLabel>
              <Text size="small" color="color.text.subtlest">
                What the app currently believes, as JSON. View-only: records change through
                supersession and override — audited flows — never by editing configuration.
              </Text>
              <RecordDisclosure
                json={
                  diagnostics
                    ? JSON.stringify(diagnostics.diagnostics ?? diagnostics, null, 2)
                    : null
                }
              />
            </Stack>

            <Stack space="space.100">
              <MicroLabel>EXAMPLE DATA</MicroLabel>
              <Inline space="space.100" alignBlock="center">
                <LoadingButton appearance="subtle" isLoading={removing} onClick={removeSeed}>
                  Remove example data
                </LoadingButton>
                <LoadingButton
                  appearance="subtle"
                  isLoading={seeding || resetting}
                  onClick={data.seeded ? resetExample : runSeed}
                >
                  {data.seeded ? 'Reset example decisions' : 'Reload example data'}
                </LoadingButton>
              </Inline>
              {data.seeded ? (
                <Text size="small" color="color.text.subtlest">
                  Reset puts the seven example decisions back as seeded and removes overrides and
                  drafts made on SHIP since. The SHIP project and its issues stay. Remove also
                  deletes the SHIP project.
                </Text>
              ) : null}
              {resetResult ? (
                <SectionMessage appearance={resetResult.ok ? 'success' : 'error'}>
                  {resetResult.detail}
                </SectionMessage>
              ) : null}
            </Stack>
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.150">
            <Inline space="space.100" alignBlock="center" spread="space-between">
              <Stack space="space.050">
                <MicroLabel>THE SEEDED SCENARIOS, THROUGH THE REAL ENGINE</MicroLabel>
                <Text size="small" color="color.text.subtlest">
                  Each row runs the same check the MCP tool and the panel use — no fixtures, no
                  simulator. Receipts are exportable; the audit tab records every run.
                </Text>
              </Stack>
              <Inline space="space.100" alignBlock="center">
                <Button
                  appearance="primary"
                  isDisabled={useCaseRunning}
                  onClick={async () => {
                    setUseCaseRunning(true);
                    setUseCaseRows([]);
                    setUseCaseLoaded(true);
                    const scenarios = await invoke('listScenarios');
                    for (const s of scenarios.scenarios ?? []) {
                      try {
                        const r = await invoke('runScenario', { key: s.key });
                        setUseCaseRows((rows) => [...rows, r]);
                      } catch {
                        setUseCaseRows((rows) => [
                          ...rows,
                          { key: s.key, name: s.name, proves: s.proves, error: String(s.key) },
                        ]);
                      }
                    }
                    setUseCaseRunning(false);
                  }}
                >
                  Run all
                </Button>
                <Button
                  appearance="subtle"
                  onClick={async () => {
                    setUseCaseLoaded(true);
                    const scenarios = await invoke('listScenarios');
                    setUseCaseRows([]);
                    void scenarios;
                  }}
                >
                  Reset
                </Button>
              </Inline>
            </Inline>

            {!useCaseLoaded ? (
              <Text color="color.text.subtlest">Press Run all — four scenarios land one at a time.</Text>
            ) : null}

            {useCaseLoaded && !useCaseRunning && useCaseRows.length > 0 ? (
              <SectionMessage
                appearance={useCaseRows.every((r) => r.result && r.result.verdict === r.expect) ? 'success' : 'warning'}
                title={useCaseRows.every((r) => r.result && r.result.verdict === r.expect)
                  ? `All ${useCaseRows.length} ran on this site, every one as expected`
                  : `${useCaseRows.filter((r) => r.result && r.result.verdict === r.expect).length} of ${useCaseRows.length} as expected`}
              >
                <Stack space="space.100">
                  <Text>
                    Each card below is a real check against this site's decisions — the same one the panel, the
                    workflow gate and the Rovo agent run. Open a card's "how it decided" to see every step.
                  </Text>
                  <Text weight="semibold">Now see it where the work happens</Text>
                  <Inline space="space.150" alignBlock="center" shouldWrap>
                    {siteUrl ? (
                      <Link href={`${siteUrl.replace(/\/$/, '')}/browse/SHIP-4`} openNewTab>
                        Open SHIP-4 — the blocked payments job
                      </Link>
                    ) : null}
                    {siteUrl ? (
                      <Link href={`${siteUrl.replace(/\/$/, '')}/browse/SHIP-18`} openNewTab>
                        Open SHIP-18 — why CMT-0007 exists
                      </Link>
                    ) : null}
                    <Button appearance="subtle" spacing="compact" onClick={() => setSelectedTab(1)}>
                      Open the audit log — every run above is on it
                    </Button>
                  </Inline>
                </Stack>
              </SectionMessage>
            ) : null}

            {useCaseRows.map((r, i) => {
              const passed = r.result && r.result.verdict === r.expect;
              return (
                <Box
                  key={r.key ?? i}
                  xcss={{
                    borderWidth: 'border.width',
                    borderStyle: 'solid',
                    borderColor: 'color.border',
                    borderRadius: 'radius.small',
                    backgroundColor: 'color.background.neutral.subtle',
                    padding: 'space.150',
                  }}
                >
                  <Stack space="space.075">
                    <Inline space="space.100" alignBlock="center" spread="space-between">
                      <Inline space="space.100" alignBlock="center">
                        {r.result ? (
                          <Lozenge appearance={r.result.verdict === 'block' ? 'removed' : 'success'}>
                            {String(r.result.verdict).toUpperCase()}
                          </Lozenge>
                        ) : (
                          <Lozenge appearance="default">ERROR</Lozenge>
                        )}
                        <Text weight="medium">{r.name}</Text>
                        {r.result && r.expect ? (
                          <Lozenge appearance={passed ? 'success' : 'moved'}>
                            {passed ? 'AS EXPECTED' : 'UNEXPECTED'}
                          </Lozenge>
                        ) : null}
                      </Inline>
                      <Text size="small" color="color.text.subtlest">{r.proves}</Text>
                    </Inline>
                    {r.input ? (
                      <Inline space="space.050" alignBlock="center">
                        <MicroLabel>CHECKED</MicroLabel>
                        <Code>{r.input.target}</Code>
                        {r.input.intent ? (
                          <Text size="small" color="color.text.subtle">{`“${r.input.intent}”`}</Text>
                        ) : null}
                      </Inline>
                    ) : null}
                    {r.receipt && r.receipt.trace ? (
                      <Inline space="space.050" alignBlock="center">
                        <MicroLabel>HOW</MicroLabel>
                        <Text size="small">{summarizeTrace(r.receipt.trace)}</Text>
                      </Inline>
                    ) : null}
                    {r.result && r.result.citing ? (
                      <Inline space="space.050" alignBlock="center">
                        <MicroLabel>CITES</MicroLabel>
                        <Code>{r.result.citing.displayId}</Code>
                        <Text size="small" color="color.text.subtlest">
                          {r.result.citing.statement}
                        </Text>
                      </Inline>
                    ) : null}
                    {r.error ? <ErrorMessage>{r.error}</ErrorMessage> : null}
                    {r.receipt ? (
                      <ReceiptDisclosure receipt={r.receipt} />
                    ) : null}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(<App />);
