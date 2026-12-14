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

Only the Cloudbreakr server exchanges Google codes. The database binds a verified Google subject to each invitation and recognizes the Hicarl owner automatically. Cloudbreakr sessions do not create Supabase Auth users. The signed cookie expires after eight hours. Revocation invalidates the membership on subsequent protected requests, including after reinvitation. Members have read-only monitoring access, including run details and timing. Only admins and the owner can inspect worker ownership or create, stop, retry and resume manual jobs. Change roles in Hicarl under Members & access > Member details. Cloudbreakr admin access grants no Hicarl management privileges. The login page remains public.

## Personal library

Run [personal-library.sql](supabase/personal-library.sql) once in the same Supabase SQL Editor after member-access.sql and before deploying. It uses the existing server credentials and requires cloudbreakr_access with a UUID current_session parameter. Verify with separate Google accounts by saving distinct test records, reloading each and checking the recycle bin. Verify that revoking an invitation blocks further reads and writes.

Each Google subject has one encrypted Vault snapshot. Members, admins and the owner can each open only their own personal library. Keep CLOUDBREAKR_ACCESS_KEY server-only. Each save uploads a complete encrypted snapshot, subject to deployment request size limits.

### Six-digit library PIN

After Google sign-in, create and confirm a six-digit PIN. Use an unpredictable PIN and keep it safe. There is no reset or recovery. The same PIN works across devices for that account. A library encrypted with the previous password needs that password once to wrap its original encryption key under the PIN. An incorrect password leaves the original data intact. No additional SQL is required.

The browser derives separate proof and wrapping keys using PBKDF2-HMAC-SHA256 with 600,000 iterations and a fresh 16-byte salt. The PIN and unwrapped AES-256-GCM library key stay in the browser. The server receives a PIN-derived proof over HTTPS. Treat it as sensitive and keep request bodies out of logs. Vault stores a hash of the proof, wrapped key, encrypted library, write token, item factor and attempt counter. The account and encryption purpose are authenticated with the ciphertext.

Five incorrect attempts across library and item unlocks cause a 15-minute cooldown for that account. The server uses the Vault revision to serialize updates. A refresh or another device cannot clear the counter. The PIN has only a million possible values. Someone who obtains the decrypted Vault record could try guesses offline, outside this limit. Keep high-value secrets in a dedicated password manager.

Every saved credential value, including email and username, has its own encrypted payload inside the library. Reveal or copy decrypts that field. Editing can replace a hidden value without reading it. Revealed values hide after 30 seconds or when the tab is hidden. Clipboard contents are managed by the operating system. Older individually locked credentials still require their original item passphrase.

Choose **Lock library** to lock this tab immediately. Five minutes of inactivity also locks it. Unsaved work is encrypted in memory for this tab until you unlock again. Closing or reloading loses unsaved work. Use HTTPS or localhost.

### Two-account check

With the development server running on localhost port 3000, use two authorized test accounts in separate browser profiles. After sign-in, open [the local check](http://localhost:3000/notes?isolation) in each profile and unlock both libraries. Initial setup encrypts each test account’s library. The diagnostic compares fingerprints of the live library revisions and checks both directions of the API’s account guard without changing library items. Wait for **Passed** on both screens. The local file `.next/library-check.json` records only the participant count and status. Restart the development server to start a new pairing.

Open the library first in the browser containing your existing notes and URLs. Only account-specific browser records are imported into an empty vault. Imported keys are cleared after successful upload. Other devices' local entries and older shared keys are left untouched. A conflicting save requires copying unsaved edits before reload.

### Locking individual items

For a new item, choose the padlock **before typing** to pause autosave, then use **Save & lock**. For a saved item, click the padlock in its preview. Confirm your library PIN when prompted. Removing and reapplying an old item lock switches that item to PIN confirmation. Wait for Vault sync to finish before leaving.

The browser encrypts the original title, contents and history with AES-256-GCM, using PBKDF2-HMAC-SHA256 with 600,000 iterations and a fresh 16-byte salt. The nickname, labels, type, dates and organization remain visible in the library. Earlier saves, exports and clipboard copies are unaffected. This requires HTTPS or localhost and no database changes.

**Unlock** opens a read-only preview for up to two minutes. Switching tabs or items, pressing Escape or choosing **Lock now** closes it. **Remove lock** requires the PIN or original item passphrase and saves an ordinary editable Vault item. Locking protects confidentiality, not deletion or changes made by a compromised app.
