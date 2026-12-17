#!/usr/bin/env zsh
# Deploy, install and watch the app with the Atlassian Forge CLI.
#
#   make forge-deploy                       # lint → deploy → install on your demo site
#   make forge-deploy SITE=x.atlassian.net  # install on a named site instead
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

case "${1:-deploy}" in
  deploy)
    step "node $(node -v) · forge CLI $(afc --version 2>/dev/null | tail -1)"
    step "who is logged in"
    afc whoami 2>&1 | tee -a "$log" || { print "Not logged in. Run: make forge-login" | tee -a "$log"; exit 1; }
    step "lint the manifest"
    lintout=$(afc lint 2>&1); print -r -- "$lintout" | tee -a "$log"
    # Errors stop here. An "approval" is not an error: adding a scope makes the
    # next version a major one, which Forge asks you to acknowledge — running
    # this deploy is that acknowledgement, so it is passed through explicitly.
    if print -r -- "$lintout" | grep -qE '[0-9]+ errors?' && ! print -r -- "$lintout" | grep -qE '\(0 errors'; then
      exit 1
    fi
    approve=()
    print -r -- "$lintout" | grep -q MAJOR_VERSION_RULE && approve=(--approve MAJOR_VERSION_RULE)
    step "deploy (development)${approve:+ — approving the major version from the new scope}"
    afc deploy -e development "${approve[@]}" 2>&1 | tee -a "$log" || exit 1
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
  *)     print "usage: scripts/forge.sh [deploy|login|logs]"; exit 2 ;;
esac
