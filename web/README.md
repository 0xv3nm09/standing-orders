# web — the Standing Orders interface

React 18 + Vite + Tailwind + lucide-react, the same stack as the Mandate and
Determination frontends. It is the demo today and, after the Custom UI
conversion, the Jira surfaces themselves.

**It runs the shipped engine.** `src/lib/engine.ts` imports `selectBinding` and
`verdictFor` from `../src/core` — the pure functions the issue panel, the MCP
tool, the Rovo agent and the workflow validator call in production. Nothing in
this package re-implements a decision.

**Every figure is read from a committed artifact.** `src/lib/data.ts` imports
`eval_results/*.json` and `evidence/*.json` at build time. No number is typed
into a component.

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # → dist/, assembled into _site by scripts/build_site.mjs
```
