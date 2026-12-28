"use client";

import React, { useCallback, useEffect, useState } from "react";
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
import { createSchoolExam, getSchoolExams, getSchoolResults, saveSchoolResults, setSchoolExamPublished } from "@/lib/services/school-academics";
import { calculateGrade } from "@/lib/school-utils";
import type { SchoolExam, SchoolResult } from "@/types";

function ExamManager() {
  const { user } = useAuth();
  const { school, isSchoolAdmin, activeYear, classes, subjects, enrollments, loading, error: loadError } = useSchoolAcademicData();
  const [exams, setExams] = useState<SchoolExam[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [results, setResults] = useState<SchoolResult[]>([]);
  const [marks, setMarks] = useState<Record<string, { marks: string; remarks: string }>>({});
  const [form, setForm] = useState({ classId: "", subjectId: "", name: "", examDate: "", maxMarks: "100" });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!school || !user) return;
    try {
      const data = await getSchoolExams({ schoolId: school.id, teacherId: isSchoolAdmin ? undefined : user.uid });
      setExams(data);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [school, user, isSchoolAdmin]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  const selected = exams.find((item) => item.id === selectedId) || exams[0] || null;
  const roster = enrollments.filter((item) => item.classId === selected?.classId && item.status === "ACTIVE");

  useEffect(() => {
    if (!school || !selected) return;
    getSchoolResults({ schoolId: school.id, examId: selected.id }).then((data) => {
      setResults(data);
      setMarks(Object.fromEntries(roster.map((student) => {
        const result = data.find((item) => item.studentId === student.studentId);
        return [student.studentId, { marks: result?.marks.toString() || "", remarks: result?.remarks || "" }];
      })));
    }).catch((err) => setError((err as Error).message));
  }, [school, selected, roster]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!school || !user || !activeYear) return setError("Configure an active academic year first.");
    setBusy("create");
    setError("");
    try {
      const exam = await createSchoolExam({ ...form, maxMarks: Number(form.maxMarks), schoolId: school.id, academicYearId: activeYear.id, teacherId: user.uid });
      setSelectedId(exam.id);
      setForm({ classId: form.classId, subjectId: form.subjectId, name: "", examDate: "", maxMarks: "100" });
      setSuccess("Exam created. Enter marks before publishing results.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function save() {
    if (!selected || !user || !school) return;
    setBusy("marks");
    setError("");
    try {
      const records = roster.filter((student) => marks[student.studentId]?.marks !== "").map((student) => ({
        studentId: student.studentId,
        marks: Number(marks[student.studentId].marks),
        remarks: marks[student.studentId].remarks,
      }));
      if (!records.length) throw new Error("Enter marks for at least one student.");
      await saveSchoolResults(selected, user.uid, records);
      setSuccess("Marks and grades saved as a draft until the exam is published.");
      const data = await getSchoolResults({ schoolId: school.id, examId: selected.id });
      setResults(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function publish() {
    if (!selected) return;
    setBusy("publish");
    setError("");
    try {
      if (!selected.published && !results.length) throw new Error("Save marks before publishing results.");
      await setSchoolExamPublished(selected, !selected.published);
      setSuccess(selected.published ? "Results moved back to draft." : "Results published to linked students and parents.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (loading) return <Spinner />;

  return (
    <div>
      <SchoolPageHeader title="Exams & grades" description="Create subject exams, enter roster marks with automatic grades, and explicitly publish results to families." />
      {(loadError || error) && <Alert variant="error" className="mb-4">{loadError || error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <Card title="Create exam">
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input label="Exam name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Mid-term" />
          <Select label="Class" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} options={[{ value: "", label: "Select class" }, ...classes.map((item) => ({ value: item.id, label: item.name }))]} />
          <Select label="Subject" required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} options={[{ value: "", label: "Select subject" }, ...subjects.map((item) => ({ value: item.id, label: item.name }))]} />
          <Input label="Exam date" type="date" required value={form.examDate} onChange={(e) => setForm({ ...form, examDate: e.target.value })} />
          <Input label="Maximum marks" type="number" min="1" required value={form.maxMarks} onChange={(e) => setForm({ ...form, maxMarks: e.target.value })} />
          <Button type="submit" isLoading={busy === "create"}>Create exam</Button>
        </form>
      </Card>
      <div className="mt-5 grid gap-5 xl:grid-cols-[320px_1fr]">
        <Card title="Exams">
          <div className="space-y-2">
            {exams.map((exam) => <button key={exam.id} type="button" onClick={() => setSelectedId(exam.id)} className={`w-full rounded-xl border p-3 text-left text-sm ${selected?.id === exam.id ? "border-[#DC2626]/40 bg-[#DC2626]/5" : ""}`}><div className="flex items-center justify-between gap-2"><strong>{exam.name}</strong><Badge variant={exam.published ? "success" : "warning"}>{exam.published ? "Published" : "Draft"}</Badge></div><p className="mt-1 text-xs text-slate-500">{subjects.find((item) => item.id === exam.subjectId)?.name} · {classes.find((item) => item.id === exam.classId)?.name}<br />{exam.examDate} · {exam.maxMarks} marks</p></button>)}
            {!exams.length && <p className="text-sm text-slate-500">No exams created.</p>}
          </div>
        </Card>
        <Card title={selected ? `${selected.name} · Marks entry` : "Marks entry"}>
          {selected && <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm"><span>{roster.length} students · Maximum {selected.maxMarks} marks</span><Button size="sm" variant={selected.published ? "outline" : "success"} isLoading={busy === "publish"} onClick={publish}>{selected.published ? "Unpublish results" : "Publish results"}</Button></div>
            <div className="space-y-3">
              {roster.map((student) => {
                const value = marks[student.studentId]?.marks || "";
                let grade = "—";
                if (value !== "" && Number(value) >= 0 && Number(value) <= selected.maxMarks) grade = calculateGrade(Number(value), selected.maxMarks);
                return <div key={student.id} className="grid gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_110px_70px_1fr] sm:items-center">
                  <div><strong>{student.studentName}</strong><p className="text-xs text-slate-500">Roll #{student.rollNumber}</p></div>
                  <Input aria-label={`Marks for ${student.studentName}`} type="number" min="0" max={selected.maxMarks} value={value} onChange={(e) => setMarks((current) => ({ ...current, [student.studentId]: { marks: e.target.value, remarks: current[student.studentId]?.remarks || "" } }))} />
                  <Badge variant={grade === "F" ? "danger" : "success"}>{grade}</Badge>
                  <Input aria-label={`Remarks for ${student.studentName}`} placeholder="Remarks" value={marks[student.studentId]?.remarks || ""} onChange={(e) => setMarks((current) => ({ ...current, [student.studentId]: { marks: current[student.studentId]?.marks || "", remarks: e.target.value } }))} />
                </div>;
              })}
            </div>
            {!roster.length && <p className="py-8 text-center text-sm text-slate-500">No active students are enrolled in this class.</p>}
            {roster.length > 0 && <Button className="mt-4" isLoading={busy === "marks"} onClick={save}>Save marks</Button>}
          </>}
          {!selected && <p className="text-sm text-slate-500">Create or select an exam.</p>}
        </Card>
      </div>
    </div>
  );
}

export default function SchoolExamsPage() {
  return <SchoolRoute title="Exams & Grades"><ExamManager /></SchoolRoute>;
}
