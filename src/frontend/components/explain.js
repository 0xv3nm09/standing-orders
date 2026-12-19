/**
 * The resolution trace in plain words — what the engine did, step by step, for
 * someone who has never seen a receipt. Pure: the same trace always reads the
 * same way. The JSON stays one click away; this is the version a person reads.
 *
 * Steps come from src/core/resolve.ts (context, index, records, permissions,
 * ignored, dropped, corrupt, binding, citation) and src/actions/check-core.ts
 * (unavailable). Record ids are shown as the CMT-xxxx a person sees elsewhere.
 */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-([0-9a-f]{12})/gi;

/** Every full record id in a string, as its display id (CMT- + last four, upper case). */
export function displayIds(text) {
  return String(text).replace(UUID, (_m, tail) => `CMT-${tail.slice(-4).toUpperCase()}`);
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** One plain-language step per trace entry: { title, detail, tone }. tone is 'block' | 'drop' | 'ok' | 'info'. */
export function explainTrace(trace) {
  if (!Array.isArray(trace)) return [];
  return trace.map(({ step, detail = '' }) => {
    const d = displayIds(detail);
    switch (step) {
      case 'context': {
        const [scope, date] = d.split(' @ ');
        return { title: 'Read the work', detail: `${scope || 'no scope'}${date ? `, as of ${date}` : ''}`, tone: 'info' };
      }
      case 'index': {
        const m = /(\d+) keys? → (\d+) candidate/.exec(d);
        return {
          title: 'Looked up decisions by scope',
          detail: m ? `${count(+m[1], 'scope key', 'scope keys')} → ${count(+m[2], 'decision that might apply', 'decisions that might apply')}` : d,
          tone: 'info',
        };
      }
      case 'records':
        return { title: 'Re-read every record', detail: `${d.replace(/ loaded$/, '')} loaded fresh from storage — never from a cache`, tone: 'info' };
      case 'permissions':
        return { title: 'Kept only what you can see', detail: `${d.replace(/ visible$/, '')} visible to you`, tone: 'info' };
      case 'ignored': {
        const n = parseInt(d, 10);
        return { title: 'Set aside drafts and retired records', detail: Number.isNaN(n) ? d : `${n} set aside — a draft binds nothing until a person confirms it`, tone: 'info' };
      }
      case 'dropped': {
        const [reason, ids] = d.split(': ');
        if (reason === 'not_effective') return { title: 'Not in force yet', detail: `${ids} — its effective date is still ahead`, tone: 'drop' };
        if (reason === 'superseded') return { title: 'Replaced, so no longer binding', detail: `${ids} — still on the record, still readable`, tone: 'drop' };
        return { title: 'Dropped', detail: d, tone: 'drop' };
      }
      case 'corrupt':
        return { title: 'Could not resolve a chain — kept binding to be safe', detail: d.replace(/^kept binding: /, ''), tone: 'block' };
      case 'binding':
        return d === 'none'
          ? { title: 'Nothing binds', detail: 'no decision applies to this work', tone: 'ok' }
          : { title: 'Still binding', detail: d, tone: 'block' };
      case 'citation': {
        const m = /^(\S+) \(narrowest scope of (\d+)\)/.exec(d);
        return { title: 'Cited the narrowest', detail: m ? `${m[1]} — the most specific of the ${m[2]} that bind` : d, tone: 'block' };
      }
      case 'unavailable':
        return { title: 'Could not verify — refused rather than guess', detail: d, tone: 'block' };
      default:
        return { title: step, detail: d, tone: 'info' };
    }
  });
}

/** The whole decision in one line, for a card: "6 might apply → 2 replaced, 1 not in force → 3 bind → cites CMT-0007". */
export function summarizeTrace(trace) {
  if (!Array.isArray(trace)) return '';
  const get = (step) => trace.filter((t) => t.step === step).map((t) => displayIds(t.detail ?? ''));
  const parts = [];
  const idx = /→ (\d+) candidate/.exec(get('index')[0] ?? '');
  if (idx) parts.push(`${idx[1]} might apply`);
  const drops = get('dropped').map((d) => {
    const [reason, ids] = d.split(': ');
    const n = ids ? ids.split(', ').length : 0;
    return reason === 'superseded' ? `${n} replaced` : reason === 'not_effective' ? `${n} not in force yet` : `${n} dropped`;
  });
  if (drops.length) parts.push(drops.join(', '));
  const binding = get('binding')[0];
  if (binding !== undefined) parts.push(binding === 'none' ? 'nothing binds' : `${binding.split(', ').length} bind`);
  const cite = /^(\S+)/.exec(get('citation')[0] ?? '');
  if (cite) parts.push(`cites ${cite[1]}`);
  return parts.join(' → ');
}
