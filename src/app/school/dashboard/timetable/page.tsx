"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { SchoolRoute } from "@/components/school/SchoolRoute";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth-context";
import { useSchoolAcademicData } from "@/lib/use-school-academics";
import { deleteSchoolTimetablePeriod, getSchoolTimetable, saveSchoolTimetablePeriod } from "@/lib/services/school-academics";
import type { SchoolTimetablePeriod, SchoolWeekday } from "@/types";

const weekdays: { value: SchoolWeekday; label: string }[] = [
  { value: 1, label: "Monday" }, { value: 2, label: "Tuesday" }, { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" }, { value: 5, label: "Friday" }, { value: 6, label: "Saturday" }, { value: 7, label: "Sunday" },
];

function TimetableManager() {
  const { user } = useAuth();
  const { school, isSchoolAdmin, activeYear, classes, subjects, allAssignments, loading, error: loadError } = useSchoolAcademicData();
  const [periods, setPeriods] = useState<SchoolTimetablePeriod[]>([]);
  const [classFilter, setClassFilter] = useState("");
  const [form, setForm] = useState({ classId: "", subjectId: "", teacherId: "", dayOfWeek: 1 as SchoolWeekday, startTime: "08:00", endTime: "08:45", room: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!school) return;
    try {
      setPeriods(await getSchoolTimetable({ schoolId: school.id }));
    } catch (err) {
      setError((err as Error).message);
    }
  }, [school]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  useEffect(() => {
    queueMicrotask(() => {
      if (!form.classId && classes[0]) setForm((current) => ({ ...current, classId: classes[0].id }));
      if (!form.teacherId && !isSchoolAdmin && user) setForm((current) => ({ ...current, teacherId: user.uid }));
    });
  }, [classes, form.classId, form.teacherId, isSchoolAdmin, user]);

  const teachers = useMemo(() => {
    const map = new Map<string, string>();
    allAssignments.forEach((assignment) => map.set(assignment.teacherId, assignment.teacherName));
    return [...map.entries()].map(([id, name]) => ({ value: id, label: name }));
  }, [allAssignments]);
  const selectedClass = classFilter || classes[0]?.id || "";
  const visible = periods.filter((period) => isSchoolAdmin ? period.classId === selectedClass : period.teacherId === user?.uid);
  const className = (id: string) => classes.find((item) => item.id === id)?.name || "Class";
  const subjectName = (id: string) => subjects.find((item) => item.id === id)?.name || "Subject";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!school || !activeYear) return setError("Configure an active academic year first.");
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await saveSchoolTimetablePeriod({ ...form, schoolId: school.id, academicYearId: activeYear.id });
      setSuccess("Timetable period saved without class or teacher conflicts.");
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
      <SchoolPageHeader title="Timetable" description="Build weekly class schedules with automatic class and teacher overlap detection." />
      {(loadError || error) && <Alert variant="error" className="mb-4">{loadError || error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <Card title="Add a period">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select label="Class" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} options={[{ value: "", label: "Select class" }, ...classes.map((item) => ({ value: item.id, label: item.name }))]} />
          <Select label="Subject" required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} options={[{ value: "", label: "Select subject" }, ...subjects.map((item) => ({ value: item.id, label: item.name }))]} />
          {isSchoolAdmin ? <Select label="Teacher" required value={form.teacherId} onChange={(e) => setForm({ ...form, teacherId: e.target.value })} options={[{ value: "", label: "Select teacher" }, ...teachers]} /> : <Input label="Teacher" value={user?.displayName || "Current teacher"} disabled />}
          <Select label="Day" value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) as SchoolWeekday })} options={weekdays.map((day) => ({ value: String(day.value), label: day.label }))} />
          <Input label="Starts" type="time" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
          <Input label="Ends" type="time" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
          <Input label="Room (optional)" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} />
          <div className="flex items-end"><Button type="submit" isLoading={busy} className="w-full">Add period</Button></div>
        </form>
      </Card>
      <Card className="mt-5" title={isSchoolAdmin ? "Class schedule" : "My weekly schedule"}>
        {isSchoolAdmin && <Select label="View class" value={selectedClass} onChange={(e) => setClassFilter(e.target.value)} options={classes.map((item) => ({ value: item.id, label: item.name }))} className="mb-4 sm:w-64" />}
        <div className="space-y-4">
          {weekdays.map((day) => {
            const dayPeriods = visible.filter((period) => period.dayOfWeek === day.value);
            if (!dayPeriods.length) return null;
            return <div key={day.value}><h3 className="mb-2 text-sm font-semibold text-slate-900">{day.label}</h3><div className="space-y-2">{dayPeriods.map((period) => (
              <div key={period.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-3 text-sm">
                <div><strong>{period.startTime}–{period.endTime} · {subjectName(period.subjectId)}</strong><p className="text-xs text-slate-500">{className(period.classId)} · {allAssignments.find((item) => item.teacherId === period.teacherId)?.teacherName || "Assigned teacher"}{period.room ? ` · Room ${period.room}` : ""}</p></div>
                <Button size="sm" variant="ghost" aria-label="Delete period" onClick={async () => { if (!window.confirm("Delete this timetable period?")) return; await deleteSchoolTimetablePeriod(period.id); await load(); }}><Trash2 className="h-4 w-4 text-red-600" /></Button>
              </div>
            ))}</div></div>;
          })}
          {!visible.length && <p className="py-8 text-center text-sm text-slate-500">No timetable periods have been added.</p>}
        </div>
      </Card>
    </div>
  );
}

export default function SchoolTimetablePage() {
  return <SchoolRoute title="Timetable"><TimetableManager /></SchoolRoute>;
}
