"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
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
import {
  createSchoolAssignment,
  getSchoolAssignments,
  getSchoolSubmissions,
  openSchoolAttachment,
  reviewSchoolSubmission,
} from "@/lib/services/school-academics";
import type { SchoolAssignment, SchoolSubmission } from "@/types";

function HomeworkManager() {
  const { user } = useAuth();
  const { school, isSchoolAdmin, classes, subjects, enrollments, loading, error: loadError } = useSchoolAcademicData();
  const [assignments, setAssignments] = useState<SchoolAssignment[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [submissions, setSubmissions] = useState<SchoolSubmission[]>([]);
  const [reviews, setReviews] = useState<Record<string, { feedback: string; score: string }>>({});
  const [form, setForm] = useState({ classId: "", subjectId: "", title: "", instructions: "", dueDate: "", maxPoints: "100" });
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!school || !user) return;
    try {
      const data = await getSchoolAssignments({ schoolId: school.id });
      setAssignments(isSchoolAdmin ? data : data.filter((item) => item.teacherId === user.uid));
    } catch (err) {
      setError((err as Error).message);
    }
  }, [school, user, isSchoolAdmin]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  const selected = assignments.find((item) => item.id === selectedId) || assignments[0] || null;
  useEffect(() => {
    if (!school || !selected) {
      queueMicrotask(() => setSubmissions([]));
      return;
    }
    getSchoolSubmissions({ schoolId: school.id, assignmentId: selected.id }).then((data) => {
      setSubmissions(data);
      setReviews(Object.fromEntries(data.map((item) => [item.id, { feedback: item.feedback || "", score: item.score?.toString() || "" }])));
    }).catch((err) => setError((err as Error).message));
  }, [school, selected]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!school || !user) return;
    setBusy("create");
    setError("");
    setSuccess("");
    try {
      const created = await createSchoolAssignment({
        schoolId: school.id,
        classId: form.classId,
        subjectId: form.subjectId,
        teacherId: user.uid,
        title: form.title,
        instructions: form.instructions,
        dueDate: form.dueDate,
        maxPoints: Number(form.maxPoints),
      }, file);
      setSelectedId(created.id);
      setForm({ classId: form.classId, subjectId: form.subjectId, title: "", instructions: "", dueDate: "", maxPoints: "100" });
      setFile(undefined);
      setSuccess("Homework published to the class.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function review(submission: SchoolSubmission) {
    if (!selected || !user) return;
    setBusy(submission.id);
    setError("");
    try {
      const draft = reviews[submission.id] || { feedback: "", score: "" };
      await reviewSchoolSubmission(submission, selected, user.uid, draft.feedback, draft.score ? Number(draft.score) : undefined);
      setSuccess("Submission review saved.");
      setSubmissions((current) => current.map((item) => item.id === submission.id ? { ...item, status: "REVIEWED", feedback: draft.feedback, score: draft.score ? Number(draft.score) : undefined } : item));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (loading) return <Spinner />;
  const className = (id: string) => classes.find((item) => item.id === id)?.name || "Class";
  const subjectName = (id: string) => subjects.find((item) => item.id === id)?.name || "Subject";

  return (
    <div>
      <SchoolPageHeader title="Homework" description="Publish class assignments with optional attachments, then review each student's response and feedback." />
      {(loadError || error) && <Alert variant="error" className="mb-4">{loadError || error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <Card title="Create homework">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <Select label="Class" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} options={[{ value: "", label: "Select class" }, ...classes.map((item) => ({ value: item.id, label: item.name }))]} />
          <Select label="Subject" required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} options={[{ value: "", label: "Select subject" }, ...subjects.map((item) => ({ value: item.id, label: item.name }))]} />
          <Input label="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Input label="Due date" type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          <Input label="Maximum points" type="number" min="1" required value={form.maxPoints} onChange={(e) => setForm({ ...form, maxPoints: e.target.value })} />
          <Input label="Attachment (PDF/JPG/PNG, max 5 MB)" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0])} />
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Instructions<textarea required rows={4} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-sm font-normal" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></label>
          <Button type="submit" isLoading={busy === "create"}>Publish homework</Button>
        </form>
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-[340px_1fr]">
        <Card title="Assignments">
          <div className="space-y-2">
            {assignments.map((assignment) => <button key={assignment.id} type="button" onClick={() => setSelectedId(assignment.id)} className={`w-full rounded-xl border p-3 text-left text-sm ${selected?.id === assignment.id ? "border-[#DC2626]/40 bg-[#DC2626]/5" : "bg-white"}`}><strong>{assignment.title}</strong><p className="mt-1 text-xs text-slate-500">{className(assignment.classId)} · {subjectName(assignment.subjectId)}<br />Due {assignment.dueDate}</p></button>)}
            {!assignments.length && <p className="text-sm text-slate-500">No homework created.</p>}
          </div>
        </Card>
        <Card title={selected ? `Submissions · ${selected.title}` : "Submissions"}>
          {selected?.attachmentPath && <Button size="sm" variant="outline" className="mb-4" onClick={() => openSchoolAttachment(selected.attachmentPath!, selected.attachmentName || "assignment")}><Download className="mr-2 h-4 w-4" /> Assignment attachment</Button>}
          <div className="space-y-3">
            {submissions.map((submission) => {
              const student = enrollments.find((item) => item.studentId === submission.studentId && item.classId === selected?.classId);
              return <div key={submission.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{student?.studentName || "Student"}</strong><p className="text-xs text-slate-500">Submitted {new Date(submission.submittedAt).toLocaleString()}</p></div><Badge variant={submission.status === "REVIEWED" ? "success" : "warning"}>{submission.status}</Badge></div>
                <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{submission.content || "Attachment-only submission"}</p>
                {submission.attachmentPath && <Button size="sm" variant="ghost" className="mt-2 px-0" onClick={() => openSchoolAttachment(submission.attachmentPath!, submission.attachmentName || "submission")}><Download className="mr-2 h-4 w-4" /> {submission.attachmentName}</Button>}
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_120px_auto]">
                  <Input label="Feedback" value={reviews[submission.id]?.feedback || ""} onChange={(e) => setReviews((current) => ({ ...current, [submission.id]: { feedback: e.target.value, score: current[submission.id]?.score || "" } }))} />
                  <Input label={`Score / ${selected?.maxPoints || "—"}`} type="number" min="0" max={selected?.maxPoints} value={reviews[submission.id]?.score || ""} onChange={(e) => setReviews((current) => ({ ...current, [submission.id]: { feedback: current[submission.id]?.feedback || "", score: e.target.value } }))} />
                  <div className="flex items-end"><Button size="sm" variant="outline" isLoading={busy === submission.id} onClick={() => review(submission)}>Save review</Button></div>
                </div>
              </div>;
            })}
            {selected && !submissions.length && <p className="py-8 text-center text-sm text-slate-500">No submissions yet.</p>}
            {!selected && <p className="text-sm text-slate-500">Create or select an assignment.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function SchoolHomeworkPage() {
  return <SchoolRoute title="Homework"><HomeworkManager /></SchoolRoute>;
}
