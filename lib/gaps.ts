export type Level = 'strong' | 'moderate' | 'weak';
export type Ans = { topic_id: string | null; is_correct: boolean | null; quiz_id: string; text: string; source_doc: string | null; source_page: number | null };
export type Stat = { attempted: number; correct: number; acc: number; level: Level; missed: Ans[] };

// Strong >= 80%, Moderate 50-79%, Weak < 50%. Pure arithmetic on submitted answers (no AI).
export const level = (acc: number): Level => (acc >= 0.8 ? 'strong' : acc >= 0.5 ? 'moderate' : 'weak');

export function topicStats(rows: Ans[]) {
  const m = new Map<string, Stat>();
  for (const r of rows) {
    if (!r.topic_id || r.is_correct === null) continue;
    const s = m.get(r.topic_id) ?? { attempted: 0, correct: 0, acc: 0, level: 'weak' as Level, missed: [] };
    s.attempted++;
    if (r.is_correct) s.correct++; else s.missed.push(r);
    m.set(r.topic_id, s);
  }
  m.forEach((s) => { s.acc = s.correct / s.attempted; s.level = level(s.acc); });
  return m;
}

export const ref = (doc?: string | null, page?: number | null) => (doc ? `${doc}, ${/\.txt$/i.test(doc) ? 'section' : 'p.'} ${page ?? '?'}` : '');

/** Split `total` minutes across topics proportionally to weight (5-min steps, min 10), dropping lowest priority if it can't fit. */
export function allocate(items: { id: string; w: number }[], total: number) {
  const list = [...items].sort((a, b) => b.w - a.w).slice(0, Math.max(1, Math.floor(total / 15)));
  const sw = list.reduce((s, i) => s + i.w, 0);
  let res = list.map((i) => ({ id: i.id, minutes: Math.max(10, Math.round((total * i.w) / sw / 5) * 5) }));
  const sum = () => res.reduce((s, r) => s + r.minutes, 0);
  while (sum() > total && res.length > 1) {
    const f = total / sum();
    res = res.map((r) => ({ ...r, minutes: Math.max(10, Math.floor((r.minutes * f) / 5) * 5) }));
    if (sum() > total) res.pop();
  }
  return res;
}
