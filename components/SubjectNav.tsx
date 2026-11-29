import Link from 'next/link';
export default function SubjectNav({ id, name, active }: { id: string; name: string; active: string }) {
  const tabs = [['', 'Overview'], ['/gaps', 'Gap report'], ['/plan', 'Revision plan'], ['/explain', 'Explain a topic']];
  return (
    <div>
      <Link href="/" className="muted" style={{ display: 'inline-block', marginBottom: 14 }}>← Back to dashboard</Link>
      <div className="page-heading">
        <div><span className="eyebrow">Subject workspace</span><h1>{name}</h1></div>
      </div>
      <div className="tabs">{tabs.map(([p, label]) => <Link key={p} href={`/subjects/${id}${p}`} className={active === p ? 'active' : ''}>{label}</Link>)}</div>
    </div>
  );
}
