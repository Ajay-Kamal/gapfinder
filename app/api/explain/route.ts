import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiUser } from '@/lib/supabase';
import { retrieveMany } from '@/lib/rag';
import { chatJSON } from '@/lib/ai';
import { ref } from '@/lib/gaps';

export const maxDuration = 60;
const Body = z.object({ subject_id: z.string().uuid(), question: z.string().min(2).max(500) });
const Out = z.object({ sufficient: z.boolean(), answer: z.string().min(1) });

export async function POST(req: Request) {
  const { sb, user } = await apiUser();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'Enter a topic or question' }, { status: 400 });
  const { subject_id, question } = body.data;
  try {
    const { data: subject } = await sb.from('subjects').select('id').eq('id', subject_id).single();
    if (!subject) return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
    // RETRIEVAL
    const [hits] = await retrieveMany(sb, subject_id, [question], 5);
    if (!hits.length) return NextResponse.json({ sufficient: false, answer: 'Your uploaded material does not contain enough information to answer this. Upload notes or a chapter that covers it.', sources: [] });
    // GENERATION (only sees the retrieved sources)
    const out = await chatJSON(
      'You are a study assistant. Answer ONLY from the numbered SOURCES. Do not use outside knowledge. If the sources do not contain enough to answer, set sufficient=false and say what is missing. Otherwise structure the answer: a short definition, then key points as lines starting with "- ", then (if the sources have one) an example. Cite sources inline like [1]. Output {"sufficient":true|false,"answer":"..."}.',
      `QUESTION: ${question}\n\nSOURCES:\n` + hits.map((h, i) => `[${i + 1}] (${ref(h.filename, h.page)}) ${h.content}`).join('\n\n'), Out);
    return NextResponse.json({ ...out, sources: hits.map((h, i) => ({ n: i + 1, ref: ref(h.filename, h.page), snippet: h.content.slice(0, 160) })) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
