/**
 * lib/supabase.js
 * Supabase client — uses the service role key so it bypasses RLS.
 * Only used server-side (Vercel API routes). Never expose this key to the browser.
 */
import { createClient } from '@supabase/supabase-js';

if (!process.env.SUPABASE_URL)        throw new Error('Missing SUPABASE_URL');
if (!process.env.SUPABASE_SERVICE_KEY) throw new Error('Missing SUPABASE_SERVICE_KEY');

export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,
  {
    auth: { autoRefreshToken: false, persistSession: false },
  }
);
