import { extractText, getDocumentProxy } from 'unpdf';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { chatJSON, embed } from './ai';

export const MIN_SIM = Number(process.env.RAG_MIN_SIM || 0.5);
export type Hit = { id: string; content: string; page: number; filename: string; similarity: number };

// ---------- INGESTION ----------
export async function readPages(buf: Buffer, filename: string) {
  if (/\.pdf$/i.test(filename)) {
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: false });
    return (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
  }
  const t = buf.toString('utf8');
  const pages: { page: number; text: string }[] = [];
  for (let i = 0, p = 1; i < t.length; i += 3000, p++) pages.push({ page: p, text: t.slice(i, i + 3000) });
  return pages;
}

export function chunkPages(pages: { page: number; text: string }[], size = 900) {
  const out: { page: number; content: string }[] = [];
  for (const p of pages) {
    let buf = '';
    const flush = () => { if (buf.trim().length >= 40) out.push({ page: p.page, content: buf.trim() }); buf = ''; };
    for (const part of p.text.replace(/\r/g, '').split(/\n{2,}|(?<=[.!?])\s+/)) {
      if (buf && buf.length + part.length > size) flush();
      buf += (buf ? ' ' : '') + part;
      while (buf.length > size * 1.5) { out.push({ page: p.page, content: buf.slice(0, size) }); buf = buf.slice(size); }
    }
    flush();
  }
  return out;
}

const TopicMap = z.object({ topics: z.array(z.object({ module: z.string(), name: z.string().min(2) })).min(1) });

async function buildTopicMap(sb: SupabaseClient, subjectId: string, syllabusText: string) {
  const { topics } = await chatJSON(
    'You convert a course syllabus into a topic map. Use ONLY topics that appear in the syllabus text. Each topic is a short specific unit (2-6 words), e.g. "Data Cleaning" or "Apriori Algorithm". Split long comma-separated lists into separate topics. Give 20-40 topics. Output {"topics":[{"module":"Module I: <title>","name":"<topic>"}]}.',
    syllabusText.slice(0, 12000), TopicMap);
  const { data: existing } = await sb.from('topics').select('name').eq('subject_id', subjectId);
  const have = new Set((existing ?? []).map((t: { name: string }) => t.name.toLowerCase()));
  const fresh = topics.filter((t, i) => !have.has(t.name.toLowerCase()) && topics.findIndex((x) => x.name.toLowerCase() === t.name.toLowerCase()) === i).slice(0, 45);
  if (!fresh.length) return;
  const embs = await embed(fresh.map((t) => t.name), 'RETRIEVAL_DOCUMENT');
  const { error } = await sb.from('topics').insert(fresh.map((t, i) => ({ subject_id: subjectId, module: t.module, name: t.name, embedding: JSON.stringify(embs[i]) })));
  if (error) throw new Error(error.message);
}

export async function ingest(sb: SupabaseClient, doc: { id: string; subject_id: string; filename: string; kind: string }, buf: Buffer) {
  try {
    const pages = await readPages(buf, doc.filename);
    const chunks = chunkPages(pages).slice(0, 150);
    if (!chunks.length) throw new Error('No readable text found (scanned/image-only PDFs are not supported).');
    const embs = await embed(chunks.map((c) => c.content), 'RETRIEVAL_DOCUMENT');
    for (let i = 0; i < chunks.length; i += 40) {
      const rows = chunks.slice(i, i + 40).map((c, j) => ({ subject_id: doc.subject_id, document_id: doc.id, page: c.page, content: c.content, embedding: JSON.stringify(embs[i + j]) }));
      const { error } = await sb.from('chunks').insert(rows);
      if (error) throw new Error(error.message);
    }
    if (doc.kind === 'syllabus') await buildTopicMap(sb, doc.subject_id, pages.map((p) => p.text).join('\n'));
    await sb.rpc('refresh_exam_counts', { p_subject: doc.subject_id });
    await sb.from('documents').update({ status: 'ready', error: null }).eq('id', doc.id);
  } catch (e) {
    await sb.from('documents').update({ status: 'failed', error: (e as Error).message.slice(0, 300) }).eq('id', doc.id);
    throw e;
  }
}

// ---------- RETRIEVAL (no generation happens here) ----------
export async function retrieveMany(sb: SupabaseClient, subjectId: string, queries: string[], k = 4): Promise<Hit[][]> {
  const embs = await embed(queries, 'RETRIEVAL_QUERY');
  return Promise.all(embs.map(async (e) => {
    const { data, error } = await sb.rpc('match_chunks', { p_subject: subjectId, p_embedding: JSON.stringify(e), p_count: k });
    if (error) throw new Error(error.message);
    return ((data ?? []) as Hit[]).filter((h) => h.similarity >= MIN_SIM);
  }));
}
