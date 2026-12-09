.PHONY: check test typecheck manifest links bench render dev preview site guarantee tunnel clean

# Everything CI runs, in one command.
check: typecheck test manifest links

test:
	npx vitest run

typecheck:
	npx tsc --noEmit

manifest:
	npm run -s manifest:validate

# Case-sensitive link check: macOS hides broken docs links that GitHub will 404.
links:
	npm run -s check:links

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

# The zero-key demo: all six surfaces, no Jira site, no credentials.
# Builds the same _site that GitHub Pages serves, so localhost and the hosted
# snapshot are the same bytes, then serves it.
site:
	@node scripts/build_site.mjs

# PORT is overridable: `make dev PORT=4400` when something already holds the default.
PORT ?= 4321

dev preview: site
	@echo ""
	@echo "  Standing Orders → http://localhost:$(PORT)"
	@echo ""
	@python3 -m http.server $(PORT) --directory _site || { \
	  echo ""; \
	  echo "  Could not bind port $(PORT). Something else is using it:"; \
	  echo "    lsof -nP -iTCP:$(PORT) -sTCP:LISTEN"; \
	  echo "  Either stop that process, or pick another port:"; \
	  echo "    make dev PORT=4400"; \
	  exit 1; }

# Live reload against an installed development site (requires forge login).
tunnel:
	npx forge tunnel

clean:
	rm -rf coverage _site
