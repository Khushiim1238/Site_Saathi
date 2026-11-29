import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://tupbhcjhswcvyxgymkth.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_zRvf1rPCByBzX7vEYUD4ZQ_-dffDhy8';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
