#!/usr/bin/env zsh
# Deploy, install and watch the app with the Atlassian Forge CLI.
#
#   make forge-deploy                       # lint → deploy → install on your demo site
#   make forge-deploy SITE=x.atlassian.net  # install on a named site instead
#   make forge-deploy-prod                  # lint → deploy to production (installs nothing)
#   make forge-logs                         # the app's logs from the last 30 minutes
#
# Runs the Atlassian CLI through npx under Node 24, so it never collides with
# another `forge` on PATH (Foundry installs one) and never needs a global install.
# Everything it prints is also written to .forge-logs/, so it can be read back.
set -o pipefail
cd "${0:A:h}/.."

[[ -d /opt/homebrew/opt/node@24/bin ]] && export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
afc() { npx -y -p @forge/cli@latest forge "$@"; }

mkdir -p .forge-logs
log=".forge-logs/$(date +%Y%m%d-%H%M%S)-${1:-deploy}.log"
step() { print -P "\n%F{blue}── $1%f" | tee -a "$log"; }

# While packaging, the CLI downloads two runtime files (wrapper.js, loader.js)
# from Atlassian's CDN with Node. On some networks Node's request to that host
# hangs while curl's succeeds, and every deploy dies at "Packaging app files"
# after 30 s (FEEDBACK D18). When Node cannot fetch the CDN index in 10 s, this
# fetches the same two files with curl and points the CLI at them through
# FORGE_RUNTIME_PATH, refusing anything that is not JavaScript.
CDN=https://forge-node-runtime.prod-east.frontend.public.atl-paas.net
runtime() {
  if [[ -n "$FORGE_RUNTIME_PATH" ]]; then step "runtime files from FORGE_RUNTIME_PATH=$FORGE_RUNTIME_PATH"; return 0; fi
  # Always fetch with curl. A quick Node probe used to decide this, but on a
  # flaky route the probe can pass and the CLI's own fetch still time out
  # (Dec 19, production). FORGE_RUNTIME_DIRECT=1 lets the CLI fetch them itself.
  [[ "$FORGE_RUNTIME_DIRECT" == 1 ]] && return 0
  step "fetching the Forge runtime files with curl (the CLI's own fetch times out on some routes)"
  local dir=".forge-runtime" idx p t
  mkdir -p "$dir/dist"
  idx=$(curl -fsS --max-time 30 "$CDN/") || { print "curl cannot reach $CDN either — check the network" | tee -a "$log"; exit 1; }
  for t in wrapper loader; do
    p=$(print -r -- "$idx" | grep -oE "src=\"?/assets/$t\.[^\" >]+" | head -1 | sed -E 's/^src="?//')
    [[ -z "$p" ]] && { print "the CDN index lists no $t file — not deploying" | tee -a "$log"; exit 1; }
    curl -fsS --max-time 120 -o "$dir/dist/$t.js" "$CDN$p" || { print "could not download $t.js" | tee -a "$log"; exit 1; }
    # The index page is HTML. Deployed as the runtime, it breaks every function
    # ("Unexpected token '<'") — which is how 4.8.0 shipped for a few minutes.
    if [[ "$(head -c 1 "$dir/dist/$t.js")" == "<" ]]; then
      print "$t.js is HTML, not JavaScript — not deploying" | tee -a "$log"; exit 1
    fi
    print "  $t.js  $(wc -c < "$dir/dist/$t.js" | tr -d ' ') bytes  from ${p:t}" | tee -a "$log"
  done
  export FORGE_RUNTIME_PATH="$PWD/$dir"
}

case "${1:-deploy}" in
  deploy|production)
    env=development; [[ "$1" == production ]] && env=production
    step "node $(node -v) · forge CLI $(afc --version 2>/dev/null | tail -1)"
    step "who is logged in"
    afc whoami 2>&1 | tee -a "$log" || { print "Not logged in. Run: make forge-login" | tee -a "$log"; exit 1; }
    step "lint the manifest"
    lintout=$(afc lint 2>&1); print -r -- "$lintout" | tee -a "$log"
    # Errors stop here. An "approval" is not an error: adding a scope makes the
    # next version a major one, which Forge asks you to acknowledge — running
    # this deploy is that acknowledgement, so it is passed through explicitly.
    verify=()
    if print -r -- "$lintout" | grep -qE '[0-9]+ errors?' && ! print -r -- "$lintout" | grep -qE '\(0 errors'; then
      # app.rovo is required by Atlassian's manifest reference for rovo:mcp apps.
      # CLI 16.2.0 accepts it (Dec 19); this fallback is for a CLI whose schema
      # still rejects it.
      # If that is the ONLY error, our own validator has already checked app.rovo
      # (npm run manifest:validate), so skip the CLI's local check for this one.
      errs=$(print -r -- "$lintout" | grep -E '^[[:space:]]*[0-9]+:[0-9]+[[:space:]]+error')
      if [[ -n "$errs" ]] && ! print -r -- "$errs" | grep -qv "rovo"; then
        step "the only lint error is app.rovo, which the CLI's schema does not know yet — checking it ourselves"
        npm run -s manifest:validate 2>&1 | tee -a "$log" || exit 1
        verify=(--no-verify)
      else
        exit 1
      fi
    fi
    approve=()
    print -r -- "$lintout" | grep -q MAJOR_VERSION_RULE && approve=(--approve MAJOR_VERSION_RULE)
    runtime
    step "deploy ($env)${approve:+ — approving the major version from the new scope}"
    afc deploy -e "$env" "${approve[@]}" "${verify[@]}" 2>&1 | tee -a "$log" || exit 1
    if [[ "$env" == production ]]; then
      step "done — production installs come from the distribution link, not from here. Log: $log"
      exit 0
    fi
    # A deploy updates an installed development app in place; installing again
    # only asks two questions and reports "already installed". Skip it then.
    installed=$(afc install list -e development 2>/dev/null)
    # New scopes only take effect after an upgrade, in every product the app is installed in.
    if grep -q "new scopes" "$log" && [[ -n "$installed" ]]; then
      site="${SITE#https://}"
      [[ -z "$site" ]] && site=$(print -r -- "$installed" | grep -oE '[a-z0-9-]+\.atlassian\.net' | head -1)
      for product in jira confluence; do
        step "new scopes — upgrading the install in $product on $site"
        afc install --upgrade --site "$site" --product "$product" -e development 2>&1 | tee -a "$log"
      done
      step "done — log saved to $log"
      exit 0
    fi
    if [[ -n "$SITE" && "$installed" == *"${SITE#https://}"* ]] || [[ -z "$SITE" && "$installed" == *[Jj]ira* ]]; then
      step "already installed — the deploy has updated it in place"
      step "done — log saved to $log"
      exit 0
    fi
    # With no development install and no SITE named, stop here: the demo site
    # runs the production install (Dec 19), and a development install beside it
    # would split the app's data again. Name a site to install development.
    if [[ -z "$SITE" ]]; then
      step "deployed — no development install exists; run with SITE=<site>.atlassian.net to install it somewhere"
      step "done — log saved to $log"
      exit 0
    fi
    step "install on Jira"
    if [[ -n "$SITE" ]]; then
      afc install --site "$SITE" --product jira -e development 2>&1 | tee -a "$log"
    else
      afc install --demo-site -e development 2>&1 | tee -a "$log"
    fi
    rc=$?
    if (( rc != 0 )); then
      step "install failed or the app is already installed — trying an upgrade"
      if [[ -n "$SITE" ]]; then afc install --upgrade --site "$SITE" --product jira -e development 2>&1 | tee -a "$log"
      else afc install --upgrade --demo-site -e development 2>&1 | tee -a "$log"; fi
    fi
    step "done — log saved to $log"
    ;;
  login) afc login ;;
  # forge logs has no follow mode: this fetches the last 30 minutes, once.
  logs)  afc logs -e development --since 30m --limit 300 2>&1 | tee -a "$log"; print "\nsaved to $log" ;;
  *)     print "usage: scripts/forge.sh [deploy|production|login|logs]"; exit 2 ;;
esac
