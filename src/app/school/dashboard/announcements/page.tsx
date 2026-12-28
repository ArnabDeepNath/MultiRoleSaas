"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { SchoolRoute } from "@/components/school/SchoolRoute";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth-context";
import { useSchoolAcademicData } from "@/lib/use-school-academics";
import { getSchoolUpdatesBySchoolId, postOfficialSchoolUpdate } from "@/lib/services/provider-tools";
import type { SchoolUpdate } from "@/types";

function AnnouncementManager() {
  const { user } = useAuth();
  const { school, isSchoolAdmin, classes, loading } = useSchoolAcademicData();
  const [updates, setUpdates] = useState<SchoolUpdate[]>([]);
  const [form, setForm] = useState({ title: "", content: "", classId: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!school) return;
    try {
      setUpdates(await getSchoolUpdatesBySchoolId(school.id));
    } catch (err) {
      setError((err as Error).message);
    }
  }, [school]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!school || !user) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await postOfficialSchoolUpdate({
        schoolId: school.id,
        school: school.name,
        authorId: user.uid,
        authorName: user.displayName,
        title: form.title,
        content: form.content,
        grade: "",
        classIds: form.classId ? [form.classId] : [],
        official: isSchoolAdmin,
      });
      setForm({ title: "", content: "", classId: "" });
      setSuccess(isSchoolAdmin ? "Official school announcement published and members notified." : "Teacher update published to the school workspace.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;

  return (
    <div>
      <SchoolPageHeader title="Announcements" description="Publish school-wide or class-specific updates. Only school administrators can label a post as an official circular." />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <Card title={isSchoolAdmin ? "New official circular" : "New teacher update"}>
          <form onSubmit={publish} className="space-y-3">
            <Input label="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <Select label="Audience" value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} options={[{ value: "", label: "Entire school" }, ...classes.map((item) => ({ value: item.id, label: item.name }))]} />
            <label className="block text-sm font-medium text-slate-700">Content<textarea required rows={7} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-sm font-normal" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></label>
            <Alert variant="info">{isSchoolAdmin ? "This will be labelled as an official school communication." : "This will be labelled as a teacher-authored update, not an official circular."}</Alert>
            <Button type="submit" isLoading={busy}><Megaphone className="mr-2 h-4 w-4" /> Publish update</Button>
          </form>
        </Card>
        <div className="space-y-3">
          {updates.map((update) => <Card key={update.id} title={update.title}>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500"><Badge variant={update.official ? "success" : "slate"}>{update.official ? "Official school circular" : "Teacher update"}</Badge><span>{update.authorName} · {new Date(update.createdAt).toLocaleString()}</span></div>
            <p className="mb-3 text-xs text-slate-500">{update.classIds?.length ? update.classIds.map((id) => classes.find((item) => item.id === id)?.name || "Class").join(", ") : "All classes"}</p>
            <p className="whitespace-pre-wrap text-sm text-slate-700">{update.content}</p>
          </Card>)}
          {!updates.length && <Card><p className="py-8 text-center text-sm text-slate-500">No school announcements yet.</p></Card>}
        </div>
      </div>
    </div>
  );
}

export default function SchoolAnnouncementsPage() {
  return <SchoolRoute title="Announcements"><AnnouncementManager /></SchoolRoute>;
}
