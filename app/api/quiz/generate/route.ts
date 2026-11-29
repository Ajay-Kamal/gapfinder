import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiUser } from '@/lib/supabase';
import { retrieveMany } from '@/lib/rag';
import { chatJSON } from '@/lib/ai';
import { topicStats, type Ans } from '@/lib/gaps';

export const maxDuration = 60;
const Body = z.object({ subject_id: z.string().uuid(), n: z.number().int().min(3).max(12), difficulty: z.enum(['easy', 'medium', 'hard']) });
const Raw = z.object({ questions: z.array(z.unknown()) });
const Q = z.object({
  topic_id: z.string(), chunk_id: z.string(), text: z.string().min(5),
  options: z.array(z.string().min(1)).length(4), correct: z.number().int().min(0).max(3),
  explanation: z.string().min(3), notes: z.array(z.string()).optional(),
});
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

export async function POST(req: Request) {
  const { sb, user } = await apiUser();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const { subject_id, n, difficulty } = body.data;
  try {
    const { data: subject } = await sb.from('subjects').select('id').eq('id', subject_id).single();
    if (!subject) return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
    const { data: topics } = await sb.from('topics').select('id,name,exam_count').eq('subject_id', subject_id);
    if (!topics?.length) return NextResponse.json({ error: 'Upload a syllabus first so the topic map can be built.' }, { status: 422 });

    // Prioritise weak topics, then untested/moderate/strong; break ties by past-paper frequency, then randomly.
    const { data: answered } = await sb.from('questions').select('topic_id,is_correct,quiz_id,text,source_doc,source_page').eq('subject_id', subject_id).not('is_correct', 'is', null);
    const stats = topicStats((answered ?? []) as Ans[]);
    const rank = (id: string) => { const s = stats.get(id); return !s ? 1 : s.level === 'weak' ? 0 : s.level === 'moderate' ? 2 : 3; };
    const cands = topics.map((t: any) => ({ t, r: Math.random() })).sort((a: any, b: any) => rank(a.t.id) - rank(b.t.id) || b.t.exam_count - a.t.exam_count || a.r - b.r).slice(0, 14).map((x: any) => x.t);

    // RETRIEVAL
    const hits = await retrieveMany(sb, subject_id, cands.map((t: any) => t.name), 2);
    const usable = cands.map((t: any, i: number) => ({ t, hits: hits[i] })).filter((x: any) => x.hits.length).slice(0, Math.ceil(n / 2));
    if (!usable.length) return NextResponse.json({ error: 'Your uploaded study material does not contain enough information on the syllabus topics. Upload notes or a textbook chapter first.' }, { status: 422 });
    const perTopic = Math.ceil(n / usable.length);
    const chunkMap = new Map<string, any>();
    const ctx = usable.map((u: any) => `TOPIC id=${u.t.id} name="${u.t.name}"\n` + u.hits.map((h: any) => { chunkMap.set(h.id, h); return `[chunk_id=${h.id}] ${h.content.slice(0, 800)}`; }).join('\n')).join('\n\n');

    // GENERATION (sees only retrieved excerpts)
    const raw = await chatJSON(
      `You write multiple-choice questions STRICTLY from the SOURCE excerpts given. Never use outside knowledge. Each question must be answerable from one excerpt: give its chunk_id and its TOPIC id. Exactly ${n} questions (fewer only if excerpts are too thin), at most ${perTopic} per topic. Difficulty: ${difficulty} (easy=recall, medium=understanding, hard=application/comparison). Each has 4 options, one correct ("correct" = 0-3 index), "explanation" (why the correct answer is right), and "notes": 4 strings (max 15 words each) saying why each option is right or wrong. Output {"questions":[{"topic_id","chunk_id","text","options":[4],"correct","explanation","notes":[4]}]}.`,
      ctx, Raw);
    const valid = raw.questions.map((q) => Q.safeParse(q)).filter((r) => r.success).map((r: any) => r.data as z.infer<typeof Q>)
      .filter((q) => usable.some((u: any) => u.t.id === q.topic_id) && chunkMap.has(q.chunk_id));
    if (!valid.length) return NextResponse.json({ error: 'The AI did not return usable questions. Please try again.' }, { status: 502 });

    const { data: quiz, error } = await sb.from('quizzes').insert({ subject_id, difficulty, total: valid.length }).select('id').single();
    if (error || !quiz) throw new Error(error?.message ?? 'Could not create quiz');
    const rows = valid.slice(0, n).map((q) => {
      const order = shuffle([0, 1, 2, 3]);
      const h = chunkMap.get(q.chunk_id);
      return {
        quiz_id: quiz.id, subject_id, topic_id: q.topic_id, chunk_id: q.chunk_id, text: q.text,
        options: order.map((i) => ({ text: q.options[i], note: q.notes?.[i] ?? '' })), correct: order.indexOf(q.correct),
        explanation: q.explanation, source_doc: h.filename, source_page: h.page,
      };
    });
    const { error: e2 } = await sb.from('questions').insert(rows);
    if (e2) throw new Error(e2.message);
    await sb.from('quizzes').update({ total: rows.length }).eq('id', quiz.id);
    return NextResponse.json({ quiz_id: quiz.id });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
