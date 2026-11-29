import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiUser } from '@/lib/supabase';
import { generatePlan } from '@/lib/plan';

export const maxDuration = 60;
const Body = z.object({ subject_id: z.string().uuid(), days: z.number().int().min(1).max(30), minutes: z.number().int().min(15).max(600) });

export async function POST(req: Request) {
  const { sb, user } = await apiUser();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'Days (1-30) and minutes per day (15-600) are required' }, { status: 400 });
  const { data: subject } = await sb.from('subjects').select('id').eq('id', body.data.subject_id).single();
  if (!subject) return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  try {
    await generatePlan(sb, body.data.subject_id, body.data.days, body.data.minutes);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
