import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://dbiyltlybzxzqdzoedmh.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_v_qn6sAEmRGbGKpGaQ9dUQ_EVqSG8nG';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  realtime: {
    params: {
      eventsPerSecond: 20,
    },
  },
});
