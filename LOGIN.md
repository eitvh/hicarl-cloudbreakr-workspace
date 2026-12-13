# Invitation-only Google login

Configure these settings before deploying the password replacement.

1. In the Hicarl v2 Supabase SQL Editor, keep the existing owner hooks. For a fresh installation, run the Hicarl repository's `supabase/cloudbreakr.sql` and `supabase/cloudbreakr-login.sql` once and save the returned key privately. For both new and existing installations, finish with `supabase/member-access.sql` before deploying the updated admin page. Rerunning the login script rotates the key and replaces the membership check.
2. In the existing Google web OAuth client, add `https://cloudbreakr.hicarl.dev/api/auth/login` to authorized redirect URIs. Keep Hicarl's Supabase callback. For local development also register `http://localhost:3000/api/auth/login`. If Google is in testing mode, add invited accounts to its test audience.
3. In the Cloudbreakr Vercel project's Production environment set the following server variables. Never use a NEXT_PUBLIC_ prefix.
   - GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET from that web client
   - SUPABASE_PUBLISHABLE_KEY from hicarl v2
   - CLOUDBREAKR_ACCESS_KEY from step 1
   - DASHBOARD_SESSION_SECRET, a stable random secret of at least 32 bytes
4. Deploy on cloudbreakr.hicarl.dev. Production OAuth runs on that hostname. Old password sessions end on rollout. Sign in with the Hicarl owner email, invite a test member via the Hicarl admin page, and test revocation on a new request. Share the workspace URL manually.

Reapply `member-access.sql` before rolling out calendar ranges. Custom dates include the full last day in Malaysia time. The first Google sign-in must happen within seven days and before the range ends. Early sign-in accepts the invitation and displays the start date. Sign in again on or after that date to get a session. Forever memberships have no end date once accepted.

Only the Cloudbreakr server exchanges Google codes. The database binds a verified Google subject to each invitation and recognizes the Hicarl owner automatically. Cloudbreakr sessions do not create Supabase Auth users. The signed cookie expires after eight hours. Revocation invalidates the membership on subsequent protected requests, including after reinvitation. Members can view the dashboard. Only admins and the owner can submit manual job actions. The login page remains public. Browser notes are keyed by Google account. Older shared notes stay under their previous local storage key.
