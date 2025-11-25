import { createClient } from '@supabase/supabase-js';

const url = 'https://ktfbcxitsgduytrzztkz.supabase.co';
const key = 'sb_publishable_Ls9js3N9LkiEtyr6Z8bdTw_TWHHBXwV';
const supabase = createClient(url, key);

const { data, error } = await supabase
  .from('forms')
  .select('id,title,slug,max_score,is_active')
  .order('created_at', { ascending: false })
  .limit(20);

if (error) {
  console.error('Error fetching forms:', error);
  process.exit(1);
}

console.table(data);
