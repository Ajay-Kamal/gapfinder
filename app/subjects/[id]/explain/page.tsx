import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/supabase';
import SubjectNav from '@/components/SubjectNav';
import { ExplainBox } from '@/components/client';

export default async function Explain({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requireUser();
  const { data: subject } = await sb.from('subjects').select('id,name').eq('id', id).single();
  if (!subject) notFound();
  return (
    <div>
      <SubjectNav id={id} name={subject.name} active="/explain" />
      <div className="card" style={{ maxWidth: 900, marginInline: 'auto' }}><span className="eyebrow">Source-grounded answers</span><h2 style={{ marginBottom: 6 }}>Explain this topic</h2>
        <p className="muted">Answers come only from your uploaded notes, with citations. If they don’t cover it, you’ll be told.</p>
        <ExplainBox subjectId={id} />
      </div>
    </div>
  );
}
