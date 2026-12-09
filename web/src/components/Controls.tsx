import { Eye, ToggleRight } from 'lucide-react';
import { useStore } from '../lib/store';

/** Page-level demo controls: the enforcement switch and the access simulation. */
export function Controls() {
  const { advisory, setAdvisory, restricted, setRestricted } = useStore();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border border-edge bg-raised px-3 text-[13px] font-medium shadow-raised">
        <ToggleRight size={15} className={advisory ? 'text-replaced' : 'text-faint'} />
        Advisory mode
        <span className="relative inline-flex h-5 w-9 items-center">
          <input type="checkbox" className="peer absolute inset-0 z-10 cursor-pointer opacity-0" checked={advisory} onChange={(e) => setAdvisory(e.target.checked)} />
          <span className="h-5 w-9 rounded-full bg-edge transition-colors peer-checked:bg-replaced" />
          <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
        </span>
      </label>
      <label className="flex h-9 items-center gap-2 rounded-lg border border-edge bg-raised pl-3 text-[13px] font-medium shadow-raised">
        <Eye size={15} className="text-faint" />View as
        <select className="h-full rounded-r-lg border-l border-edge bg-transparent px-2 text-[13px] focus:outline-none" value={restricted ? 'restricted' : 'full'} onChange={(e) => setRestricted(e.target.value === 'restricted')}>
          <option value="full">Full access</option>
          <option value="restricted">No SHIP access</option>
        </select>
      </label>
    </div>
  );
}
