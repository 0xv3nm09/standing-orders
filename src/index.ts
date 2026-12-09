/**
 * Handler exports only — every manifest function key maps here.
 */
// The UI resolver. Both Jira surfaces reach the backend through
// invoke() from @forge/bridge, which Forge routes to the function named by
// each module's `resolver` key. Without this export and that key, every
// invoke() in the frontend fails at runtime — the surfaces render and do
// nothing. tests/wiring.spec.ts now asserts the whole chain.
export { default as resolver } from './frontend/resolver';
export { checkCommitment } from './actions/checkCommitment';
export { proposeCommitment } from './actions/proposeCommitment';
export { recordOverride } from './actions/recordOverride';
export { validateTransition } from './actions/validateTransition';
export { syncMirror as mirrorSync } from './connector/mirror';
export { onConnectionChange } from './connector/mirror';
