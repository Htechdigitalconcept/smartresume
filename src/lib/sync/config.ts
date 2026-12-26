/**
 * Cloud sync is optional: it exists only when the site was built with a Supabase
 * project URL and its public key (publishable, or the legacy "anon" key).
 * Secret keys are refused at build time (see vite.config.ts).
 */
const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY)?.trim() ?? '';

export const syncConfig = url && key ? { url, key } : null;

/**
 * Optional public Google OAuth Client ID (the same Web client Supabase uses server-side).
 * When set, Google sign-in runs through Google Identity Services on this site's own domain,
 * so the account picker shows the site's name/logo branding instead of the Supabase project
 * domain. A client ID is public by design — it is not a secret.
 */
export const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || null;
