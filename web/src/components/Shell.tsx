import { useState, type ReactNode } from 'react';
import {
  Home, PanelRight, Library, FlaskConical, Radio, TerminalSquare, Bot, GitPullRequestClosed,
  Network, ListChecks, Layers, Github, Menu, X, ShieldCheck, Trophy,
} from 'lucide-react';
import { FACTS, MISSING_PACKS, LIVE_SUMMARY } from '../lib/data';

export type Page = 'home' | 'panel' | 'register' | 'evidence' | 'live' | 'achievements' | 'mcp' | 'rovo' | 'validator' | 'how' | 'usecases' | 'stack';

export const PAGES: { group: string; items: { id: Page; label: string; icon: ReactNode; title: string }[] }[] = [
  { group: 'Core', items: [
    { id: 'home', label: 'Home', icon: <Home size={16} />, title: 'Overview' },
    { id: 'panel', label: 'Issue panel', icon: <PanelRight size={16} />, title: 'Issue panel · SHIP-4' },
    { id: 'register', label: 'Register', icon: <Library size={16} />, title: 'Register console' },
    { id: 'evidence', label: 'Recorded evidence', icon: <FlaskConical size={16} />, title: 'Recorded evidence' },
    { id: 'live', label: 'Live on Jira', icon: <Radio size={16} />, title: 'Live on Jira' },
    { id: 'achievements', label: 'Achievements', icon: <Trophy size={16} />, title: 'Achievements · every feature' },
  ] },
  { group: 'Agent surfaces', items: [
    { id: 'mcp', label: 'MCP check', icon: <TerminalSquare size={16} />, title: 'check_commitment · MCP' },
    { id: 'rovo', label: 'Rovo capture', icon: <Bot size={16} />, title: 'Decision Recorder · Rovo' },
    { id: 'validator', label: 'Workflow gate', icon: <GitPullRequestClosed size={16} />, title: 'Workflow validator' },
  ] },
  { group: 'Spec & proof', items: [
    { id: 'how', label: 'How it works', icon: <Network size={16} />, title: 'How it works' },
    { id: 'usecases', label: 'Use cases', icon: <ListChecks size={16} />, title: 'Use cases' },
    { id: 'stack', label: 'Atlassian stack', icon: <Layers size={16} />, title: 'Atlassian stack' },
  ] },
];
const ALL = PAGES.flatMap((g) => g.items);
export const REPO_URL = 'https://github.com/0xv3nm09/standing-orders';

function Mark() {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] ring-1 ring-white/15">
      <svg width="18" height="18" viewBox="0 0 32 32" aria-hidden>
        <path d="M9 9h14M9 16h14M9 23h8" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="23.5" cy="23" r="3.2" fill="#22c07a" />
      </svg>
    </span>
  );
}

function Rail({ page, go, onNav }: { page: Page; go: (p: Page) => void; onNav?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <button className="flex items-center gap-3 px-5 pb-1 pt-5 text-left" onClick={() => { go('home'); onNav?.(); }}>
        <Mark />
        <span>
          <span className="block font-display text-[17px] font-semibold tracking-tight text-white">Standing Orders</span>
          <span className="block font-mono text-[10.5px] tracking-wide text-white/55">decisions that bind</span>
        </span>
      </button>
      <nav className="mt-6 flex-1 space-y-6 overflow-y-auto px-3" aria-label="Pages">
        {PAGES.map((g) => (
          <div key={g.group}>
            <div className="mb-1.5 px-3 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-white/55">{g.group}</div>
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const on = it.id === page;
                return (
                  <li key={it.id}>
                    <button
                      onClick={() => { go(it.id); onNav?.(); }}
                      aria-current={on ? 'page' : undefined}
                      className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors ${on ? 'bg-white/[0.09] text-white' : 'text-white/60 hover:bg-white/[0.05] hover:text-white'}`}
                    >
                      {on && <span className="absolute left-0 top-1.5 h-[calc(100%-12px)] w-[3px] rounded-r bg-[#22c07a]" />}
                      <span className={on ? 'text-[#22c07a]' : ''}>{it.icon}</span>
                      {it.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="m-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#22c07a]/12 px-2.5 py-1 font-mono text-[10.5px] font-semibold tracking-wider text-[#4ade99] ring-1 ring-[#22c07a]/30">
          <span className="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-[#22c07a]" />
          {FACTS.falseAllows} FALSE ALLOWS
        </div>
        <div className="mt-2.5 space-y-0.5 font-mono text-[10.5px] leading-relaxed text-white/55">
          <div>{FACTS.totalCases} recorded cases · {FACTS.determinism} replay</div>
          {LIVE_SUMMARY ? <div>live · {LIVE_SUMMARY.audit.blocks} blocks · {LIVE_SUMMARY.receiptsMatchingRecorded}/{LIVE_SUMMARY.receipts.length} receipts match</div> : null}
          <div>matcher.ts · pure · no model</div>
          <div>Forge nodejs24.x · Apache-2.0</div>
        </div>
      </div>
    </div>
  );
}

export function Shell({ page, go, children }: { page: Page; go: (p: Page) => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const title = ALL.find((p) => p.id === page)?.title ?? '';
  return (
    <div className="min-h-screen lg:pl-[248px]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-night-edge bg-night lg:block">
        <Rail page={page} go={go} />
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-night/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[264px] bg-night shadow-2xl">
            <button className="absolute right-3 top-4 rounded-md p-1.5 text-white/70 hover:bg-white/10" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
            <Rail page={page} go={go} onNav={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-edge/80 bg-bg/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1180px] items-center gap-3 px-5 py-3 sm:px-8">
          <button className="rounded-md p-1.5 text-ink hover:bg-raised lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={19} /></button>
          <nav className="flex min-w-0 items-center gap-2 font-mono text-[12.5px]" aria-label="Breadcrumb">
            <button className="hidden whitespace-nowrap text-faint hover:text-ink sm:inline" onClick={() => go('home')}>Standing Orders</button>
            <span className="hidden text-faint sm:inline">/</span>
            <span className="truncate font-medium text-ink">{title}</span>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button className="btn-ghost btn-sm hidden sm:inline-flex" onClick={() => go('mcp')}><TerminalSquare size={14} />Run a check</button>
            <a className="btn-ghost btn-sm hidden md:inline-flex" href={REPO_URL} target="_blank" rel="noreferrer"><Github size={14} />Repo</a>
            <span title="The web build of the app's Jira and Rovo surfaces. Every check you run here calls the app's own matcher (src/core) in your browser, against the example decisions and today's date. The benchmark cases and the runs on a real Jira site are recorded and read from evidence/. In Jira the surfaces render in Atlassian's UI Kit." className="hidden items-center gap-1.5 rounded-full bg-replaced-tint px-2.5 py-1 font-mono text-[11px] font-medium text-replaced-fg ring-1 ring-replaced/25 sm:inline-flex">
              <ShieldCheck size={12} />checks run live · Jira runs recorded
            </span>
          </div>
        </div>
      </header>

      {MISSING_PACKS.length > 0 && (
        <div data-missing-packs className="border-b border-blocked/30 bg-blocked-tint px-5 py-2.5 text-center text-[13px] text-blocked-fg sm:px-8">
          <b>Incomplete build:</b> {MISSING_PACKS.length} recorded case{MISSING_PACKS.length > 1 ? 's have' : ' has'} no receipt in evidence/ ({MISSING_PACKS.join(', ')}). Run <code className="font-mono">npm run bench</code>, then rebuild.
        </div>
      )}
      <main className="mx-auto max-w-[1180px] px-5 pb-20 pt-8 sm:px-8">{children}</main>

      <footer className="border-t border-edge/80 py-7">
        <div className="mx-auto max-w-[1180px] px-5 text-[12px] text-faint sm:px-8">
          <b className="text-muted">Standing Orders</b> — built for Codegeist 2026, Apps for Software Teams ·
          every result on these pages is read from <code className="font-mono">eval_results/</code> and <code className="font-mono">evidence/</code>, survey figures are linked to their source,
          recorded {new Date(FACTS.recordedAt).toISOString().slice(0, 10)} · the demo runs the shipped matcher from <code className="font-mono">src/core</code>.
        </div>
      </footer>
    </div>
  );
}
