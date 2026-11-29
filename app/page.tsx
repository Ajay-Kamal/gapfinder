import Link from 'next/link';
import { requireUser } from '@/lib/supabase';
import { topicStats, type Ans } from '@/lib/gaps';
import { NewSubject } from '@/components/client';

export default async function Dashboard() {
  const { sb } = await requireUser();
  const [subs, docs, quizzes, qs, topics, plans, tasks] = await Promise.all([
    sb.from('subjects').select('id,name').order('created_at'),
    sb.from('documents').select('id', { count: 'exact', head: true }),
    sb.from('quizzes').select('id,subject_id,score,total,completed_at').eq('status', 'done').order('completed_at', { ascending: false }),
    sb.from('questions').select('topic_id,is_correct,quiz_id,text,source_doc,source_page').not('is_correct', 'is', null),
    sb.from('topics').select('id,name,subject_id'),
    sb.from('revision_plans').select('id,subject_id,days').eq('active', true),
    sb.from('revision_tasks').select('plan_id,done'),
  ]);
  const rows = (qs.data ?? []) as Ans[];
  const overall = rows.length ? Math.round((100 * rows.filter((r) => r.is_correct).length) / rows.length) : null;
  const stats = topicStats(rows);
  const nameOf = new Map((topics.data ?? []).map((t: any) => [t.id, t.name]));
  const subName = new Map((subs.data ?? []).map((s: any) => [s.id, s.name]));
  const list = [...stats.entries()].map(([id, s]) => ({ id, name: nameOf.get(id) ?? '?', ...s }));
  const weak = list.filter((t) => t.level === 'weak').sort((a, b) => a.acc - b.acc).slice(0, 6);
  const strong = list.filter((t) => t.level === 'strong').sort((a, b) => b.acc - a.acc).slice(0, 6);

  return (
    <div>
      <h1>Dashboard</h1>
      <div className="grid">
        <div className="card stat"><b>{subs.data?.length ?? 0}</b><span className="muted">Subjects</span></div>
        <div className="card stat"><b>{docs.count ?? 0}</b><span className="muted">Study materials</span></div>
        <div className="card stat"><b>{quizzes.data?.length ?? 0}</b><span className="muted">Quizzes completed</span></div>
        <div className="card stat"><b>{overall === null ? '—' : `${overall}%`}</b><span className="muted">Overall performance</span></div>
      </div>

      <div className="card"><h3>Subjects</h3>
        {(subs.data ?? []).length === 0 && <p className="muted">No subjects yet. Create one to start.</p>}
        <ul>{(subs.data ?? []).map((s: any) => <li key={s.id}><Link href={`/subjects/${s.id}`}>{s.name}</Link></li>)}</ul>
        <NewSubject />
      </div>

      <div className="grid">
        <div className="card"><h3>Weak topics</h3>
          {weak.length === 0 ? <p className="muted">None yet. Take a quiz to find out.</p> : weak.map((t) => <p key={t.id}><span className="badge weak">{Math.round(t.acc * 100)}%</span> {t.name}</p>)}
        </div>
        <div className="card"><h3>Strong topics</h3>
          {strong.length === 0 ? <p className="muted">None yet.</p> : strong.map((t) => <p key={t.id}><span className="badge strong">{Math.round(t.acc * 100)}%</span> {t.name}</p>)}
        </div>
      </div>

      <div className="card"><h3>Recent quiz results</h3>
        {(quizzes.data ?? []).length === 0 ? <p className="muted">No completed quizzes.</p> :
          (quizzes.data ?? []).slice(0, 5).map((q: any) => (
            <p key={q.id}><Link href={`/subjects/${q.subject_id}/quiz/${q.id}`}>{subName.get(q.subject_id)}</Link> — {q.score}/{q.total} ({Math.round((100 * q.score) / Math.max(q.total, 1))}%) <span className="muted">{new Date(q.completed_at).toLocaleDateString()}</span></p>
          ))}
      </div>

      <div className="card"><h3>Current revision plans</h3>
        {(plans.data ?? []).length === 0 ? <p className="muted">No plan yet. Open a subject → Revision plan.</p> :
          (plans.data ?? []).map((p: any) => {
            const t = (tasks.data ?? []).filter((x: any) => x.plan_id === p.id), done = t.filter((x: any) => x.done).length;
            return <p key={p.id}><Link href={`/subjects/${p.subject_id}/plan`}>{subName.get(p.subject_id)}</Link> — {done}/{t.length} tasks done over {p.days} days</p>;
          })}
      </div>
    </div>
  );
}
