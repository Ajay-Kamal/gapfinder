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
      <div className="card"><h3>Upload study material</h3><UploadForm subjectId={id} />
        {(docs.data ?? []).map((d: any) => (
          <p key={d.id}>{d.filename} <span className="muted">({d.kind.replace('_', ' ')})</span> <span className={`badge ${d.status}`}>{d.status}</span>{d.error && <span className="err"> {d.error}</span>}</p>
        ))}
      </div>

      <div className="card"><h3>Topic map</h3>
        {modules.size === 0 ? <p className="muted">Upload a syllabus to build the topic map.</p> :
          [...modules.entries()].map(([m, ts]) => (
            <div key={m}><b>{m}</b>
              <ul>{ts.map((t: any) => <li key={t.id}>{t.name} {t.exam_count > 0 && <span className="badge processing">in past papers ×{t.exam_count}</span>}</li>)}</ul>
            </div>
          ))}
      </div>

      <div className="card"><h3>Diagnostic quiz</h3><GenerateQuiz subjectId={id} />
        {(quizzes.data ?? []).map((q: any) => (
          <p key={q.id}><Link href={`/subjects/${id}/quiz/${q.id}`}>{new Date(q.created_at).toLocaleString()}</Link> · {q.difficulty} · {q.status === 'done' ? `${q.score}/${q.total}` : 'not submitted'}</p>
        ))}
      </div>
      <DeleteSubject id={id} />
    </div>
  );
}
