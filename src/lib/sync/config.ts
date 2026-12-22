/**
 * Cloud sync is optional: it exists only when the site was built with a Supabase
 * project URL and its public key (publishable, or the legacy "anon" key).
 * Secret keys are refused at build time (see vite.config.ts).
 */
const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY)?.trim() ?? '';

export const syncConfig = url && key ? { url, key } : null;
