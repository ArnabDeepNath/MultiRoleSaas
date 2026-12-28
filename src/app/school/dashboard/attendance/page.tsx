"use client";

import React, { useEffect, useMemo, useState } from "react";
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
import { getSchoolAttendance, saveSchoolAttendance } from "@/lib/services/school-academics";
import { attendanceSummary } from "@/lib/school-utils";
import type { AttendanceStatus } from "@/types";

const statuses: AttendanceStatus[] = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];

function AttendanceManager() {
  const { user } = useAuth();
  const { school, classes, enrollments, loading, error: loadError } = useSchoolAcademicData();
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [records, setRecords] = useState<Record<string, { status: AttendanceStatus; note: string }>>({});
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const selectedClass = classId || classes[0]?.id || "";
  const roster = useMemo(() => enrollments.filter((item) => item.classId === selectedClass && item.status === "ACTIVE"), [enrollments, selectedClass]);

  useEffect(() => {
    if (!school || !selectedClass) return;
    let active = true;
    queueMicrotask(() => { if (active) setLoadingRecords(true); });
    getSchoolAttendance({ schoolId: school.id, classId: selectedClass, date }).then((existing) => {
      if (!active) return;
      const next: Record<string, { status: AttendanceStatus; note: string }> = {};
      roster.forEach((student) => {
        const record = existing.find((item) => item.studentId === student.studentId);
        next[student.studentId] = { status: record?.status || "PRESENT", note: record?.note || "" };
      });
      setRecords(next);
    }).catch((err) => { if (active) setError((err as Error).message); }).finally(() => { if (active) setLoadingRecords(false); });
    return () => { active = false; };
  }, [school, selectedClass, date, roster]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!school || !user) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await saveSchoolAttendance({
        schoolId: school.id,
        classId: selectedClass,
        date,
        markedBy: user.uid,
        records: roster.map((student) => ({ studentId: student.studentId, status: records[student.studentId]?.status || "PRESENT", note: records[student.studentId]?.note || "" })),
      });
      setSuccess(`Attendance saved for ${roster.length} students.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;
  const summary = attendanceSummary(roster.map((student) => ({ status: records[student.studentId]?.status || "PRESENT" })));

  return (
    <div>
      <SchoolPageHeader title="Attendance" description="Mark one roster per class and date. Teachers see only their assigned classes; corrections retain the last editor and timestamp." />
      {(loadError || error) && <Alert variant="error" className="mb-4">{loadError || error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <Card>
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <Select label="Class" value={selectedClass} onChange={(e) => { setClassId(e.target.value); setSuccess(""); }} options={classes.map((item) => ({ value: item.id, label: item.name }))} />
          <Input label="Attendance date" type="date" max={new Date().toLocaleDateString("en-CA")} value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600"><strong className="block text-sm text-slate-900">{roster.length} students</strong><span>{summary.PRESENT + summary.LATE} present/late · {summary.ABSENT} absent · {summary.EXCUSED} excused</span></div>
        </div>
        {!classes.length ? <Alert variant="info">No assigned classes are available. Ask the school administrator to configure your class assignment.</Alert> : loadingRecords ? <Spinner /> : (
          <form onSubmit={save}>
            <div className="space-y-3">
              {roster.map((student) => (
                <div key={student.id} className="grid gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_170px_1fr] sm:items-center">
                  <div><p className="font-medium text-slate-900">{student.studentName}</p><p className="text-xs text-slate-500">Roll #{student.rollNumber}</p></div>
                  <Select aria-label={`Attendance for ${student.studentName}`} value={records[student.studentId]?.status || "PRESENT"} onChange={(e) => setRecords((current) => ({ ...current, [student.studentId]: { status: e.target.value as AttendanceStatus, note: current[student.studentId]?.note || "" } }))} options={statuses.map((status) => ({ value: status, label: status }))} />
                  <Input aria-label={`Note for ${student.studentName}`} placeholder="Optional note" value={records[student.studentId]?.note || ""} onChange={(e) => setRecords((current) => ({ ...current, [student.studentId]: { status: current[student.studentId]?.status || "PRESENT", note: e.target.value } }))} />
                </div>
              ))}
            </div>
            {!roster.length && <p className="py-8 text-center text-sm text-slate-500">No active students are enrolled in this class.</p>}
            {roster.length > 0 && <Button type="submit" className="mt-5" isLoading={busy}>Save attendance</Button>}
          </form>
        )}
      </Card>
    </div>
  );
}

export default function SchoolAttendancePage() {
  return <SchoolRoute title="Attendance"><AttendanceManager /></SchoolRoute>;
}
