"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { getChildrenProfiles } from "@/lib/services/users";
import { getSchoolUpdates, getSchoolUpdatesByAuthor, postSchoolUpdate } from "@/lib/services/provider-tools";
import type { SchoolUpdate } from "@/types";

export function SchoolUpdatesPanel({ canPost = false }: { canPost?: boolean }) {
  const { user } = useAuth(); const [updates, setUpdates] = useState<SchoolUpdate[]>([]);
  const [school, setSchool] = useState(""); const [grade, setGrade] = useState(""); const [title, setTitle] = useState(""); const [content, setContent] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!user) return; (async () => { if (canPost) setUpdates(await getSchoolUpdatesByAuthor(user.uid)); else { const children = await getChildrenProfiles(user.uid); const notices = await getSchoolUpdates(children.map(c => c.school || "").filter(Boolean)); setUpdates(notices.filter(n => children.some(c => c.school === n.school && (!n.grade || c.grade === n.grade)))); } })().catch(err => setError((err as Error).message)); }, [user, canPost]);
  async function submit(e: React.FormEvent) { e.preventDefault(); if (!user) return; setBusy(true); setError(""); try { await postSchoolUpdate({ authorId: user.uid, authorName: user.displayName, school: school.trim(), grade: grade.trim(), title: title.trim(), content: content.trim() }); setUpdates(await getSchoolUpdatesByAuthor(user.uid)); setTitle(""); setContent(""); } catch (err) { setError((err as Error).message); } finally { setBusy(false); } }
  return <div className="space-y-4">{error && <Alert variant="error">{error}</Alert>}{canPost && <Card title="Add school update"><p className="mb-3 text-xs text-slate-500">Teacher-authored notices are labelled with their author; they are not presented as school-verified circulars.</p><form onSubmit={submit} className="space-y-3"><div className="grid gap-3 sm:grid-cols-2"><Input label="School (exact registered name)" required value={school} onChange={e => setSchool(e.target.value)} /><Input label="Class / Grade (blank for all)" value={grade} onChange={e => setGrade(e.target.value)} /></div><Input label="Title" required value={title} onChange={e => setTitle(e.target.value)} /><label className="block text-sm">Content<textarea required rows={3} className="mt-1 w-full rounded-xl border p-3" value={content} onChange={e => setContent(e.target.value)} /></label><Button type="submit" isLoading={busy}>Publish update</Button></form></Card>}{!updates.length && <Card>No updates available for your schools.</Card>}{updates.map(update => <Card key={update.id} title={update.title}><p className="mb-2 text-xs text-slate-500">{update.school} · {update.grade || "All classes"} · Teacher post by {update.authorName} · {new Date(update.createdAt).toLocaleDateString()}</p><p className="whitespace-pre-wrap text-sm">{update.content}</p></Card>)}</div>;
}