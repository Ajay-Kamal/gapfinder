import { createClient } from '@supabase/supabase-js';
import ws from 'ws';
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  realtime: { transport: ws },
});
const { error } = await sb.auth.admin.createUser({ email: 'demo@gapfinder.dev', password: 'Demo@12345', email_confirm: true });
console.log(error ? `Note: ${error.message}` : 'Demo user created: demo@gapfinder.dev / Demo@12345');
