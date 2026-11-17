.PHONY: check test typecheck manifest preview clean

# Everything a reviewer needs, in one command.
check: typecheck test manifest

test:
	npx vitest run

typecheck:
	npx tsc --noEmit

manifest:
	node -e "require('@forge/manifest').validate(false, 'manifest.yml').then(r => { console.log('manifest valid:', r.success); if (!r.success) { for (const [k, v] of Object.entries(r.errors || {})) console.log(k, JSON.stringify(v)); process.exitCode = 1; } })"

# Serve the local UI preview (all five product surfaces) on http://localhost:4321
preview:
	python3 -m http.server 4321 --directory preview

clean:
	rm -rf coverage
