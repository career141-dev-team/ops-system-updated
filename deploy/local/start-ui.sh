#!/bin/sh
# Screens only: the website with invented sample data, no backend, no real
# sign-in. Pick a name on the sign-in page. Nothing real is used or sent.
set -e
cd "$(dirname "$0")/../.." || exit 1
export OPS_DATA_DIR="$PWD/.data-ui"
export CONVEX_SELF_HOSTED_URL=""
export CONVEX_SELF_HOSTED_ADMIN_KEY=""
export OPS_STORE=json
export OPS_DEV_SIGNIN=on
# Override any Clerk keys in .env.local so local dev uses pick-your-name sign-in instead of production Clerk.
export NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=""
export CLERK_SECRET_KEY=""
# Invented sample desk on an empty store (22 Nov). Never set on a live server.
export OPS_SAMPLE_DESK=on
# The TA side of the API does not exist yet, so a stand-in answers with
# recorded sample data. Every screen that uses it says so.
export OPS_TA_FAKE=on
export OPS_TEAMS_FAKE=on
# The clocks, the waiting writes and the events can be asked for by hand.
export OPS_CLOCK_KEY="${OPS_CLOCK_KEY:-local-ui-only-clock-key}"
export OPS_WEB_LEAD_KEY="${OPS_WEB_LEAD_KEY:-local-ui-only-lead-key}"
export OPS_SESSION_SECRET="${OPS_SESSION_SECRET:-local-ui-only}"
if [ "${OPS_WEBPACK:-off}" = "on" ]; then
  exec npx next dev -p "${PORT:-3300}" --webpack
fi
exec npx next dev -p "${PORT:-3300}" --turbopack
