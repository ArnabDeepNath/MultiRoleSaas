"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Bus, CalendarDays, ClipboardCheck, GraduationCap, Users, Wallet } from "lucide-react";
import { SchoolRoute } from "@/components/school/SchoolRoute";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { KpiCard } from "@/components/ui/KpiCard";
import { Spinner } from "@/components/ui/Spinner";
import { useSchoolAcademicData } from "@/lib/use-school-academics";
import { useAuth } from "@/lib/auth-context";
import { getSchoolAssignments, getSchoolAttendance, getSchoolExams } from "@/lib/services/school-academics";
import { getSchoolFeeInvoices } from "@/lib/services/school-finance";
import { getSchoolTransportLinks } from "@/lib/services/school-integrations";
import { getSchoolUpdatesBySchoolId } from "@/lib/services/provider-tools";
import { attendanceSummary, outstandingFee } from "@/lib/school-utils";
import { formatINR } from "@/lib/utils";
import type { SchoolAssignment, SchoolAttendance, SchoolExam, SchoolUpdate } from "@/types";

function SchoolOverview() {
  const { user } = useAuth();
  const { school, isSchoolAdmin, classes, enrollments, assignments, loading, error: loadError } = useSchoolAcademicData();
  const [attendance, setAttendance] = useState<SchoolAttendance[]>([]);
  const [homework, setHomework] = useState<SchoolAssignment[]>([]);
  const [exams, setExams] = useState<SchoolExam[]>([]);
  const [updates, setUpdates] = useState<SchoolUpdate[]>([]);
  const [outstanding, setOutstanding] = useState(0);
  const [routes, setRoutes] = useState(0);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!school) return;
    try {
      const attendanceGroups = isSchoolAdmin
        ? [await getSchoolAttendance({ schoolId: school.id })]
        : await Promise.all(classes.map((item) => getSchoolAttendance({ schoolId: school.id, classId: item.id })));
      const [homeworkData, examData, updateData] = await Promise.all([
        getSchoolAssignments({ schoolId: school.id }),
        getSchoolExams({ schoolId: school.id, teacherId: isSchoolAdmin ? undefined : user?.uid }),
        getSchoolUpdatesBySchoolId(school.id),
      ]);
      setAttendance(attendanceGroups.flat());
      setHomework(homeworkData);
      setExams(examData);
      setUpdates(updateData);
      if (isSchoolAdmin) {
        const [invoices, transportLinks] = await Promise.all([getSchoolFeeInvoices({ schoolId: school.id }), getSchoolTransportLinks(school.id)]);
        setOutstanding(invoices.reduce((sum, invoice) => sum + outstandingFee(invoice), 0));
        setRoutes(transportLinks.filter((link) => link.status === "ACTIVE").length);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }, [school, isSchoolAdmin, classes, user]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  if (loading) return <Spinner />;
  const today = new Date().toLocaleDateString("en-CA");
  const classIds = new Set(classes.map((item) => item.id));
  const todayAttendance = attendance.filter((item) => item.date === today && classIds.has(item.classId));
  const summary = attendanceSummary(todayAttendance);
  const activeStudents = new Set(enrollments.filter((item) => item.status === "ACTIVE").map((item) => item.studentId)).size;
  const teacherCount = new Set(assignments.map((item) => item.teacherId)).size;
  const pendingHomework = homework.filter((item) => classIds.has(item.classId) && item.dueDate >= today).length;
  const upcomingExams = exams.filter((item) => classIds.has(item.classId) && item.examDate >= today).length;

  return (
    <div>
      <SchoolPageHeader
        title={school?.name || "School overview"}
        description={isSchoolAdmin ? "A live operational view of your institution and its connected education ecosystem." : "Your assigned classes, daily academics, and school communications."}
        actions={<Badge variant="success">Verified school</Badge>}
      />
      {(loadError || error) && <Alert variant="error" className="mb-4">{loadError || error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={isSchoolAdmin ? "Active students" : "Students in my classes"} value={String(activeStudents)} subtext={`${classes.length} classes`} icon={<Users className="h-5 w-5" />} iconClassName="bg-indigo-50 text-indigo-600" />
        <KpiCard label="Attendance today" value={`${summary.PRESENT + summary.LATE}/${summary.TOTAL}`} subtext={`${summary.ABSENT} absent · ${summary.EXCUSED} excused`} icon={<ClipboardCheck className="h-5 w-5" />} iconClassName="bg-emerald-50 text-emerald-600" />
        <KpiCard label="Open homework" value={String(pendingHomework)} subtext={`${upcomingExams} upcoming exams`} icon={<BookOpen className="h-5 w-5" />} iconClassName="bg-amber-50 text-amber-600" />
        {isSchoolAdmin ? <KpiCard label="Outstanding fees" value={formatINR(outstanding)} subtext={`${routes} connected routes`} icon={<Wallet className="h-5 w-5" />} iconClassName="bg-red-50 text-[#DC2626]" /> : <KpiCard label="Teacher assignments" value={String(teacherCount)} subtext="Class-subject allocations" icon={<GraduationCap className="h-5 w-5" />} iconClassName="bg-purple-50 text-purple-600" />}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_340px]">
        <Card title="Recent school communications">
          <div className="space-y-3">
            {updates.slice(0, 5).map((update) => <div key={update.id} className="rounded-xl border p-3"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{update.title}</strong><Badge variant={update.official ? "success" : "slate"}>{update.official ? "Official" : "Teacher"}</Badge></div><p className="mt-1 line-clamp-2 text-sm text-slate-600">{update.content}</p><p className="mt-1 text-xs text-slate-400">{update.authorName} · {new Date(update.createdAt).toLocaleDateString()}</p></div>)}
            {!updates.length && <p className="py-6 text-center text-sm text-slate-500">No school communications yet.</p>}
          </div>
          <Button asChild variant="outline" size="sm" className="mt-4"><Link href="/school/dashboard/announcements">View announcements</Link></Button>
        </Card>
        <Card title="Quick actions">
          <div className="space-y-2">
            <Button asChild variant="outline" className="w-full justify-start"><Link href="/school/dashboard/attendance"><ClipboardCheck className="mr-2 h-4 w-4" /> Mark attendance</Link></Button>
            <Button asChild variant="outline" className="w-full justify-start"><Link href="/school/dashboard/timetable"><CalendarDays className="mr-2 h-4 w-4" /> Manage timetable</Link></Button>
            <Button asChild variant="outline" className="w-full justify-start"><Link href="/school/dashboard/homework"><BookOpen className="mr-2 h-4 w-4" /> Homework</Link></Button>
            {isSchoolAdmin && <><Button asChild variant="outline" className="w-full justify-start"><Link href="/school/dashboard/people"><Users className="mr-2 h-4 w-4" /> People & admissions</Link></Button><Button asChild variant="outline" className="w-full justify-start"><Link href="/school/dashboard/transport"><Bus className="mr-2 h-4 w-4" /> Connected transport</Link></Button></>}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function SchoolDashboardPage() {
  return <SchoolRoute title="School Overview"><SchoolOverview /></SchoolRoute>;
}
