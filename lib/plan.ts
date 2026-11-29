import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { chatJSON } from './ai';
import { retrieveMany } from './rag';
import { allocate, ref, topicStats, type Ans } from './gaps';

const Out = z.object({ items: z.array(z.object({ topic_id: z.string(), activity: z.string().min(5) })) });

export async function generatePlan(sb: SupabaseClient, subjectId: string, days: number, minutes: number) {
  const { data: topics } = await sb.from('topics').select('id,name,exam_count').eq('subject_id', subjectId);
  if (!topics?.length) throw new Error('Upload a syllabus first so topics exist.');
  const { data: qs } = await sb.from('questions').select('topic_id,is_correct,quiz_id,text,source_doc,source_page').eq('subject_id', subjectId).not('is_correct', 'is', null);
  const stats = topicStats((qs ?? []) as Ans[]);

  // Priority = knowledge level x exam importance. Weak > moderate > untested > strong.
  const base = { weak: 3, moderate: 2, strong: 0.5 } as const;
  const items = topics.map((t: any) => {
    const s = stats.get(t.id);
    return { id: t.id as string, w: (s ? base[s.level] : 1) * (1 + 0.25 * Math.min(t.exam_count, 8)) };
  });
  const alloc = allocate(items, days * minutes);
  const byId = new Map<string, any>(topics.map((t: any) => [t.id, t]));

  // RETRIEVAL: supporting excerpts for each scheduled topic
  const hits = await retrieveMany(sb, subjectId, alloc.map((a) => byId.get(a.id).name), 2);
  const src = new Map<string, string>();
  const ctx = alloc.map((a, i) => {
    const t = byId.get(a.id); const s = stats.get(a.id);
    src.set(a.id, [...new Set(hits[i].map((h) => ref(h.filename, h.page)))].join('; '));
    return `TOPIC id=${a.id} name="${t.name}" level=${s ? s.level : 'untested'}\nMissed questions: ${s?.missed.slice(0, 2).map((m) => m.text).join(' | ') || 'none'}\n` +
      (hits[i].length ? hits[i].map((h) => `EXCERPT (${ref(h.filename, h.page)}): ${h.content.slice(0, 500)}`).join('\n') : 'EXCERPT: (none found)');
  }).join('\n\n');

  // GENERATION: write activities using only the retrieved excerpts
  let acts = new Map<string, string>();
  try {
    const out = await chatJSON(
      'You write revision activities for a student. For each TOPIC give 2-3 concrete activities (e.g. re-read a named section, write a summary of X, redo missed questions about Y) based ONLY on its EXCERPTS and missed questions. If EXCERPT is (none found) say the uploaded material has no content on it. Output {"items":[{"topic_id":"...","activity":"..."}]}.',
      ctx, Out);
    acts = new Map(out.items.map((i) => [i.topic_id, i.activity]));
  } catch {}

  await sb.from('revision_plans').update({ active: false }).eq('subject_id', subjectId).eq('active', true);
  const { data: plan, error } = await sb.from('revision_plans').insert({ subject_id: subjectId, days, minutes }).select('id').single();
  if (error || !plan) throw new Error(error?.message ?? 'Could not save plan');

  const tasks: any[] = [];
  let day = 1, left = minutes;
  for (const a of alloc) {
    let rem = a.minutes;
    while (rem > 0) {
      if (left <= 0) { day++; left = minutes; }
      const m = Math.min(rem, left);
      tasks.push({ plan_id: plan.id, day, topic_id: a.id, topic_name: byId.get(a.id).name, minutes: m, source: src.get(a.id) || '', activity: acts.get(a.id) ?? 'Re-read the cited sections and redo any questions you missed.' });
      rem -= m; left -= m;
    }
  }
  const { error: e2 } = await sb.from('revision_tasks').insert(tasks);
  if (e2) throw new Error(e2.message);
  return plan.id as string;
}
