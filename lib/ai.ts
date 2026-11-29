import { z } from 'zod';

async function post(url: string, init: RequestInit, tries = 3): Promise<Response> {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { method: 'POST', ...init });
    if (res.ok || i >= tries - 1 || (res.status !== 429 && res.status < 500)) return res;
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
}

/** EMBEDDINGS (Gemini, 768-dim). Used by retrieval and ingestion only. */
export async function embed(texts: string[], task: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'): Promise<number[][]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set (needed for embeddings).');
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 50) {
    const batch = texts.slice(i, i + 50);
    const res = await post('https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents', {
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ requests: batch.map((t) => ({ model: 'models/gemini-embedding-001', content: { parts: [{ text: t }] }, taskType: task, outputDimensionality: 768 })) }),
    });
    if (!res.ok) throw new Error(`Embedding request failed (${res.status}). Check GEMINI_API_KEY / quota.`);
    const j = await res.json();
    out.push(...j.embeddings.map((e: { values: number[] }) => e.values));
  }
  return out;
}

/** GENERATION (Groq, JSON mode). Always validated with a zod schema. */
export async function chatJSON<T>(system: string, user: string, schema: z.ZodType<T>): Promise<T> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('GROQ_API_KEY is not set.');
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
  const res = await post('https://api.groq.com/openai/v1/chat/completions', {
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system + '\nRespond with a single JSON object only.' }, { role: 'user', content: user }],
    }),
  });
  if (!res.ok) throw new Error(`AI request failed (${res.status}). Try again in a moment.`);
  const j = await res.json();
  let parsed;
  try { parsed = schema.safeParse(JSON.parse(j.choices?.[0]?.message?.content ?? '')); } catch { parsed = null; }
  if (!parsed?.success) throw new Error('The AI returned an invalid response. Please try again.');
  return parsed.data;
}
