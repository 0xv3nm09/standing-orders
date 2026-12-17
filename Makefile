.PHONY: forge-login forge-deploy forge-deploy-prod forge-logs live-import check test typecheck ui manifest links counts contrast live bench render web dev preview site guarantee tunnel clean port-free

# Everything CI runs, in one command.
check: typecheck ui test manifest links counts contrast live

test:
	npx vitest run

typecheck:
	npx tsc --noEmit

# The UI Kit .jsx against @forge/react's own component and prop types.
ui:
	npm run -s check:ui

manifest:
	npm run -s manifest:validate

# Case-sensitive link check: macOS hides broken docs links that GitHub will 404.
links:
	npm run -s check:links

# Every count a document states (tests, suites, resolvers, README badges)
# against the thing it counts.
counts:
	npm run -s check:counts

# WCAG 2.2 contrast for every colour pair the interface uses.
contrast:
	npm run -s check:contrast

# Every live-site figure in README, docs/LIVE.md and summary.json, against evidence/live/.
live:
	npm run -s check:live

# Re-run the benchmark against the committed expectations and rewrite the
# machine artifact, then re-render the document from it. Run both before any
# push that touches a number.
bench:
	npm run -s bench

render:
	npm run -s render

# The assertion CI makes: no false allow, every expectation met, receipts reproducible.
guarantee: bench
	@node -e 'const b=require("./eval_results/latest.json");const f=b.rows.filter(r=>r.expected!=="allow"&&r.got==="allow");if(f.length){console.error("FAIL false allow:",f.map(r=>r.name).join(", "));process.exit(1)}if(!b.all_ok){console.error("FAIL all_ok=false");process.exit(1)}console.log("OK —",b.rows.length,"cases, false allows:",b.metrics.false_allows,", determinism:",b.metrics.receipt_determinism)'

# The interface: web/ (React + Vite + Tailwind). It imports the shipped matcher
# from src/core and the recorded artifacts, so the demo runs the real engine.
web/node_modules:
	cd web && npm ci

web: web/node_modules
	cd web && npm run build

# The zero-key demo, with hot reload: every page, no Jira site, no credentials.
PORT ?= 4321

# Refuse to start on a port something else already holds, and say what holds it.
# (A stale server left on the port answers 404 and looks like a broken app.)
port-free:
	@pid=$$(lsof -ti tcp:$(PORT) -sTCP:LISTEN 2>/dev/null | head -1); \
	if [ -n "$$pid" ]; then \
	  echo ""; \
	  echo "  Port $(PORT) is already in use by PID $$pid:"; \
	  echo "    $$(ps -o command= -p $$pid)"; \
	  echo ""; \
	  echo "  Stop it:        kill $$pid"; \
	  echo "  Or use another: make $(MAKECMDGOALS) PORT=4400"; \
	  echo ""; \
	  exit 1; \
	fi

dev: web/node_modules port-free
	@echo ""
	@echo "  Standing Orders → http://localhost:$(PORT)"
	@echo ""
	cd web && npx vite --port $(PORT) --strictPort

# The exact site GitHub Pages serves, built and served locally.
site: web
	@node scripts/live_summary.mjs
	@node scripts/build_site.mjs

preview: site port-free
	@echo "  Standing Orders (built) → http://localhost:$(PORT)"
	python3 -m http.server $(PORT) --directory _site

# The Atlassian Forge CLI, run through npx under Node 24 (see scripts/forge.sh).
forge-login:
	@zsh scripts/forge.sh login

# Lint, deploy to development, install on your demo site (or SITE=x.atlassian.net).
forge-deploy:
	@SITE=$(SITE) zsh scripts/forge.sh deploy

# Lint and deploy to production. Installs nothing: production is shared from the
# developer console's distribution link.
forge-deploy-prod:
	@zsh scripts/forge.sh production

forge-logs:
	@zsh scripts/forge.sh logs

# File a proof bundle or receipt exported from the app into evidence/live/.
live-import:
	@node scripts/import_live.mjs $(FILE)

# Live reload against an installed development site (requires forge login).
tunnel:
	npx -y -p @forge/cli@latest forge tunnel

clean:
	rm -rf coverage _site web/dist
