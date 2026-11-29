import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/supabase';
import SubjectNav from '@/components/SubjectNav';
import { DeleteSubject, GenerateQuiz, UploadForm } from '@/components/client';

export default async function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requireUser();
  const { data: subject } = await sb.from('subjects').select('id,name').eq('id', id).single();
  if (!subject) notFound();
  const [docs, topics, quizzes] = await Promise.all([
    sb.from('documents').select('id,filename,kind,status,error,created_at').eq('subject_id', id).order('created_at'),
    sb.from('topics').select('id,module,name,exam_count').eq('subject_id', id).order('created_at'),
    sb.from('quizzes').select('id,difficulty,status,score,total,created_at').eq('subject_id', id).order('created_at', { ascending: false }),
  ]);
  const modules = new Map<string, any[]>();
  (topics.data ?? []).forEach((t: any) => modules.set(t.module ?? 'Topics', [...(modules.get(t.module ?? 'Topics') ?? []), t]));

  return (
    <div>
      <SubjectNav id={id} name={subject.name} active="" />
      <div className="grid two">
        <div className="card"><h3>Study materials</h3><UploadForm subjectId={id} />
          {(docs.data ?? []).length === 0 ? <p className="muted">No files uploaded yet.</p> : <div className="topic-list">
            {(docs.data ?? []).map((d: any) => (
              <div className="topic-list-item" key={d.id}>
                <div><b>{d.filename}</b><br/><span className="muted">{d.kind.replace('_', ' ')}</span></div>
                <span className={`badge ${d.status}`}>{d.status}</span>
                {d.error && <span className="err">{d.error}</span>}
              </div>
            ))}
          </div>}
        </div>

        <div className="card"><h3>Diagnostic quiz</h3>
          <p className="muted">Create a quiz from the topics in this subject.</p>
          <GenerateQuiz subjectId={id} />
          {(quizzes.data ?? []).length > 0 && <div className="topic-list" style={{ marginTop: 14 }}>
            {(quizzes.data ?? []).slice(0, 5).map((q: any) => (
              <Link key={q.id} href={`/subjects/${id}/quiz/${q.id}`} className="topic-list-item">
                <div><b>{new Date(q.created_at).toLocaleDateString()}</b><br/><span className="muted">{q.difficulty} · {q.status === 'done' ? 'Completed' : 'In progress'}</span></div>
                <span className={q.status === 'done' ? 'badge strong' : 'badge processing'}>{q.status === 'done' ? `${q.score}/${q.total}` : 'Open'}</span>
              </Link>
            ))}
          </div>}
        </div>
      </div>

      <div className="card"><h3>Topic map</h3>
        {modules.size === 0 ? <p className="muted">Upload a syllabus to build the topic map.</p> :
          [...modules.entries()].map(([m, ts]) => (
            <div key={m} style={{ marginTop: 14 }}><span className="eyebrow" style={{ marginBottom: 6 }}>{m}</span>
              <div className="topic-list">{ts.map((t: any) => (
                <div className="topic-list-item" key={t.id}><b>{t.name}</b>{t.exam_count > 0 && <span className="badge processing">past paper ×{t.exam_count}</span>}</div>
              ))}</div>
            </div>
          ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24 }}><DeleteSubject id={id} /></div>
    </div>
  );
}
