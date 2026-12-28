"use client";

import React, { useCallback, useEffect, useState } from "react";
import { SchoolRoute } from "@/components/school/SchoolRoute";
import { SchoolAdminOnly } from "@/components/school/SchoolAdminOnly";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useSchool } from "@/lib/school-context";
import {
  createAcademicYear,
  createSchoolClass,
  createSchoolSubject,
  getAcademicYears,
  getSchoolClasses,
  getSchoolMemberships,
  getSchoolSubjects,
  setActiveAcademicYear,
  updateSchoolClass,
} from "@/lib/services/school";
import { GRADES_LIST } from "@/lib/data/geo-schools";
import type { AcademicYear, SchoolClass, SchoolMembership, SchoolSubject } from "@/types";

function AcademicSetup() {
  const { school } = useSchool();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<SchoolSubject[]>([]);
  const [teachers, setTeachers] = useState<SchoolMembership[]>([]);
  const [yearForm, setYearForm] = useState({ name: "2026-27", startDate: "2026-04-01", endDate: "2027-03-31", active: true });
  const [classForm, setClassForm] = useState({ academicYearId: "", grade: "Class 1", section: "A", classTeacherId: "" });
  const [subjectForm, setSubjectForm] = useState({ name: "", code: "" });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!school) return;
    setLoading(true);
    try {
      const [yearData, classData, subjectData, teacherData] = await Promise.all([
        getAcademicYears(school.id),
        getSchoolClasses(school.id),
        getSchoolSubjects(school.id),
        getSchoolMemberships(school.id, "TEACHER"),
      ]);
      setYears(yearData);
      setClasses(classData);
      setSubjects(subjectData);
      setTeachers(teacherData.filter((teacher) => teacher.status === "ACTIVE"));
      setClassForm((current) => ({
        ...current,
        academicYearId: current.academicYearId || yearData.find((year) => year.active)?.id || yearData[0]?.id || "",
      }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [school]);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  async function run(key: string, action: () => Promise<void>, message: string) {
    setBusy(key);
    setError("");
    setSuccess("");
    try {
      await action();
      setSuccess(message);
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
      <SchoolPageHeader title="Academic setup" description="Configure academic years, class sections, subjects, and class teachers before daily operations." />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Academic years" description="Only one year is active for new academic records.">
          <form className="mb-5 grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
            event.preventDefault();
            void run("year", async () => { await createAcademicYear(school!.id, yearForm); }, "Academic year created.");
          }}>
            <Input label="Year name" required value={yearForm.name} onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })} />
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={yearForm.active} onChange={(e) => setYearForm({ ...yearForm, active: e.target.checked })} /> Set active</label>
            <Input label="Starts" type="date" required value={yearForm.startDate} onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })} />
            <Input label="Ends" type="date" required value={yearForm.endDate} onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })} />
            <Button type="submit" isLoading={busy === "year"} className="sm:col-span-2">Add academic year</Button>
          </form>
          <div className="space-y-2">
            {years.map((year) => (
              <div key={year.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                <div><p className="font-medium">{year.name}</p><p className="text-xs text-slate-500">{year.startDate} to {year.endDate}</p></div>
                {year.active ? <Badge variant="success">Active</Badge> : <Button size="sm" variant="outline" onClick={() => run(`activate-${year.id}`, async () => { await setActiveAcademicYear(school!.id, year.id); }, `${year.name} is now active.`)}>Set active</Button>}
              </div>
            ))}
            {!years.length && <p className="text-sm text-slate-500">Create your first academic year.</p>}
          </div>
        </Card>

        <Card title="Classes & sections">
          <form className="mb-5 grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
            event.preventDefault();
            void run("class", async () => { await createSchoolClass(school!.id, classForm); }, "Class created.");
          }}>
            <Select label="Academic year" required value={classForm.academicYearId} onChange={(e) => setClassForm({ ...classForm, academicYearId: e.target.value })} options={[{ value: "", label: "Select year" }, ...years.map((year) => ({ value: year.id, label: year.name }))]} />
            <Select label="Grade" value={classForm.grade} onChange={(e) => setClassForm({ ...classForm, grade: e.target.value })} options={GRADES_LIST.map((grade) => ({ value: grade, label: grade }))} />
            <Input label="Section" value={classForm.section} onChange={(e) => setClassForm({ ...classForm, section: e.target.value })} placeholder="A" />
            <Select label="Class teacher (optional)" value={classForm.classTeacherId} onChange={(e) => setClassForm({ ...classForm, classTeacherId: e.target.value })} options={[{ value: "", label: "Not assigned" }, ...teachers.map((teacher) => ({ value: teacher.userId, label: teacher.userName }))]} />
            <Button type="submit" isLoading={busy === "class"} disabled={!years.length} className="sm:col-span-2">Add class</Button>
          </form>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {classes.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                <div><p className="font-medium">{item.name}</p><p className="text-xs text-slate-500">{years.find((year) => year.id === item.academicYearId)?.name || "Unknown year"}</p></div>
                <Select aria-label={`Class teacher for ${item.name}`} value={item.classTeacherId || ""} onChange={(e) => run(`teacher-${item.id}`, async () => { await updateSchoolClass(item.id, { classTeacherId: e.target.value || undefined }); }, "Class teacher updated.")} options={[{ value: "", label: "No class teacher" }, ...teachers.map((teacher) => ({ value: teacher.userId, label: teacher.userName }))]} className="w-48" />
              </div>
            ))}
            {!classes.length && <p className="text-sm text-slate-500">No classes configured.</p>}
          </div>
        </Card>

        <Card title="Subjects" className="xl:col-span-2">
          <form className="mb-5 grid gap-3 sm:grid-cols-[1fr_180px_auto]" onSubmit={(event) => {
            event.preventDefault();
            void run("subject", async () => { await createSchoolSubject(school!.id, subjectForm.name, subjectForm.code); setSubjectForm({ name: "", code: "" }); }, "Subject created.");
          }}>
            <Input label="Subject name" required value={subjectForm.name} onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })} placeholder="Mathematics" />
            <Input label="Code" required value={subjectForm.code} onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })} placeholder="MATH" />
            <div className="flex items-end"><Button type="submit" isLoading={busy === "subject"}>Add subject</Button></div>
          </form>
          <div className="flex flex-wrap gap-2">
            {subjects.map((subject) => <span key={subject.id} className="rounded-xl border bg-slate-50 px-3 py-2 text-sm"><strong>{subject.name}</strong> <span className="text-xs text-slate-500">{subject.code}</span></span>)}
            {!subjects.length && <p className="text-sm text-slate-500">No subjects configured.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function AcademicSetupPage() {
  return <SchoolRoute title="Academic Setup"><SchoolAdminOnly><AcademicSetup /></SchoolAdminOnly></SchoolRoute>;
}
