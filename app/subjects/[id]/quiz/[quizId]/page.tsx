import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/supabase';
import { ref } from '@/lib/gaps';
import { QuizRunner } from '@/components/client';

export default async function QuizPage({ params }: { params: Promise<{ id: string; quizId: string }> }) {
  const { id, quizId } = await params;
  const { sb } = await requireUser();
  const { data: quiz } = await sb.from('quizzes').select('*').eq('id', quizId).single();
  if (!quiz) notFound();
  const { data: qs } = await sb.from('questions').select('*, topics(name)').eq('quiz_id', quizId).order('id');
  const questions = qs ?? [];

  if (quiz.status !== 'done') {
    // answers/explanations are NOT sent to the browser before submission
    return (
      <div><p className="muted"><Link href={`/subjects/${id}`}>← Back to subject</Link></p><div className="page-heading"><div><span className="eyebrow">Knowledge check</span><h1>Diagnostic quiz</h1></div></div>
        <QuizRunner quizId={quizId} questions={questions.map((q: any) => ({ id: q.id, text: q.text, options: q.options.map((o: any) => o.text) }))} />
      </div>
    );
  }
  return (
    <div>
      <p className="muted"><Link href={`/subjects/${id}`}>← Back to subject</Link> · <Link href={`/subjects/${id}/gaps`}>See gap report →</Link></p>
      <h1>Score: {quiz.score}/{quiz.total} ({Math.round((100 * quiz.score) / Math.max(quiz.total, 1))}%)</h1>
      {questions.map((q: any, i: number) => (
        <div className="card" key={q.id}>
          <div className="row"><b>Q{i + 1}. {q.text}</b><span className={`badge ${q.is_correct ? 'strong' : 'weak'}`}>{q.is_correct ? 'Correct' : 'Incorrect'}</span></div>
          {q.options.map((o: any, k: number) => (
            <div key={k} className={`opt ${k === q.correct ? 'right' : k === q.selected ? 'wrong' : ''}`}>
              {String.fromCharCode(65 + k)}. {o.text} {k === q.correct && '✓'} {k === q.selected && k !== q.correct && '(your answer)'}
            </div>
          ))}
          {q.selected === null && <p className="err">Not answered.</p>}
          <p><b>Explanation:</b> {q.explanation}</p>
          {!q.is_correct && q.selected !== null && q.options[q.selected]?.note && <p><b>Why your answer was wrong:</b> {q.options[q.selected].note}</p>}
          <p className="muted">Topic: {q.topics?.name ?? '—'} · Source: {ref(q.source_doc, q.source_page)}</p>
        </div>
      ))}
    </div>
  );
}
