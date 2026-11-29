import { NextResponse } from "next/server";
import { apiUser } from "@/lib/supabase";
import { ingest } from "@/lib/rag";

export const maxDuration = 60;
const MAX = 5 * 1024 * 1024;

export async function POST(req: Request) {
  const { sb, user } = await apiUser();
  if (!user)
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const form = await req.formData();
  const file = form.get("file"),
    kind = String(form.get("kind")),
    subjectId = String(form.get("subject_id"));
  if (!(file instanceof File))
    return NextResponse.json({ error: "No file" }, { status: 400 });
  if (!["syllabus", "material", "past_paper"].includes(kind))
    return NextResponse.json({ error: "Bad document type" }, { status: 400 });
  if (!/\.(pdf|txt)$/i.test(file.name))
    return NextResponse.json(
      { error: "Only PDF or TXT files are allowed" },
      { status: 400 },
    );
  if (file.size > MAX)
    return NextResponse.json(
      { error: "File too large (max 5 MB)" },
      { status: 400 },
    );
  const buf = Buffer.from(await file.arrayBuffer());
  if (/\.pdf$/i.test(file.name) && buf.subarray(0, 5).toString() !== "%PDF-")
    return NextResponse.json({ error: "Not a valid PDF" }, { status: 400 });

  const { data: subject } = await sb
    .from("subjects")
    .select("id")
    .eq("id", subjectId)
    .single(); // RLS ownership check
  if (!subject)
    return NextResponse.json({ error: "Subject not found" }, { status: 404 });

  const { data: doc, error } = await sb
    .from("documents")
    .insert({ subject_id: subjectId, filename: file.name, kind })
    .select("id,subject_id,filename,kind")
    .single();
  if (error || !doc)
    return NextResponse.json(
      { error: error?.message ?? "Could not save document" },
      { status: 500 },
    );
  const path = `${user.id}/${subjectId}/${doc.id}-${file.name.replace(/[^\w.\-]/g, "_")}`;
  const { error: storageError } = await sb.storage
    .from("materials")
    .upload(path, buf, {
      contentType: file.type || "application/octet-stream",
    });
  if (storageError) {
    await sb
      .from("documents")
      .update({
        status: "failed",
        error: `Storage upload failed: ${storageError.message}`,
      })
      .eq("id", doc.id);
    return NextResponse.json(
      { error: `Storage upload failed: ${storageError.message}` },
      { status: 500 },
    );
  }
  await sb.from("documents").update({ storage_path: path }).eq("id", doc.id);
  try {
    await ingest(sb, doc, buf);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
