# Third-party notices

The Forge app bundles no third-party code, fonts, images, icons or audio. The interface in `web/` bundles the open-source packages listed below.
Everything shipped inside the Forge app is either written in this repo or provided by the Atlassian
Forge platform at runtime.

Verify the absence of bundled binary assets:

```bash
git ls-files | grep -Ei '\.(png|jpg|jpeg|gif|webp|ttf|otf|woff2?|mp3|mp4|mov)$'   # empty
```

The one icon, [`src/agent/icon.svg`](src/agent/icon.svg), is original work in this repo.
Typography on every surface uses the Atlassian Design System's own font stack, resolved by the host
page — no font files are distributed.

## Runtime dependencies

All are first-party Atlassian packages, published by Atlassian under the Apache License 2.0. They
are the platform SDK, not vendored code: Forge resolves them in its own runtime.

| Package | Version range | Licence | Used for |
| --- | --- | --- | --- |
| `@forge/api` | ^8.4.0 | Apache-2.0 | `asUser` / `asApp` product requests — the permission probe and issue-context reads |
| `@forge/bridge` | ^7.2.1 | Apache-2.0 | frontend → resolver invocation from the panel and console |
| `@forge/kvs` | ^2.1.1 | Apache-2.0 | the only storage layer; imported by `src/store/store.ts` alone |
| `@forge/llm` | ^1.0.9 | Apache-2.0 | the two advisory model calls; imported by `src/assist/assist.ts` alone |
| `@forge/react` | ^12.4.0 | Apache-2.0 | UI Kit native render for both Jira surfaces |
| `@forge/resolver` | ^2.0.2 | Apache-2.0 | the resolver that backs every frontend call |
| `@forge/teamwork-graph` | ^5.3.2 | Apache-2.0 | the `graph:connector` mirror of confirmed decisions |

## Development dependencies

Not shipped. Present only to typecheck, test and validate.

| Package | Version range | Licence | Used for |
| --- | --- | --- | --- |
| `typescript` | ^5.6.0 | Apache-2.0 | `tsc --noEmit` |
| `vitest` | ^3.0.0 | MIT | the test suite and the benchmark recorder |
| `@types/node` | ^22.0.0 | MIT | type definitions |
| `@types/react` | ^18.3.0 | MIT | type definitions |

Exact resolved versions are pinned in `package-lock.json`; a human-readable snapshot is in
[`docs/pinned-deps.txt`](docs/pinned-deps.txt).

## Interface dependencies (`web/`)

The demo and Pages site. Bundled into `web/dist` by Vite; not part of the Forge app's backend.

| Package | Licence | Used for |
| --- | --- | --- |
| `react`, `react-dom` | MIT | the interface |
| `lucide-react` | ISC | icons |
| `@fontsource-variable/geist`, `@fontsource-variable/geist-mono` | OFL-1.1 | the typefaces, self-hosted so the site works offline and sends no request to a font CDN |
| `vite`, `@vitejs/plugin-react` | MIT | build |
| `tailwindcss`, `postcss`, `autoprefixer` | MIT | styling (build-time only) |
| `typescript`, `@types/react`, `@types/react-dom` | Apache-2.0 / MIT | typechecking (build-time only) |

The Geist fonts are distributed under the SIL Open Font License 1.1, which permits bundling and
redistribution with software. Exact versions are pinned in `web/package-lock.json`.

## This project's licence

Apache-2.0 — see [`LICENSE`](LICENSE). The Codegeist rules do not require open source; Apache-2.0
is permitted and is the same licence as the platform packages above.
