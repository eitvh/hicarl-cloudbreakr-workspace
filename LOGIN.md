# Invitation-only Google login

Configure these settings before deploying the password replacement.

1. In the Hicarl v2 Supabase SQL Editor, keep the existing owner hooks. Run the Hicarl repository's `supabase/cloudbreakr.sql` if the invitations table is missing. Run `supabase/cloudbreakr-login.sql` once and save the returned key privately. Rerunning the login script rotates that key.
2. In the existing Google web OAuth client, add `https://cloudbreakr.hicarl.dev/api/auth/login` to authorized redirect URIs. Keep Hicarl's Supabase callback. For local development also register `http://localhost:3000/api/auth/login`. If Google is in testing mode, add invited accounts to its test audience.
3. In the Cloudbreakr Vercel project's Production environment set the following server variables. Never use a NEXT_PUBLIC_ prefix.
   - GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET from that web client
   - SUPABASE_PUBLISHABLE_KEY from hicarl v2
   - CLOUDBREAKR_ACCESS_KEY from step 1
   - DASHBOARD_SESSION_SECRET, a stable random secret of at least 32 bytes
4. Deploy on cloudbreakr.hicarl.dev. Production OAuth runs on that hostname. Old password sessions end on rollout. Sign in with the Hicarl owner email, invite a test member via the Hicarl admin page, and test revocation on a new request. Share the workspace URL manually.

Only the Cloudbreakr server exchanges Google codes. The database binds a verified Google subject to each invitation and recognizes the Hicarl owner automatically. Cloudbreakr sessions do not create Supabase Auth users. The signed cookie expires after eight hours. Revocation invalidates the membership on subsequent protected requests, including after reinvitation. Members can view the dashboard. Only admins and the owner can submit manual job actions. The public documentation and login pages remain accessible. Browser notes are keyed by Google account. Older shared notes stay under their previous local storage key.
