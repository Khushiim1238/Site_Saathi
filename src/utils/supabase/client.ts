import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://yxdgwdlerkmtzulccfci.supabase.co';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_ev6csgPHH9hToyUEr3XYhg_LzMhR9ma';

export const createClient = () =>
  createBrowserClient(
    supabaseUrl,
    supabaseKey,
  );
