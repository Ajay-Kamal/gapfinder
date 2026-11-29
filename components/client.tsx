'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { browser } from '@/lib/browser';

async function api(url: string, body: any, form = false) {
  const r = await fetch(url, { method: 'POST', ...(form ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}
const Msg = ({ err, ok }: { err?: string; ok?: string }) => (err ? <p className="err">{err}</p> : ok ? <p className="ok">{ok}</p> : null);

export function SignOut() {
  const router = useRouter();
  return <button className="btn ghost" onClick={async () => { await browser().auth.signOut(); router.push('/login'); router.refresh(); }}>Sign out</button>;
}

export function NewSubject() {
  const router = useRouter();
  const [name, setName] = useState(''), [err, setErr] = useState('');
  return (
    <div>
      <div className="row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New subject, e.g. Data Mining" />
        <button className="btn" disabled={!name.trim()} onClick={async () => {
          const { data, error } = await browser().from('subjects').insert({ name: name.trim() }).select('id').single();
          if (error) setErr(error.message); else router.push(`/subjects/${data.id}`);
        }}>Create</button>
      </div>
      <Msg err={err} />
    </div>
  );
}

export function DeleteSubject({ id }: { id: string }) {
  const router = useRouter();
  return <button className="btn danger" onClick={async () => {
    if (!confirm('Delete this subject and all its data?')) return;
    const sb = browser();
    const { data: docs } = await sb.from('documents').select('storage_path').eq('subject_id', id);
    const paths = (docs ?? []).map((d: any) => d.storage_path).filter(Boolean);
    if (paths.length) await sb.storage.from('materials').remove(paths);
    await sb.from('subjects').delete().eq('id', id);
    router.push('/'); router.refresh();
  }}>Delete subject</button>;
}

export function UploadForm({ subjectId }: { subjectId: string }) {
  const router = useRouter();
  const [kind, setKind] = useState('syllabus'), [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [ok, setOk] = useState('');
  return (
    <div>
      <div className="row">
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="syllabus">Syllabus</option><option value="material">Notes / textbook</option><option value="past_paper">Past paper</option>
        </select>
        <input type="file" accept=".pdf,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button className="btn" disabled={!file || busy} onClick={async () => {
          setBusy(true); setErr(''); setOk('');
          try {
            const fd = new FormData(); fd.set('file', file!); fd.set('kind', kind); fd.set('subject_id', subjectId);
            await api('/api/upload', fd, true); setOk('Processed and ready.');
          } catch (e) { setErr((e as Error).message); }
          setBusy(false); router.refresh();
        }}>{busy ? 'Processing…' : 'Upload'}</button>
      </div>
      <p className="muted">PDF or TXT, max 5 MB. Upload the syllabus first to build the topic map.</p>
      <Msg err={err} ok={ok} />
    </div>
  );
}

export function GenerateQuiz({ subjectId }: { subjectId: string }) {
  const router = useRouter();
  const [n, setN] = useState(6), [difficulty, setD] = useState('medium'), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return (
    <div>
      <div className="row">
        <label>Questions <input type="number" min={3} max={12} value={n} onChange={(e) => setN(+e.target.value)} style={{ width: 80 }} /></label>
        <select value={difficulty} onChange={(e) => setD(e.target.value)}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
        <button className="btn" disabled={busy} onClick={async () => {
          setBusy(true); setErr('');
          try { const j = await api('/api/quiz/generate', { subject_id: subjectId, n, difficulty }); router.push(`/subjects/${subjectId}/quiz/${j.quiz_id}`); }
          catch (e) { setErr((e as Error).message); setBusy(false); }
        }}>{busy ? 'Generating…' : 'Generate quiz'}</button>
      </div>
      <Msg err={err} />
    </div>
  );
}

export function QuizRunner({ quizId, questions }: { quizId: string; questions: { id: string; text: string; options: string[] }[] }) {
  const router = useRouter();
  const [i, setI] = useState(0), [ans, setAns] = useState<Record<string, number>>({}), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const q = questions[i], last = i === questions.length - 1, answered = Object.keys(ans).length;
  return (
    <div className="card" style={{ maxWidth: 820, marginInline: 'auto' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="muted" style={{ margin: 0 }}>Question {i + 1} of {questions.length}</p>
        <span className="badge processing">{answered} answered</span>
      </div>
      <div className="bar" style={{ margin: '14px 0 20px' }}><i className="strong" style={{ width: `${((i + 1) / questions.length) * 100}%` }} /></div>
      <h2 style={{ marginBottom: 18, fontSize: 21 }}>{q.text}</h2>
      {q.options.map((o, k) => (
        <button key={k} className={`opt ${ans[q.id] === k ? 'sel' : ''}`} onClick={() => setAns({ ...ans, [q.id]: k })}>{String.fromCharCode(65 + k)}. {o}</button>
      ))}
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Previous</button>
        {!last && <button className="btn" onClick={() => setI(i + 1)}>Next</button>}
        {last && <button className="btn" disabled={busy} onClick={async () => {
          if (answered < questions.length && !confirm(`${questions.length - answered} unanswered (counted wrong). Submit anyway?`)) return;
          setBusy(true); setErr('');
          try { await api('/api/quiz/submit', { quiz_id: quizId, answers: ans }); router.refresh(); }
          catch (e) { setErr((e as Error).message); setBusy(false); }
        }}>{busy ? 'Evaluating…' : 'Submit quiz'}</button>}
      </div>
      <Msg err={err} />
    </div>
  );
}

export function PlanForm({ subjectId, days, minutes }: { subjectId: string; days: number; minutes: number }) {
  const router = useRouter();
  const [d, setD] = useState(days), [m, setM] = useState(minutes), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return (
    <div>
      <div className="row">
        <label>Days <input type="number" min={1} max={30} value={d} onChange={(e) => setD(+e.target.value)} style={{ width: 80 }} /></label>
        <label>Minutes / day <input type="number" min={15} max={600} step={15} value={m} onChange={(e) => setM(+e.target.value)} style={{ width: 90 }} /></label>
        <button className="btn" disabled={busy} onClick={async () => {
          setBusy(true); setErr('');
          try { await api('/api/plan', { subject_id: subjectId, days: d, minutes: m }); router.refresh(); } catch (e) { setErr((e as Error).message); }
          setBusy(false);
        }}>{busy ? 'Planning…' : 'Generate plan'}</button>
      </div>
      <Msg err={err} />
    </div>
  );
}

export function TaskCheck({ id, done }: { id: string; done: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(done);
  return <input type="checkbox" checked={v} onChange={async (e) => {
    setV(e.target.checked);
    await browser().from('revision_tasks').update({ done: e.target.checked }).eq('id', id);
    router.refresh();
  }} />;
}

export function ExplainBox({ subjectId }: { subjectId: string }) {
  const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [res, setRes] = useState<{ sufficient: boolean; answer: string; sources: { n: number; ref: string; snippet: string }[] } | null>(null);
  return (
    <div>
      <div className="row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Enter a topic or question, e.g. How does Apriori prune candidates?" />
        <button className="btn" disabled={busy || q.trim().length < 2} onClick={async () => {
          setBusy(true); setErr(''); setRes(null);
          try { setRes(await api('/api/explain', { subject_id: subjectId, question: q })); } catch (e) { setErr((e as Error).message); }
          setBusy(false);
        }}>{busy ? 'Searching…' : 'Explain'}</button>
      </div>
      <Msg err={err} />
      {res && (
        <div className="card" style={{ marginTop: 12 }}>
          {!res.sufficient && <span className="badge moderate">Not enough information in your material</span>}
          <p style={{ whiteSpace: 'pre-wrap' }}>{res.answer}</p>
          {res.sources.length > 0 && <><h4>Sources</h4><ol className="muted">{res.sources.map((s) => <li key={s.n}>{s.ref} — “{s.snippet}…”</li>)}</ol></>}
        </div>
      )}
    </div>
  );
}
