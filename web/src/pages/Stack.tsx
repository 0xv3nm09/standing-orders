import { Check, X } from 'lucide-react';
import { SectionHead } from '../components/ui';

const MODULES: [string, string, string, string][] = [
  ['jira:issuePanel', 'so-issue-panel', 'Every decision binding the open issue, with provenance, supersession chains and a check button.', 'One resolver behind every surface.'],
  ['jira:globalPage', 'so-console', 'Register, audit log, settings, CSV export, diagnostics, the use-case runner.', 'Same permission filter as the panel — fixed after an audit found it missing.'],
  ['jira:workflowValidator', 'so-validator', 'Refuses a transition a standing decision binds, naming the decision.', 'Function form: the expression form cannot read app storage.'],
  ['rovo:agent', 'so-capture-agent', 'Decision Recorder: reads a thread and drafts a record.', 'Drafts only. confirmDraft refuses the app actor.'],
  ['rovo:mcp', 'so-mcp', 'check-commitment and propose-commitment for Rovo Studio and any external MCP client.', 'record-override withheld — asserted by a test.'],
  ['action × 3', 'check · propose · override', 'Reusable tools other agents can invoke.', 'Override requires a reason; there is no silent path.'],
  ['graph:connector', 'so-graph-mirror', 'Confirmed decisions pushed as atlassian:document objects.', 'Write path is GA; the TWG read API was still in Preview.'],
  ['scheduledTrigger', 'so-mirror-sync', 'Daily reconcile of the mirror.', 'Settings → Sync mirror now runs the same reconcile on demand.'],
  ['llm', 'so-llm', 'Claude via @forge/llm: drafts and one sentence after a block.', 'Imported by one file. Never on the verdict path.'],
  ['storage (KVS)', 'store.ts', 'The entire persistence layer.', 'Scope index read with kvs.get — strictly consistent.'],
];
const TRACKS: [string, boolean, string][] = [
  ['Best Agents — Rovo', true, 'rovo:agent + three action modules other agents invoke as tools'],
  ['Best app with Atlassian MCP', true, 'rovo:mcp exposing check-commitment and propose-commitment'],
  ['Teamwork Graph integration', true, 'graph:connector pushing confirmed decisions'],
  ['Marketplace published', false, 'Not submitted — optional, one bonus prize per entry'],
];

export function StackPage() {
  return (
    <div className="space-y-14">
      <SectionHead kicker="Atlassian stack" page title="Ten Forge modules." accent="One resolver.">
        Every surface reaches the same verdict logic. Storage is Forge KVS and nothing else — no external backend, no database of our own,
        no HTTP server, no API keys.
      </SectionHead>
      <div className="card overflow-hidden">
        <div className="hidden grid-cols-[190px_150px_1fr_1fr] gap-4 border-b border-edge bg-surface px-5 py-3 font-mono text-[11px] uppercase tracking-[0.12em] text-faint md:grid">
          <span>Module</span><span>Key</span><span>What it does</span><span>The constraint it works within</span>
        </div>
        {MODULES.map(([m, k, d, c]) => (
          <div key={m} className="grid gap-1 border-b border-edge/70 px-5 py-3.5 text-[13.5px] last:border-b-0 md:grid-cols-[190px_150px_1fr_1fr] md:gap-4">
            <code className="font-mono font-semibold">{m}</code>
            <code className="font-mono text-[12px] text-faint">{k}</code>
            <span>{d}</span>
            <span className="text-muted">{c}</span>
          </div>
        ))}
      </div>
      <section>
        <SectionHead kicker="Bonus tracks" title="Three qualified on module evidence." />
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {TRACKS.map(([t, ok, d]) => (
            <div key={t} className="card flex gap-3 p-4">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-bind-tint text-bind' : 'bg-bg text-faint ring-1 ring-edge'}`}>{ok ? <Check size={15} strokeWidth={3} /> : <X size={15} />}</span>
              <div><div className="font-semibold">{t}</div><p className="mt-0.5 text-[13px] text-muted">{d}</p></div>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl2 border border-replaced/30 bg-replaced-tint p-6">
        <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-replaced-fg">Known gap — documented, not hidden</div>
        <p className="mt-2 max-w-3xl text-[14.5px] leading-relaxed text-ink">Every recorded result runs the real engine against a seeded store with the Forge platform calls mocked. The app has not yet been deployed to a Jira site. That gap is named in the README, REPO-SPEC, COMPLIANCE and SYSTEM_CARD — and closing it is first in the build order.</p>
      </section>
    </div>
  );
}
