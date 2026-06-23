# Tresor auth email templates

Branded HTML for the Supabase auth emails. Dark theme matching the app's "Night"
palette (near-black card, amber accent), with a logo header bar, a single clear
call-to-action button, an OTP code fallback, and a security footer.

They're table-based HTML with inline styles only, so they render consistently
across email clients (Gmail, Outlook, Apple Mail, mobile).

The header shows the real vault icon, hosted at
`https://file-vault-rho.vercel.app/email-logo.png` (the file lives at
`public/email-logo.png` and ships with the web app). If a client blocks images,
the `alt="Tresor"` text shows beside the `TRESOR` wordmark, so the header still
reads correctly.

| File | Supabase template | Suggested subject |
|------|-------------------|-------------------|
| [`confirm-signup.html`](confirm-signup.html) | **Confirm signup** | `Confirm your email for Tresor` |
| [`reset-password.html`](reset-password.html) | **Reset Password** | `Reset your Tresor password` |

## How to install

1. Supabase Dashboard → **Authentication → Emails**.
2. Pick the template (e.g. *Confirm signup*), switch the editor to the HTML/source
   view, and paste the matching file's contents.
3. Set the subject line from the table above.
4. Save, then send yourself a test from the same screen.

## Template variables

These are filled in by Supabase at send time — keep them exactly as written:

- `{{ .ConfirmationURL }}` — the action link (button target).
- `{{ .Token }}` — the 6-digit one-time code shown as a fallback.

## The logo image

The header references `https://file-vault-rho.vercel.app/email-logo.png`. That
file is generated from the brand mark (amber rounded square + white vault glyph)
and committed at `public/email-logo.png`, so deploying the web app publishes it.

To regenerate it (e.g. after a brand tweak):

```
node scripts/make-email-logo.mjs
```

> The logo only appears once `public/email-logo.png` is live on the deployed
> domain. Push/deploy the web app before sending test emails, or the header will
> fall back to the `alt="Tresor"` text.

## Required: allow the reset redirect URL

The reset link must land back on the **web app**, because email links always open
in a browser, never the desktop shell. The app sends users to
`${VITE_SITE_URL || window.location.origin}/app` (see `AuthModal.tsx`).

For that to work in production:

- Set **`VITE_SITE_URL`** to your deployed origin (e.g. `https://yourdomain.com`)
  so the desktop build's reset emails point at the web app rather than
  `tauri://localhost`.
- Add the redirect URL (e.g. `https://yourdomain.com/app`) to
  **Authentication → URL Configuration → Redirect URLs** in the Supabase
  dashboard, or the link will be rejected.

The web app handles the `PASSWORD_RECOVERY` event and shows the "set a new
password" screen automatically (see `App.tsx`).
