#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────
#  run-hourly.sh — Run the weather scraper every hour for 24 hours
# ─────────────────────────────────────────────────────────────────
# Usage:
#   bash scripts/run-hourly.sh              # Run 24 times (24 hours)
#   bash scripts/run-hourly.sh 12           # Run 12 times (12 hours)
#   bash scripts/run-hourly.sh 1            # Run once immediately
#
# To schedule via cron (run once per hour, every day):
#   crontab -e
#   Add: 0 * * * * cd /path/to/daily-weather-report && bash scripts/run-hourly.sh 1 >> logs/cron.log 2>&1
#
# To schedule with launchd on macOS (preferred over cron for GUI apps):
#   See scripts/com.weather.scraper.plist for a launchd example
# ─────────────────────────────────────────────────────────────────

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
LOG_DIR="$PROJECT_DIR/logs"
REPORT_DIR="$PROJECT_DIR/reports"

mkdir -p "$LOG_DIR" "$REPORT_DIR"

# Number of iterations (default: 24 = one per hour for a full day)
MAX_RUNS="${1:-24}"
INTERVAL_SECONDS=3600  # 1 hour

echo "═══════════════════════════════════════════════════════════"
echo "  Weather Scraper — Hourly Runner"
echo "  Project : $PROJECT_DIR"
echo "  Runs    : $MAX_RUNS"
echo "  Interval: ${INTERVAL_SECONDS}s (1 hour)"
echo "  Started : $(date)"
echo "═══════════════════════════════════════════════════════════"

cd "$PROJECT_DIR"

run_count=0

while [ "$run_count" -lt "$MAX_RUNS" ]; do
  run_count=$((run_count + 1))
  timestamp=$(date '+%Y%m%d_%H%M%S')
  log_file="$LOG_DIR/run_${timestamp}.log"

  echo ""
  echo "───────────────────────────────────────────────────────────"
  echo "  Run $run_count / $MAX_RUNS  |  $(date)"
  echo "───────────────────────────────────────────────────────────"

  # Run the Playwright test and capture logs
  if npx playwright test tests/weather/daily-weather.spec.ts \
      --reporter=list \
      2>&1 | tee "$log_file"; then
    echo "  ✓ Run $run_count completed successfully"
    echo "  ✓ Log: $log_file"
  else
    echo "  ✗ Run $run_count failed — see $log_file"
    # Continue to next iteration (don't stop on failure)
  fi

  # If not the last run, wait for next interval
  if [ "$run_count" -lt "$MAX_RUNS" ]; then
    next_run=$(date -v+${INTERVAL_SECONDS}S '+%Y-%m-%d %H:%M:%S' 2>/dev/null || \
               date -d "+${INTERVAL_SECONDS} seconds" '+%Y-%m-%d %H:%M:%S' 2>/dev/null || \
               echo "in ${INTERVAL_SECONDS}s")
    echo "  Next run at: $next_run"
    echo "  Sleeping for ${INTERVAL_SECONDS}s ..."
    sleep "$INTERVAL_SECONDS"
  fi
done

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  All $MAX_RUNS run(s) completed — $(date)"
echo "  Reports saved to: $REPORT_DIR"
echo "═══════════════════════════════════════════════════════════"
