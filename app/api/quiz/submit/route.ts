import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiUser } from '@/lib/supabase';
import { generatePlan } from '@/lib/plan';

export const maxDuration = 60;
const Body = z.object({ quiz_id: z.string().uuid(), answers: z.record(z.string(), z.number().int().min(0).max(3)) });

export async function POST(req: Request) {
  const { sb, user } = await apiUser();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const { quiz_id, answers } = body.data;
  const { data: quiz } = await sb.from('quizzes').select('id,subject_id,status').eq('id', quiz_id).single(); // RLS ownership
  if (!quiz) return NextResponse.json({ error: 'Quiz not found' }, { status: 404 });
  if (quiz.status === 'done') return NextResponse.json({ ok: true });
  const { data: qs } = await sb.from('questions').select('id,correct').eq('quiz_id', quiz_id);

  // EVALUATION: deterministic comparison with the stored correct answer
  let score = 0;
  await Promise.all((qs ?? []).map((q: any) => {
    const sel = answers[q.id] ?? null, ok = sel === q.correct;
    if (ok) score++;
    return sb.from('questions').update({ selected: sel, is_correct: ok }).eq('id', q.id);
  }));
  await sb.from('quizzes').update({ status: 'done', score, total: qs?.length ?? 0, completed_at: new Date().toISOString() }).eq('id', quiz_id);

  // Keep an existing revision plan in sync with the latest performance
  const { data: plan } = await sb.from('revision_plans').select('days,minutes').eq('subject_id', quiz.subject_id).eq('active', true).maybeSingle();
  if (plan) { try { await generatePlan(sb, quiz.subject_id, plan.days, plan.minutes); } catch {} }
  return NextResponse.json({ ok: true, score });
}
