# PRE-GAMES 2.60+ private Google sign-in

The OddsPapi fixture and quote endpoints remain private. Configure these Render environment variables on the `goalmatrix-live` service before enabling this login:

- `PREGAMES_260_GOOGLE_CLIENT_ID`: OAuth 2.0 Web application client ID.
- `PREGAMES_260_GOOGLE_CLIENT_SECRET`: OAuth client secret (Render only; never commit or paste into chat).
- `PREGAMES_260_GOOGLE_REDIRECT_URI`: `https://goalmatrix-live.onrender.com/api/pregames-260/auth/google/callback`
- `PREGAMES_260_ALLOWED_EMAIL`: the single Google account email allowed to use PRE-GAMES.
- `PREGAMES_260_SESSION_SECRET`: random secret of at least 32 characters.

In Google Cloud Console, create an OAuth Client ID of type **Web application**, add the exact redirect URI above to Authorized redirect URIs, and configure the OAuth consent screen. Keep the client secret private.

The login uses a short-lived signed OAuth state/nonce cookie and an eight-hour signed HttpOnly, Secure, SameSite=Lax session cookie. The callback validates Google's RS256 ID-token signature against Google's published JWKS, issuer, audience, expiry, nonce, verified email, and the configured single-user allowlist. No Google access token or OddsPapi key is sent to browser JavaScript.

After setting the variables, restart/redeploy the Render service. Open PRE-GAMES, choose **ΣΥΝΔΕΣΗ ΜΕ GOOGLE**, then **ΦΟΡΤΩΣΗ ΕΠΕΡΧΟΜΕΝΩΝ ΑΓΩΝΩΝ**. If the variables are not configured, login stays unavailable and the provider routes remain protected.

The existing admin-token check remains accepted as a fallback for provider GET requests. Ledger endpoints and their existing admin-token protection are unchanged. This login does not enable public alerts, change market policies, create picks, write to the database, or alter any Live alert system.
