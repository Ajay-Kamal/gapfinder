import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/supabase';
import SubjectNav from '@/components/SubjectNav';
import { PlanForm, TaskCheck } from '@/components/client';

export default async function Plan({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requireUser();
  const { data: subject } = await sb.from('subjects').select('id,name').eq('id', id).single();
  if (!subject) notFound();
  const { data: plan } = await sb.from('revision_plans').select('id,days,minutes,created_at').eq('subject_id', id).eq('active', true).maybeSingle();
  const { data: tasks } = plan ? await sb.from('revision_tasks').select('*').eq('plan_id', plan.id).order('day').order('id') : { data: [] as any[] };
  const all = tasks ?? [], done = all.filter((t: any) => t.done).length;
  const byDay = new Map<number, any[]>();
  all.forEach((t: any) => byDay.set(t.day, [...(byDay.get(t.day) ?? []), t]));

  return (
    <div>
      <SubjectNav id={id} name={subject.name} active="/plan" />
      <div className="card"><h3>Your available time</h3>
        <PlanForm subjectId={id} days={plan?.days ?? 5} minutes={plan?.minutes ?? 120} />
        <p className="muted">Weak and exam-heavy topics get the most time. The plan regenerates automatically after each new quiz.</p>
      </div>
      {!plan ? <div className="card"><p className="muted">No plan yet.</p></div> : <>
        <div className="card"><b>Progress: {done}/{all.length} tasks</b><div className="bar" style={{ marginTop: 8 }}><i className="strong" style={{ width: `${all.length ? (100 * done) / all.length : 0}%` }} /></div></div>
        {[...byDay.entries()].map(([day, ts]) => (
          <div className="card" key={day}><div className="row" style={{ justifyContent: 'space-between' }}><h3>Day {day}</h3><span className="muted">{ts.filter((t: any) => t.done).length}/{ts.length} complete</span></div>
            {ts.map((t: any) => (
              <div key={t.id} className="activity-row">
                <TaskCheck id={t.id} done={t.done} />
                <div>
                  <b>{t.topic_name}</b> <span className="muted">· {t.minutes} min</span>
                  <p style={{ margin: '4px 0', whiteSpace: 'pre-wrap' }}>{t.activity}</p>
                  {t.source && <p className="muted" style={{ margin: 0 }}>Source: {t.source}</p>}
                </div>
              </div>
            ))}
          </div>
        ))}
      </>}
    </div>
  );
}
