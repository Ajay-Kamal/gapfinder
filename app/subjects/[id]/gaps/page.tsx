import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/supabase';
import { ref, topicStats, type Ans } from '@/lib/gaps';
import SubjectNav from '@/components/SubjectNav';

export default async function Gaps({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requireUser();
  const { data: subject } = await sb.from('subjects').select('id,name').eq('id', id).single();
  if (!subject) notFound();
  const [t, qz, qs] = await Promise.all([
    sb.from('topics').select('id,name,exam_count').eq('subject_id', id),
    sb.from('quizzes').select('id').eq('subject_id', id).eq('status', 'done').order('created_at'),
    sb.from('questions').select('topic_id,is_correct,quiz_id,text,source_doc,source_page').eq('subject_id', id).not('is_correct', 'is', null),
  ]);
  const rows = (qs.data ?? []) as Ans[];
  const stats = topicStats(rows);
  const topics = (t.data ?? []) as any[];
  const tested = topics.filter((x) => stats.has(x.id)).sort((a, b) => stats.get(a.id)!.acc - stats.get(b.id)!.acc);
  const untested = topics.filter((x) => !stats.has(x.id));
  const attempts = (qz.data ?? []).slice(-6).map((q: any) => ({ id: q.id, stats: topicStats(rows.filter((r) => r.quiz_id === q.id)) }));
  const totalAns = rows.length, totalOk = rows.filter((r) => r.is_correct).length;

  return (
    <div>
      <SubjectNav id={id} name={subject.name} active="/gaps" />
      {tested.length === 0 ? <div className="card"><p className="muted">No quiz results yet. Take a diagnostic quiz from the Overview tab.</p></div> : <>
        <div className="grid two" style={{ gridTemplateColumns: '240px 1fr' }}>
          <div className="card score-ring"><div><strong>{Math.round((100 * totalOk) / totalAns)}%</strong><span>Overall accuracy</span></div></div>
          <div className="card"><span className="eyebrow">Performance summary</span><h3>{totalOk}/{totalAns} answers correct</h3><p className="muted">Across {attempts.length} attempt(s). Strong ≥ 80%, Moderate 50–79%, and Weak &lt; 50%.</p></div>
        </div>
        {tested.map((tp) => {
          const s = stats.get(tp.id)!;
          return (
            <div className="card" key={tp.id}>
              <div className="row"><b>{tp.name}</b><span className={`badge ${s.level}`}>{s.level}</span><span className="muted">{s.correct}/{s.attempted} correct · {Math.round(s.acc * 100)}%</span></div>
              <div className="bar" style={{ margin: '8px 0' }}><i className={s.level} style={{ width: `${Math.round(s.acc * 100)}%` }} /></div>
              <p>You answered {s.correct} of {s.attempted} question{s.attempted > 1 ? 's' : ''} on this topic correctly.{s.missed.length > 0 && <> Missed: {s.missed.slice(0, 2).map((m) => `“${m.text}”`).join('; ')}.</>}{tp.exam_count > 0 && ` It appears in your past papers (×${tp.exam_count}).`}</p>
              <details><summary className="muted">Supporting questions</summary>
                {rows.filter((r) => r.topic_id === tp.id).map((r, i) => <p key={i}>{r.is_correct ? '✓' : '✗'} {r.text} <span className="muted">({ref(r.source_doc, r.source_page)})</span></p>)}
              </details>
            </div>
          );
        })}
        <div className="card"><h3>Progress across attempts</h3>
          <div className="scroll"><table><thead><tr><th>Topic</th>{attempts.map((_, i) => <th key={i}>Attempt {i + 1}</th>)}</tr></thead>
            <tbody>{tested.map((tp) => <tr key={tp.id}><td>{tp.name}</td>{attempts.map((a, i) => { const s = a.stats.get(tp.id); return <td key={i}>{s ? `${Math.round(s.acc * 100)}%` : '—'}</td>; })}</tr>)}</tbody></table></div>
        </div>
      </>}
      {untested.length > 0 && <div className="card"><h3>Not tested yet</h3><p className="muted">{untested.map((x) => x.name).join(' · ')}</p></div>}
    </div>
  );
}
