import { createClient } from '@supabase/supabase-js';

const url = 'https://ktfbcxitsgduytrzztkz.supabase.co';
const key = 'sb_publishable_Ls9js3N9LkiEtyr6Z8bdTw_TWHHBXwV';
const supabase = createClient(url, key);

const slug = process.argv[2];
if (!slug) {
  console.error('Usage: node scripts/inspectForm.mjs <slug>');
  process.exit(1);
}

const { data, error } = await supabase
  .from('forms')
  .select(`
    id,
    title,
    form_questions(id, question_text, question_type, score, is_required, order_index,
      question_options(id, option_label, option_value, is_correct, option_score, order_index)
    )
  `)
  .eq('slug', slug)
  .single();

if (error) {
  console.error('Error:', error);
  process.exit(1);
}

for (const question of data.form_questions.sort((a,b) => a.order_index - b.order_index)) {
  console.log(`\nQ${question.order_index + 1}: ${question.question_text}`);
  console.log(`  Type: ${question.question_type} | Score: ${question.score}`);
  if (question.question_type === 'single_choice' || question.question_type === 'multi_choice') {
    for (const option of question.question_options.sort((a,b)=>a.order_index-b.order_index)) {
      console.log(`    - ${option.option_label} | correct=${option.is_correct} | option_score=${option.option_score}`);
    }
  }
}
