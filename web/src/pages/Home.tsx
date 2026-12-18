import type { ReactNode } from 'react';
import {
  ArrowRight, BookOpenCheck, Bot, Check, FileStack, GitBranch, GitPullRequestClosed, History,
  KeyRound, Layers, Library, LockKeyhole, PanelRight, Receipt, ScrollText, ShieldCheck,
  ShieldOff, TerminalSquare, ToggleLeft, Users, Workflow, Network, Scale, Quote, Radio,
} from 'lucide-react';
import type { Page } from '../components/Shell';
import { REPO_URL } from '../components/Shell';
import { SectionHead, Verdict, Stat, personName } from '../components/ui';
import { FACTS, LIFECYCLE, LIVE, LIVE_SUMMARY, MATCHER, PACKS, SURVEY_SOURCE, compareLive } from '../lib/data';
import { ISSUE_CONTEXT, cmt, runCheck } from '../lib/engine';
import { useStore } from '../lib/store';

const FEATURES: [ReactNode, string][] = [
  [<PanelRight size={15} />, 'Jira issue panel'],
  [<Library size={15} />, 'Register console'],
  [<TerminalSquare size={15} />, 'MCP check_commitment'],
  [<Bot size={15} />, 'Rovo Decision Recorder'],
  [<GitPullRequestClosed size={15} />, 'Workflow gate'],
  [<Network size={15} />, 'Teamwork Graph mirror'],
  [<GitBranch size={15} />, 'Supersession chains'],
  [<Receipt size={15} />, 'Replayable receipts'],
  [<KeyRound size={15} />, 'Per-user permissions'],
  [<ToggleLeft size={15} />, 'Advisory mode'],
  [<Scale size={15} />, 'Override on the record'],
  [<History size={15} />, 'Attributed audit log'],
];

export function HomePage({ go }: { go: (p: Page) => void }) {
  const { records, canSee, advisory } = useStore();
  // Computed now, in your browser, by src/core/matcher.ts — not a screenshot.
  const ship4 = runCheck(ISSUE_CONTEXT['SHIP-4'], records, { advisory, canSee });
  const free = runCheck(['repo:unrelated-repo'], records, { advisory, canSee });
  const fault = PACKS['store-fault'];
  const ucRows = LIFECYCLE.rows;

  return (
    <div className="space-y-24">
      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section className="card overflow-hidden" aria-label="Overview">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-night px-5 py-3">
          <div className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.16em] text-white/75">
            <span className="h-1.5 w-1.5 rounded-full bg-[#22c07a] animate-pulseSoft" />
            THE APP'S ENGINE, RUNNING IN YOUR BROWSER · {FACTS.totalCases} RECORDED CASES · EVERY VERDICT TYPE{LIVE_SUMMARY ? ` · LIVE ON JIRA: ${LIVE_SUMMARY.audit.blocks} BLOCKS, ${LIVE_SUMMARY.receiptsMatchingRecorded}/${LIVE_SUMMARY.receipts.length} RECEIPTS IDENTICAL` : ''}
          </div>
          <span className="rounded-full bg-accent px-3 py-1 text-[11.5px] font-semibold text-white">Codegeist 2026 · Apps for Software Teams</span>
        </div>

        <div className="grid gap-10 p-6 sm:p-10 lg:grid-cols-[1.08fr_1fr] [&>*]:min-w-0">
          <div>
            <div className="kicker">Standing decisions · for people and agents</div>
            <h1 className="mt-4 text-[38px] font-semibold leading-[1.03] tracking-[-0.035em] sm:text-[52px] xl:text-[54px]">
              <span className="sm:whitespace-nowrap">The model proposes.</span><br /><span className="text-aurora">Code decides.</span>
            </h1>
            <p className="mt-6 max-w-[34rem] text-[17px] leading-[1.6] text-muted">
              <b className="text-ink">Standing Orders</b> turns your team's decisions into{' '}
              <b className="text-ink">typed, versioned, superseding records</b> — then answers one question for every issue, pull
              request and AI agent: <i className="text-ink">what binds this?</i> Every verdict comes from a{' '}
              <b className="text-ink">pure function</b>, cites a <b className="text-ink">named owner and a date</b>, and carries a{' '}
              <b className="text-ink">replayable receipt</b>. When it can't verify, it <b className="text-ink">refuses</b>.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="pill-ink"><LockKeyhole size={12} />0 model calls in the verdict</span>
              <span className="pill-bind"><Check size={12} strokeWidth={3} />{FACTS.falseAllows} false allows</span>
              <span className="pill-accent"><Receipt size={12} />{FACTS.determinism} identical receipts</span>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button className="btn-primary" onClick={() => go('panel')}>Open the issue panel <ArrowRight size={16} /></button>
              <button className="btn-ghost" onClick={() => go('evidence')}>Browse the evidence</button>
              <a className="ml-1 border-b border-dashed border-faint font-mono text-[12.5px] text-muted hover:text-ink" href="#quickstart">Quick start ↓</a>
            </div>
          </div>

          {/* Verdict panel */}
          <div className="rounded-xl2 border border-edge bg-surface p-5">
            <div className="flex items-center justify-between">
              <div className="kicker-quiet">Every check → the matcher → a verdict</div>
              <span className="rounded-full bg-bind-tint px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-wider text-bind-fg ring-1 ring-bind/25">REAL RUNS</span>
            </div>
            <div className="mt-4 space-y-2.5">
              <VRow cmd="check SHIP-4 · “add an event bus publisher”" v={ship4.verdict} sub={ship4.citing ? `cites ${cmt(ship4.citing.id)} · owner ${personName(ship4.citing.owner)} · effective ${ship4.citing.effective_from}` : 'nothing binds SHIP-4 for you'} live />
              <VRow cmd="check repo:unrelated-repo" v={free.verdict} sub="nothing binds — the gate is not a blanket refusal" live />
              <VRow cmd="supersession cycle  A → B → A" v="held" sub={`both stay binding, both reported unresolved — never a silent revocation`} />
              <VRow cmd="scope index unreadable" v={fault?.got ?? 'unavailable'} sub={`reason ${fault?.reason ?? 'store_read_failed'} — never allow when nothing was verified`} />
            </div>
            <div className="mt-5 grid grid-cols-4 gap-2 border-y border-edge py-4 text-center">
              <Big v={String(FACTS.falseAllows)} l="false allows" tone="text-bind" />
              <Big v={FACTS.corrupt} l="corrupt states held" />
              <Big v={FACTS.determinism} l="identical receipts" />
              <Big v={FACTS.useCases} l="end-to-end cases" />
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {['matcher.ts · pure', 'kvs.get · strictly consistent', 'per-user permission filter', `${FACTS.corrupt.split('/')[1]} corrupt graphs tested`].map((c) => (
                <span key={c} className="chip">{c}</span>
              ))}
            </div>
            <div className="mt-4 border-t border-dashed border-edge pt-3 font-mono text-[11px] leading-relaxed text-faint">
              <span className="text-bind">● recorded</span> {MATCHER.generated_at.slice(0, 10)} · eval_results/latest.json · the two checks above
              just ran in your browser against the shipped <span className="text-muted">src/core/matcher.ts</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 border-t border-edge sm:grid-cols-3 lg:grid-cols-6">
          {FEATURES.map(([icon, label]) => (
            <div key={label} className="flex items-center gap-2.5 border-b border-r border-edge/80 px-4 py-3.5 text-[13px] font-medium text-ink">
              <span className="text-accent">{icon}</span>{label}
            </div>
          ))}
        </div>
      </section>

      {/* ── STAT CARDS ───────────────────────────────────────────────────── */}
      <section className="-mt-[72px] grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Headline figures">
        <Stat icon={<ScrollText size={15} className="text-accent" />} label="Decisions binding SHIP-4" value={ship4.binding.length} />
        <Stat icon={<FileStack size={15} className="text-accent" />} label="Recorded cases" value={FACTS.totalCases} />
        <Stat icon={<ShieldOff size={15} className="text-bind" />} label="False allows" value={FACTS.falseAllows} tone="bind" />
        <Stat icon={<GitBranch size={15} className="text-accent" />} label="Corrupt chains held" value={FACTS.corrupt} />
        <Stat icon={<BookOpenCheck size={15} className="text-accent" />} label="Expectations met" value={FACTS.expectations} />
      </section>

      {/* ── LIVE ON JIRA ─────────────────────────────────────────────────── */}
      {LIVE[0] ? (() => {
        const first = LIVE[LIVE.length - 1]!.receipt;
        const cmp = compareLive(first, 'blocked-by-june-decision');
        const same = cmp ? cmp.every((r) => r.same) : false;
        return (
          <section className="-mt-12 card flex flex-wrap items-center justify-between gap-4 p-5" aria-label="Live on Jira">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-info-tint text-info-fg"><Radio size={18} /></span>
              <div>
                <div className="text-[15px] font-semibold">Running on a real Jira site</div>
                <div className="mt-0.5 text-[13.5px] text-muted">
                  First live check {first.checkedAt.slice(0, 10)}: <b className="text-ink">{first.verdict.toUpperCase()}</b>, citing{' '}
                  <code className="chip">{first.citing?.displayId}</code>
                  {cmp ? (same ? ' — same verdict, citation, binding set and trace as the recorded case.' : ' — differs from the recorded case; see the comparison.') : '.'}
                </div>
                {LIVE_SUMMARY ? (
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[12.5px]">
                    {[
                      `${LIVE_SUMMARY.audit.blocks} blocks on the site`,
                      `${LIVE_SUMMARY.receiptsMatchingRecorded}/${LIVE_SUMMARY.receipts.length} receipts identical`,
                      `${LIVE_SUMMARY.features.provenLive}/${LIVE_SUMMARY.features.total} features proven live`,
                      `${LIVE_SUMMARY.audit.agentDrafts.length} agent drafts → ${LIVE_SUMMARY.audit.confirmedByAPerson.length} confirmed by a person`,
                      `${LIVE_SUMMARY.mirror.indexed.join(', ')} found in Rovo Search`,
                      `${LIVE_SUMMARY.defectsFound} defects found live, all fixed`,
                    ].map((t) => (
                      <span key={t} className="chip">{t}</span>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            <button className="btn-ghost btn-sm" onClick={() => go('live')}>See the live run <ArrowRight size={14} /></button>
          </section>
        );
      })() : null}

      {/* ── THE PROBLEM ──────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden rounded-xl2 bg-night p-8 text-white sm:p-12" id="problem" aria-label="The problem">
        <div className="grid-dots pointer-events-none absolute inset-0" />
        <div className="relative">
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#7aa2ff]">The problem, measured — not hypothetical</div>
          <h2 className="mt-3 max-w-3xl text-[32px] font-semibold leading-[1.1] sm:text-[38px]">
            Your decisions live in threads. <span className="text-[#7aa2ff]">Your agents can't read threads.</span>
          </h2>
          <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-white/65">
            Every team has standing decisions — <i>EU data stays in Frankfurt</i>, <i>payments writes go through the ledger</i> — scattered
            across comments nobody re-reads. Developers find them in code review. Agents re-litigate them, because nothing they consult knows
            the decision exists.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <DarkStat v="93%" l="of developers call source attribution at least somewhat important for trusting an AI answer" />
            <DarkStat v="52%" l="call it very important" />
            <DarkStat v="44%" l="want prior team decisions as AI context" />
            <DarkStat v="6.6%" l="would trust an AI with an important decision" tone="text-[#ff8b8b]" />
            <DarkStat v="0" l="Decision object types in the Teamwork Graph — 70+ checked" tone="text-[#7aa2ff]" />
          </div>
          <a href={SURVEY_SOURCE} target="_blank" rel="noreferrer" className="mt-3 inline-block font-mono text-[11px] text-white/55 hover:text-white/70">source: Stack Overflow Developer Survey 2026 ↗</a>

          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            <Story year="Failure 1" title="The silent revocation"
              body={<>A decision is replaced, the chain breaks — a pointer to a record that was never confirmed, or a cycle. Naive logic drops <b className="text-white">both</b> records. The binding set is empty, and <b className="text-white">an empty binding set returns allow</b>. The constraint is gone and nobody was told.</>}
              answer={`Standing Orders keeps the old constraint binding and reports the anomaly — ${FACTS.corrupt.split('/')[1]} corrupt states, all held.`} />
            <Story year="Failure 2" title="The re-litigation"
              body={<>An agent proposes publishing payments events to the bus. The team ruled that out in <b className="text-white">June</b>, in a thread on SHIP-18. The agent has no way to know, so the argument happens again — or worse, the change ships.</>}
              answer="The check cites CMT-0007, Amara Okafor, 2026-06-21, before the first line is written." />
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ─────────────────────────────────────────────────── */}
      <section aria-label="How it works">
        <SectionHead kicker="How it works" title="Four moves. The verdict is" accent="never a model's opinion.">
          The model drafts and explains — at the edges. Everything that decides lives in pure code: no model call, no network, no randomness,
          enforced by a test that inspects the import graph and fails the build.
        </SectionHead>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Move n="01" title="Record" file="src/store/commitments.ts" body="A person — or the Rovo agent — writes a draft. Drafts bind nothing. Only a named human can confirm one; the writer refuses the app's own actor." />
          <Move n="02" title="Resolve" file="src/core/resolve.ts" body="Read the scope index with kvs.get, strictly consistent. Re-read every candidate. Filter by the asking user's own permissions." />
          <Move n="03" title="Decide" file="src/core/matcher.ts" body="A pure function over status, effective date, supersession health and scope. Narrowest scope is cited. Broken chains keep binding." />
          <Move n="04" title="Cite" file="src/actions/check-core.ts" body="Verdict, owner, date, evidence, and a replayable receipt. Only after the verdict exists may a model add one sentence." />
        </div>

        <div className="mt-6 overflow-hidden rounded-xl2 border border-night-edge bg-night text-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
            <div className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.16em] text-white/70">
              <span className="flex gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" /></span>
              THE INVARIANT · ASSERTED BY CI ON EVERY PUSH
            </div>
            <span className="rounded-md border border-[#22c07a]/40 px-2 py-0.5 font-mono text-[11px] text-[#4ade99]">fail-closed</span>
          </div>
          <div className="px-5 py-6 sm:px-7">
            <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/30 px-4 py-4 font-mono text-[15px] sm:text-[17px]">
              <span className="text-white/90">constraint_in_force</span> <span className="text-[#7aa2ff]">⇒</span> <span className="text-white/90">binding ≠ ∅</span>
              <span className="mx-3 text-[#7aa2ff]">∧</span>
              <span className="text-white/90">verdict = f(records, context, date)</span>
              <span className="mx-3 text-[#7aa2ff]">∧</span>
              <span className="text-white/90">model_calls = </span><span className="text-[#4ade99]">0</span>
            </div>
            <div className="mt-5 grid gap-4 text-[13.5px] text-white/65 md:grid-cols-3">
              <Inv t="Fail closed." d="An unreadable store or an unverified caller returns unavailable — a distinct outcome from allow." />
              <Inv t="No model in the verdict." d="matcher.ts and verdict.ts import nothing from @forge/llm. A new import fails CI." />
              <Inv t="Receipts replay." d={`The same check, run 100 times, is byte-identical: ${FACTS.determinism}.`} />
            </div>
          </div>
        </div>
      </section>

      {/* ── THE RECORD ───────────────────────────────────────────────────── */}
      <section aria-label="The record">
        <SectionHead kicker="The record — not a demo" title="Real checks. Real refusals." accent="Real receipts.">
          Each row is a recorded run through the real write and check paths, scored against a hand-authored expectation kept apart from the results.
          Every outcome the product can produce has one.
        </SectionHead>
        <div className="card mt-8 divide-y divide-edge/80 overflow-hidden">
          {ucRows.map((r) => {
            const p = PACKS[r.name];
            return (
              <button key={r.name} onClick={() => go('evidence')} className="grid w-full grid-cols-[64px_1fr] items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-surface sm:grid-cols-[64px_220px_150px_1fr]">
                <span className="flex h-10 items-center justify-center rounded-lg bg-bg font-mono text-[11.5px] text-muted ring-1 ring-edge">{r.name}</span>
                <span className="font-medium text-ink">{p?.title ?? r.name}</span>
                <span className="hidden sm:block"><Verdict v={r.got} /></span>
                <span className="col-span-2 text-[13.5px] text-muted sm:col-span-1">{p?.headline ?? r.detail}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── WHO IT SERVES ────────────────────────────────────────────────── */}
      <section aria-label="Who it serves">
        <SectionHead kicker="Who it's for" title="Built for the people holding" accent="the decisions.">
          Not a knowledge base you're asked to maintain. A register that's consulted at the moment work happens.
        </SectionHead>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Persona icon={<PanelRight size={17} />} who="Developer on an unfamiliar ticket" what="The constraints on this work, in the issue, in seconds — each with its owner, date, evidence and what it replaced." />
          <Persona icon={<ScrollText size={17} />} who="Staff engineer or architect" what="A decision recorded in thirty seconds that is still findable and verifiable a year later." />
          <Persona icon={<GitBranch size={17} />} who="Tech lead" what="Reverse a decision by superseding it on the record. Both versions stay readable; nothing is edited away." />
          <Persona icon={<ShieldCheck size={17} />} who="Platform and compliance" what="An auditable register: every create, confirm, supersede, block and override carries an actor and a UTC time." />
          <Persona icon={<Bot size={17} />} who="Anyone running AI agents" what="Agents consult the register before acting. Getting past a block takes a reason, on the record, with a name on it." />
          <Persona icon={<Users size={17} />} who="New joiners" what="Why we do it this way — answered by the record and the person who decided, not by whoever happens to remember." />
        </div>
      </section>

      {/* ── WHY IT'S DIFFERENT ──────────────────────────────────────────── */}
      <section aria-label="What makes it different">
        <SectionHead kicker="Where it's different" title="Decision memory is easy to build." accent="Trusting it is the hard part.">
          Plenty of tools remember decisions. The question a judge, an auditor or an agent should ask is what happens at the edges.
        </SectionHead>
        <div className="card mt-8 overflow-hidden">
          <div className="grid grid-cols-[1.1fr_1fr_1.2fr] border-b border-edge bg-surface px-5 py-3 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
            <span>The question</span><span>Typical approach</span><span className="text-accent">Standing Orders</span>
          </div>
          {[
            ['Who decides a conflict?', 'A model judges whether work contradicts a decision', 'A pure function. No model on the path — enforced by an import-graph test'],
            ['What if a supersession chain breaks?', 'Undefined; often both records drop', `The old constraint keeps binding and the anomaly is reported — ${FACTS.corrupt.split('/')[1]} states tested`],
            ['Can the result be checked?', 'A test count', 'Hand-authored expectations kept apart from results; documents generated from the artifact'],
            ['Is it reproducible?', 'Not claimed', `Byte-identical verdict, citation and trace — ${FACTS.determinism}`],
            ['What if nothing could be verified?', 'Treated as "nothing binds"', 'unavailable — a distinct outcome from allow'],
            ['Can an agent bypass it?', 'A config flag', 'Only by an override: a new record, with a reason and a name'],
          ].map(([q, a, b]) => (
            <div key={q} className="grid grid-cols-[1.1fr_1fr_1.2fr] gap-4 border-b border-edge/70 px-5 py-3.5 text-[13.5px] last:border-b-0">
              <span className="font-medium text-ink">{q}</span>
              <span className="text-muted">{a}</span>
              <span className="flex gap-2 text-ink"><Check size={15} className="mt-0.5 shrink-0 text-bind" strokeWidth={3} />{b}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── ON ATLASSIAN ────────────────────────────────────────────────── */}
      <section aria-label="Built on Atlassian">
        <SectionHead kicker="Built on Forge" title="Ten modules across Jira, Rovo and" accent="the Teamwork Graph.">
          Every surface goes through one resolver, so the refusal a developer sees in Jira is the refusal a CI gate gets from MCP.
        </SectionHead>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['jira:issuePanel', 'The decisions binding this issue', 'Jira'],
            ['jira:globalPage', 'Register, audit and settings', 'Jira'],
            ['jira:workflowValidator', 'Refuses a bound transition', 'Jira'],
            ['rovo:agent', 'Decision Recorder drafts from threads', 'Rovo agents bonus'],
            ['rovo:mcp', 'check_commitment for any MCP client', 'MCP bonus'],
            ['action × 3', 'check · propose · override', 'Rovo'],
            ['graph:connector', 'Decisions findable in Rovo Search', 'Teamwork Graph bonus'],
            ['llm · kvs · trigger', 'Advisory model, storage, daily sync', 'Platform'],
          ].map(([m, d, tag]) => (
            <div key={m} className="card p-4">
              <code className="font-mono text-[12.5px] font-semibold text-ink">{m}</code>
              <p className="mt-1.5 text-[13px] text-muted">{d}</p>
              <span className={`mt-3 inline-block rounded-md px-2 py-0.5 font-mono text-[10.5px] ${tag.includes('bonus') ? 'bg-info-tint text-accent-deep ring-1 ring-accent/25' : 'bg-bg text-faint ring-1 ring-edge'}`}>{tag}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end"><button className="btn-quiet" onClick={() => go('stack')}>Every module and what it does <ArrowRight size={14} /></button></div>
      </section>

      {/* ── QUICK START ─────────────────────────────────────────────────── */}
      <section id="quickstart" className="scroll-mt-24" aria-label="Quick start">
        <SectionHead kicker="Quick start" title="Everything above," accent="on your machine.">
          No Atlassian site, no credentials. Three commands, and the last one is the assertion CI makes on every push.
        </SectionHead>
        <div className="mt-8 grid gap-4 lg:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
          <div className="overflow-hidden rounded-xl2 border border-night-edge bg-night shadow-card">
            <div className="border-b border-white/10 px-4 py-2.5 font-mono text-[11px] text-white/55">~/standing-orders</div>
            <pre className="overflow-x-auto px-5 py-4 font-mono text-[13.5px] leading-[1.9] text-white/85">
<span className="text-white/55">$</span> npm install{'\n'}
<span className="text-white/55">$</span> make check      <span className="text-white/55"># typecheck · tests · manifest · links</span>{'\n'}
<span className="text-white/55">$</span> make guarantee{'\n'}
<span className="text-[#4ade99]">OK — {MATCHER.rows.length} cases, false allows: {FACTS.falseAllows}, determinism: {FACTS.determinism} identical</span>
            </pre>
          </div>
          <div className="card flex flex-col justify-between p-6">
            <div>
              <Quote size={20} className="text-accent" />
              <p className="mt-3 text-[15.5px] leading-relaxed text-ink">
                “The check resolves <b>scope, not meaning</b>. It tells you what binds a context — judging whether a paraphrased action
                violates a decision is a person's job.”
              </p>
              <p className="mt-2 text-[12.5px] text-muted">— the honest boundary, stated in the README</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <button className="btn-ink btn-sm" onClick={() => go('how')}><Workflow size={14} />How it works</button>
              <a className="btn-ghost btn-sm" href={REPO_URL} target="_blank" rel="noreferrer"><Layers size={14} />Repository</a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function VRow({ cmd, v, sub, live }: { cmd: string; v: string; sub: string; live?: boolean }) {
  const tint = v === 'allow' ? 'from-bind-tint' : v === 'unavailable' ? 'from-draft-tint' : 'from-blocked-tint';
  return (
    <div className={`rounded-lg border border-edge/80 bg-gradient-to-r ${tint} to-raised px-3.5 py-3`}>
      <div className="flex items-start justify-between gap-3">
        <code className="font-mono text-[12.5px] text-ink">{cmd}</code>
        <Verdict v={v} />
      </div>
      <div className="mt-1 flex items-center gap-2 text-[11.5px] text-muted">
        {live && <span className="rounded bg-ink px-1.5 font-mono text-[9.5px] font-semibold tracking-wider text-white">LIVE</span>}
        {sub}
      </div>
    </div>
  );
}
function Big({ v, l, tone = 'text-ink' }: { v: string; l: string; tone?: string }) {
  return (
    <div>
      <div className={`font-display text-[24px] font-semibold tracking-tight ${tone}`}>{v}</div>
      <div className="mt-0.5 text-[11px] leading-tight text-muted">{l}</div>
    </div>
  );
}
function DarkStat({ v, l, tone = 'text-white' }: { v: string; l: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className={`font-display text-[30px] font-semibold tracking-tight ${tone}`}>{v}</div>
      <div className="mt-2 text-[12.5px] leading-snug text-white/55">{l}</div>
    </div>
  );
}
function Story({ year, title, body, answer }: { year: string; title: string; body: ReactNode; answer: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
      <div className="text-[14px]"><span className="mr-2 font-mono text-[#ffb86b]">{year}</span><b>{title}</b></div>
      <p className="mt-2.5 text-[14px] leading-relaxed text-white/60">{body}</p>
      <p className="mt-3 font-mono text-[12px] text-[#7aa2ff]">→ {answer}</p>
    </div>
  );
}
function Move({ n, title, file, body }: { n: string; title: string; file: string; body: string }) {
  return (
    <div className="card flex flex-col p-5">
      <div className="font-mono text-[11px] tracking-[0.16em] text-accent">MOVE {n}</div>
      <h3 className="mt-2 text-[19px] font-semibold">{title}</h3>
      <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-muted">{body}</p>
      <code className="mt-4 border-t border-dashed border-edge pt-3 font-mono text-[11.5px] text-accent-deep">{file}</code>
    </div>
  );
}
function Inv({ t, d }: { t: string; d: string }) {
  return (
    <div className="flex gap-2.5">
      <Check size={16} className="mt-0.5 shrink-0 text-[#4ade99]" strokeWidth={3} />
      <p><b className="text-white">{t}</b> {d}</p>
    </div>
  );
}
function Persona({ icon, who, what }: { icon: ReactNode; who: string; what: string }) {
  return (
    <div className="card p-5">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-info-tint text-accent ring-1 ring-accent/20">{icon}</span>
      <h3 className="mt-4 text-[16px] font-semibold">{who}</h3>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{what}</p>
    </div>
  );
}
