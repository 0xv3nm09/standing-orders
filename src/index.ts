/**
 * Handler exports only — every manifest function key maps here.
 */
// The UI resolver. Both Jira surfaces reach the backend through
// invoke() from @forge/bridge, which Forge routes to the function named by
// each module's `resolver` key. Without this export and that key, every
// invoke() in the frontend fails at runtime — the surfaces render and do
// nothing. tests/wiring.spec.ts now asserts the whole chain.
export { default as resolver } from './frontend/resolver';
// Every entry point below is counted in the call ledger (src/store/calls.ts),
// so the proof bundle can show each feature ran on the site, and how often.
import { counted } from './store/calls';
import { checkCommitment as check } from './actions/checkCommitment';
import { proposeCommitment as propose } from './actions/proposeCommitment';
import { recordOverride as override } from './actions/recordOverride';
import { validateTransition as validate } from './actions/validateTransition';
import { syncMirror, onConnectionChange as connectionChange } from './connector/mirror';

export const checkCommitment = counted('action:check-commitment', check);
export const proposeCommitment = counted('action:propose-commitment', propose);
export const recordOverride = counted('action:record-override', override);
export const validateTransition = counted('workflow:validator', validate);
export const mirrorSync = counted('trigger:mirror-sync', syncMirror);
export const onConnectionChange = counted('graph:connection-change', connectionChange);
