#!/usr/bin/env bash
# Build and deploy home_display to the remote display server.
# Usage:
#   ./build.sh              Deploy everything (sync, install deps, restart server)
#   ./build.sh frontend     Deploy frontend only (no server restart)
#   ./build.sh serve        Run local test server on port 20201
#   ./build.sh status       Check remote server status
set -euo pipefail

REMOTE="home"
REMOTE_DIR="/home/sam/Code/home_display"
LOCAL_DIR="$(cd "$(dirname "$0")" && pwd)"
EXCLUDE="--exclude .git --exclude __pycache__ --exclude *.pyc --exclude .eggs --exclude *.egg-info"

# ── Commands ─────────────────────────────────────────────────────────

deploy_full() {
  echo "Syncing project to ${REMOTE}:${REMOTE_DIR}/"
  rsync -av $EXCLUDE "$LOCAL_DIR/" "${REMOTE}:${REMOTE_DIR}/"

  echo ""
  echo "Installing dependencies..."
  ssh "$REMOTE" "pip3 install -r ${REMOTE_DIR}/requirements.txt"

  echo ""
  echo "Restarting server..."
  ssh "$REMOTE" "screen -S home_display -X quit 2>/dev/null; sleep 1; screen -dmS home_display python3 ${REMOTE_DIR}/run_server.py"

  echo ""
  check_status
}

deploy_frontend() {
  echo "Syncing frontend to ${REMOTE}:${REMOTE_DIR}/home_display/static/"
  rsync -av "$LOCAL_DIR/home_display/static/" "${REMOTE}:${REMOTE_DIR}/home_display/static/"
  echo ""
  echo "Frontend deployed. Hard-refresh the browser to see changes."
}

serve_local() {
  echo "Starting local server on http://localhost:20201"
  python3 "$LOCAL_DIR/run_server.py" --debug
}

check_status() {
  echo "Remote status:"
  ssh "$REMOTE" "screen -ls 2>/dev/null | grep home_display || echo 'NOT RUNNING'; ss -tlnp 2>/dev/null | grep 20200 || echo 'Port 20200 not listening'"
}

# ── Main ─────────────────────────────────────────────────────────────

case "${1:-deploy}" in
  deploy)   deploy_full ;;
  frontend) deploy_frontend ;;
  serve)    serve_local ;;
  status)   check_status ;;
  *)
    echo "Usage: $0 {deploy|frontend|serve|status}"
    exit 1
    ;;
esac
