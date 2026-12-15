import type { ReactNode } from 'react';
import { Check, X, CircleDashed, ArrowLeftRight, OctagonAlert, ShieldCheck, CalendarClock, Globe } from 'lucide-react';
import type { Commitment } from '@core/types';
import { PEOPLE, TODAY, cmt, evKey } from '../lib/engine';

export function Avatar({ who, size = 20 }: { who: string; size?: number }) {
  const p = PEOPLE[who] ?? { name: who, color: '#5d6575' };
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: p.color, fontSize: size * 0.48 }}
      aria-hidden
    >
      {p.name[0]}
    </span>
  );
}
export const personName = (who: string) => PEOPLE[who]?.name ?? who;

type V = 'allow' | 'block' | 'unavailable' | 'advisory' | 'held' | 'recorded' | 'refused' | 'verified';
const VERDICT: Record<V, { cls: string; label: string; icon: ReactNode }> = {
  allow: { cls: 'bg-bind-tint text-bind-fg ring-bind/30', label: 'ALLOW', icon: <Check size={12} strokeWidth={3} /> },
  block: { cls: 'bg-blocked-tint text-blocked-fg ring-blocked/30', label: 'BLOCK', icon: <X size={12} strokeWidth={3} /> },
  held: { cls: 'bg-blocked-tint text-blocked-fg ring-blocked/30', label: 'BLOCK · HELD', icon: <ShieldCheck size={12} strokeWidth={2.6} /> },
  unavailable: { cls: 'bg-draft-tint text-draft-fg ring-draft/40', label: 'UNAVAILABLE', icon: <OctagonAlert size={12} strokeWidth={2.6} /> },
  advisory: { cls: 'bg-replaced-tint text-replaced-fg ring-replaced/30', label: 'ADVISORY', icon: <OctagonAlert size={12} strokeWidth={2.6} /> },
  recorded: { cls: 'bg-info-tint text-accent-deep ring-accent/30', label: 'RECORDED', icon: <Check size={12} strokeWidth={3} /> },
  refused: { cls: 'bg-blocked-tint text-blocked-fg ring-blocked/30', label: 'REFUSED', icon: <X size={12} strokeWidth={3} /> },
  verified: { cls: 'bg-bind-tint text-bind-fg ring-bind/30', label: 'VERIFIED', icon: <Check size={12} strokeWidth={3} /> },
};
export function Verdict({ v }: { v: string }) {
  const s = VERDICT[(v as V)] ?? VERDICT.unavailable;
  return (
    <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 font-mono text-[11px] font-semibold tracking-wide ring-1 ${s.cls}`}>
      {s.icon}{s.label}
    </span>
  );
}

export function Status({ c, advisory }: { c: Commitment; advisory?: boolean }) {
  // Active but not yet effective: recorded and visible, binding nothing until its date.
  if (c.status === 'active' && c.effective_from > TODAY)
    return <span className="pill bg-info-tint px-2 py-0.5 text-[11px] text-info-fg ring-1 ring-info/25"><CalendarClock size={11} />In force from {c.effective_from}</span>;
  if (c.status === 'active')
    return advisory
      ? <span className="pill bg-replaced-tint px-2 py-0.5 text-[11px] text-replaced-fg ring-1 ring-replaced/25">Binding · advisory</span>
      : <span className="pill bg-bind-tint px-2 py-0.5 text-[11px] text-bind-fg ring-1 ring-bind/25"><span className="h-1.5 w-1.5 rounded-full bg-bind" />Binding</span>;
  if (c.status === 'superseded')
    return <span className="pill bg-replaced-tint px-2 py-0.5 text-[11px] text-replaced-fg ring-1 ring-replaced/25"><ArrowLeftRight size={11} />Replaced</span>;
  return <span className="pill bg-draft-tint px-2 py-0.5 text-[11px] text-draft-fg ring-1 ring-edge"><CircleDashed size={11} />Draft · not binding</span>;
}

const RAIL: Record<string, string> = { active: 'border-l-bind', superseded: 'border-l-replaced', draft: 'border-l-draft', retired: 'border-l-draft' };

export function RecordRow({ c, compact, advisory, children, aside }: {
  c: Commitment; compact?: boolean; advisory?: boolean; children?: ReactNode; aside?: ReactNode;
}) {
  const replaced = c.status === 'superseded';
  return (
    <article
      className={`group rounded-xl border border-edge/80 border-l-[3px] ${c.status === 'active' && c.effective_from > TODAY ? 'border-l-info' : RAIL[c.status]} ${replaced ? 'bg-surface' : 'bg-raised'} ${c.status === 'draft' ? 'border-dashed' : ''} px-4 py-3.5 shadow-raised transition-shadow hover:shadow-card`}
    >
      <div className={`flex ${compact ? 'flex-col gap-2' : 'items-start gap-4'}`}>
        <div className="min-w-0 flex-1">
          <p className={`${compact ? 'text-[14.5px]' : 'text-[16px]'} font-semibold leading-snug tracking-[-0.01em] ${replaced ? 'text-faint line-through decoration-faint/60' : 'text-ink'}`}>
            {c.statement}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12.5px] text-muted">
            <Status c={c} advisory={advisory} />
            <span className="inline-flex items-center gap-1.5 font-medium text-ink"><Avatar who={c.owner} size={18} />{personName(c.owner)}</span>
            <time className="font-mono text-[12px]">{c.effective_from}</time>
            {c.scope.length === 0
              ? <span className="chip inline-flex items-center gap-1"><Globe size={11} />site-wide</span>
              : c.scope.map((s) => <span key={s} className="chip">{s}</span>)}
            {evKey(c) && <a className="font-medium text-accent hover:underline" href="#" onClick={(e) => e.preventDefault()}>{evKey(c)}</a>}
            {replaced && c.superseded_by && <span className="text-replaced-fg">replaced by <b className="font-mono">{cmt(c.superseded_by)}</b></span>}
          </div>
          {children}
        </div>
        <div className={`flex shrink-0 items-center gap-2 ${compact ? '' : 'pt-0.5'}`}>
          <code className="font-mono text-[11px] text-faint">{cmt(c.id)}</code>
          {aside}
        </div>
      </div>
    </article>
  );
}

export function SectionHead({ kicker, title, accent, children, page }: { kicker: string; title: string; accent?: string; children?: ReactNode; page?: boolean }) {
  // `page` renders the heading as the page's h1: every page has exactly one.
  const H = page ? 'h1' : 'h2';
  return (
    <div className="max-w-3xl">
      <div className="kicker">{kicker}</div>
      <H className="mt-2 text-[30px] font-semibold leading-[1.12] sm:text-[34px]">
        {title} {accent && <span className="text-aurora">{accent}</span>}
      </H>
      {children && <p className="mt-3 text-[15.5px] leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

export function Stat({ value, label, tone = 'ink', icon }: { value: ReactNode; label: string; tone?: 'ink' | 'bind' | 'blocked' | 'accent'; icon?: ReactNode }) {
  const color = { ink: 'text-ink', bind: 'text-bind', blocked: 'text-blocked', accent: 'text-accent' }[tone];
  return (
    <div className="card p-4">
      {icon && <div className="mb-2 flex items-center gap-2 text-[12.5px] font-medium text-muted">{icon}{label}</div>}
      <div className={`font-display text-[30px] font-semibold leading-none tracking-tight ${color}`}>{value}</div>
      {!icon && <div className="mt-2 text-[12.5px] text-muted">{label}</div>}
    </div>
  );
}

export function Trace({ steps }: { steps: { step: string; detail: string; tone?: string }[] }) {
  return (
    <ol className="overflow-hidden rounded-lg border border-edge bg-surface font-mono text-[12px]">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3 border-b border-edge/70 px-3 py-2 last:border-b-0">
          <span className="w-5 shrink-0 text-faint">{String(i + 1).padStart(2, '0')}</span>
          <span className={`w-[92px] shrink-0 ${s.tone === 'drop' ? 'text-blocked-fg' : s.tone === 'keep' ? 'text-bind-fg' : s.tone === 'warn' ? 'text-replaced-fg' : 'text-muted'}`}>{s.step}</span>
          <span className="min-w-0 break-words text-ink">{s.detail}</span>
        </li>
      ))}
    </ol>
  );
}

export function Json({ value }: { value: unknown }) {
  const text = JSON.stringify(value, null, 2);
  const html = text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/("(?:\\.|[^"\\])*")(\s*:)?/g, (_m, s: string, colon?: string) =>
      colon ? `<span class="text-accent-deep">${s}</span>${colon}` : `<span class="text-bind-fg">${s}</span>`)
    .replace(/\b(true|false|null|\d+)\b/g, '<span class="text-replaced-fg">$1</span>');
  return <pre className="code max-h-[420px] overflow-auto rounded-lg border border-edge bg-surface p-3.5 text-ink" dangerouslySetInnerHTML={{ __html: html }} />;
}
