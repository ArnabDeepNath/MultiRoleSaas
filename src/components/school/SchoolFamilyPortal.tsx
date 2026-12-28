"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, School as SchoolIcon } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth-context";
import {
  acceptSchoolInvitation,
  getMembershipsForUser,
  getSchool,
  getSchoolByJoinCode,
  getSchoolClasses,
  getSchoolEnrollments,
  getSchoolSubjects,
  requestSchoolMembership,
} from "@/lib/services/school";
import {
  getSchoolAssignments,
  getSchoolAttendance,
  getSchoolExams,
  getSchoolResults,
  getSchoolSubmissions,
  getSchoolTimetable,
  openSchoolAttachment,
  submitSchoolAssignment,
} from "@/lib/services/school-academics";
import { getSchoolFeeInvoices, getSchoolFeePayments, recordSchoolFeePayment } from "@/lib/services/school-finance";
import { getSchoolUpdatesBySchoolId } from "@/lib/services/provider-tools";
import { attendanceSummary, outstandingFee } from "@/lib/school-utils";
import { cn, formatINR } from "@/lib/utils";
import type {
  School,
  SchoolAssignment,
  SchoolAttendance,
  SchoolClass,
  SchoolEnrollment,
  SchoolExam,
  SchoolFeeInvoice,
  SchoolFeePayment,
  SchoolMembership,
  SchoolResult,
  SchoolSubmission,
  SchoolSubject,
  SchoolTimetablePeriod,
  SchoolUpdate,
  StudentProfile,
} from "@/types";

const tabs = ["Overview", "Attendance", "Timetable", "Homework", "Results", "Fees", "Notices"] as const;
type Tab = typeof tabs[number];
const weekdays = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

interface SchoolData {
  enrollments: SchoolEnrollment[];
  classes: SchoolClass[];
  subjects: SchoolSubject[];
  attendance: SchoolAttendance[];
  timetable: SchoolTimetablePeriod[];
  assignments: SchoolAssignment[];
  submissions: SchoolSubmission[];
  exams: SchoolExam[];
  results: SchoolResult[];
  invoices: SchoolFeeInvoice[];
  payments: SchoolFeePayment[];
  updates: SchoolUpdate[];
}

const emptyData: SchoolData = {
  enrollments: [], classes: [], subjects: [], attendance: [], timetable: [], assignments: [], submissions: [],
  exams: [], results: [], invoices: [], payments: [], updates: [],
};

export function SchoolFamilyPortal({ student, isParent }: { student: StudentProfile; isParent: boolean }) {
  const { user } = useAuth();
  const [membership, setMembership] = useState<SchoolMembership | null>(null);
  const [school, setSchool] = useState<School | null>(null);
  const [data, setData] = useState<SchoolData>(emptyData);
  const [tab, setTab] = useState<Tab>("Overview");
  const [joinCode, setJoinCode] = useState("");
  const [submissionDrafts, setSubmissionDrafts] = useState<Record<string, { content: string; file?: File }>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const memberships = await getMembershipsForUser(student.uid);
      const selected = memberships.find((item) => item.schoolId === student.schoolId)
        || memberships.find((item) => item.status === "ACTIVE")
        || memberships[0]
        || null;
      setMembership(selected);
      if (!selected) {
        setSchool(null);
        setData(emptyData);
        return;
      }
      const schoolData = await getSchool(selected.schoolId);
      setSchool(schoolData);
      if (!schoolData || selected.status !== "ACTIVE" || schoolData.verificationStatus !== "VERIFIED") {
        setData(emptyData);
        return;
      }
      const [enrollments, classes, subjects, attendance, timetable, assignments, submissions, exams, results, invoices, payments, updates] = await Promise.all([
        getSchoolEnrollments({ schoolId: schoolData.id, studentId: student.uid }),
        getSchoolClasses(schoolData.id),
        getSchoolSubjects(schoolData.id),
        getSchoolAttendance({ schoolId: schoolData.id, studentId: student.uid }),
        getSchoolTimetable({ schoolId: schoolData.id }),
        getSchoolAssignments({ schoolId: schoolData.id }),
        getSchoolSubmissions({ schoolId: schoolData.id, studentId: student.uid }),
        getSchoolExams({ schoolId: schoolData.id, published: true }),
        getSchoolResults({ schoolId: schoolData.id, studentId: student.uid, published: true }),
        getSchoolFeeInvoices({ schoolId: schoolData.id, studentId: student.uid }),
        getSchoolFeePayments({ schoolId: schoolData.id, studentId: student.uid }),
        getSchoolUpdatesBySchoolId(schoolData.id),
      ]);
      const classIds = new Set(enrollments.filter((item) => item.status === "ACTIVE").map((item) => item.classId));
      setData({
        enrollments,
        classes: classes.filter((item) => classIds.has(item.id)),
        subjects,
        attendance,
        timetable: timetable.filter((item) => classIds.has(item.classId)),
        assignments: assignments.filter((item) => classIds.has(item.classId)),
        submissions,
        exams: exams.filter((item) => classIds.has(item.classId) && item.published),
        results: results.filter((item) => item.published),
        invoices,
        payments,
        updates: updates.filter((item) => !item.classIds?.length || item.classIds.some((id) => classIds.has(id))),
      });
    } catch (err) {
      setError((err as Error).message || "Unable to load school information.");
    } finally {
      setLoading(false);
    }
  }, [student]);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  const activeEnrollment = data.enrollments.find((item) => item.status === "ACTIVE") || data.enrollments[0];
  const className = useMemo(() => data.classes.find((item) => item.id === activeEnrollment?.classId)?.name || "Class not assigned", [data.classes, activeEnrollment]);
  const subjectName = useCallback((id: string) => data.subjects.find((item) => item.id === id)?.name || "Subject", [data.subjects]);
  const summary = attendanceSummary(data.attendance);
  const attendanceRate = summary.TOTAL ? Math.round(((summary.PRESENT + summary.LATE) / summary.TOTAL) * 100) : 0;
  const balance = data.invoices.reduce((sum, invoice) => sum + outstandingFee(invoice), 0);

  async function join(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;
    setBusy("join");
    setError("");
    try {
      const joinedSchool = await getSchoolByJoinCode(joinCode);
      if (!joinedSchool) throw new Error("No verified school matches this join code.");
      await requestSchoolMembership(joinedSchool, student, "STUDENT", user.uid);
      setSuccess(`Request sent to ${joinedSchool.name}. The school must approve the student link.`);
      setJoinCode("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function accept() {
    if (!school) return;
    setBusy("accept");
    setError("");
    try {
      await acceptSchoolInvitation(school.id, student.uid);
      setSuccess("School invitation accepted.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function submitHomework(assignment: SchoolAssignment) {
    if (!school) return;
    setBusy(assignment.id);
    setError("");
    try {
      const draft = submissionDrafts[assignment.id] || { content: "" };
      await submitSchoolAssignment({ schoolId: school.id, assignment, studentId: student.uid, content: draft.content, file: draft.file });
      setSuccess("Homework submitted successfully.");
      setSubmissionDrafts((current) => ({ ...current, [assignment.id]: { content: "" } }));
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function demoPayment(invoice: SchoolFeeInvoice) {
    if (!user) return;
    setBusy(invoice.id);
    setError("");
    try {
      await recordSchoolFeePayment({ invoice, amount: outstandingFee(invoice), method: "DEMO", recordedBy: user.uid, reference: "Demo only — no money charged" });
      setSuccess("Demo payment recorded. No real money was charged.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (loading) return <div className="flex min-h-[40vh] items-center justify-center"><Spinner size="lg" /></div>;

  if (!membership || !school) {
    return (
      <Card title={`Connect ${student.displayName} to a school`} description="Enter the join code supplied by a verified school. The school must approve the request before academic records become available.">
        {error && <Alert variant="error" className="mb-4">{error}</Alert>}
        {success && <Alert variant="success" className="mb-4">{success}</Alert>}
        <form onSubmit={join} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Input label="School join code" required value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} placeholder="SCH-ABC123" />
          <Button type="submit" isLoading={busy === "join"}><SchoolIcon className="mr-2 h-4 w-4" /> Request school link</Button>
        </form>
      </Card>
    );
  }

  if (membership.status !== "ACTIVE" || school.verificationStatus !== "VERIFIED") {
    return (
      <Card title={school.name}>
        {error && <Alert variant="error" className="mb-4">{error}</Alert>}
        {success && <Alert variant="success" className="mb-4">{success}</Alert>}
        {membership.status === "INVITED" ? <><p className="mb-4 text-sm text-slate-600">{isParent ? `Approve ${student.displayName}'s invitation to join this school.` : "Accept your invitation to access the school workspace."}</p><Button isLoading={busy === "accept"} onClick={accept}>Accept school invitation</Button></> : membership.status === "PENDING" ? <Alert variant="info">The school is reviewing this join request.</Alert> : <Alert variant="warning">This school link is not currently active.</Alert>}
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border bg-white p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-bold text-slate-900">{school.name}</h2><p className="text-sm text-slate-500">{student.displayName} · {className}{activeEnrollment?.rollNumber ? ` · Roll #${activeEnrollment.rollNumber}` : ""}</p></div>
          <Badge variant="success">Verified school</Badge>
        </div>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}
      <nav aria-label="My school sections" className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((item) => <button key={item} type="button" onClick={() => setTab(item)} className={cn("shrink-0 rounded-xl border px-3 py-2 text-sm font-medium", tab === item ? "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]" : "border-slate-200 bg-white text-slate-600")}>{item}</button>)}
      </nav>

      {tab === "Overview" && <div className="grid gap-4 sm:grid-cols-3">
        <Card title="Attendance"><p className="text-3xl font-bold text-emerald-600">{attendanceRate}%</p><p className="text-sm text-slate-500">{summary.PRESENT + summary.LATE} present/late of {summary.TOTAL} records</p></Card>
        <Card title="Homework"><p className="text-3xl font-bold text-slate-900">{data.assignments.length}</p><p className="text-sm text-slate-500">{data.submissions.length} submissions made</p></Card>
        <Card title="Fee balance"><p className="text-3xl font-bold text-slate-900">{formatINR(balance)}</p><p className="text-sm text-slate-500">{data.invoices.filter((item) => outstandingFee(item) > 0).length} open invoices</p></Card>
      </div>}

      {tab === "Attendance" && <Card title="Attendance history" noPadding><div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="bg-slate-50 text-left text-xs text-slate-500"><th className="p-3">Date</th><th className="p-3">Class</th><th className="p-3">Status</th><th className="p-3">Note</th></tr></thead><tbody className="divide-y">{data.attendance.map((record) => <tr key={record.id}><td className="p-3">{record.date}</td><td className="p-3">{data.classes.find((item) => item.id === record.classId)?.name || className}</td><td className="p-3"><Badge variant={record.status === "PRESENT" || record.status === "LATE" ? "success" : record.status === "ABSENT" ? "danger" : "warning"}>{record.status}</Badge></td><td className="p-3">{record.note || "—"}</td></tr>)}</tbody></table>{!data.attendance.length && <p className="p-6 text-center text-sm text-slate-500">No attendance records available.</p>}</div></Card>}

      {tab === "Timetable" && <Card title="Weekly timetable"><div className="space-y-4">{weekdays.slice(1).map((day, index) => { const periods = data.timetable.filter((item) => item.dayOfWeek === index + 1); if (!periods.length) return null; return <div key={day}><h3 className="mb-2 text-sm font-semibold">{day}</h3><div className="space-y-2">{periods.map((period) => <div key={period.id} className="rounded-xl border bg-slate-50 p-3 text-sm"><strong>{period.startTime}–{period.endTime} · {subjectName(period.subjectId)}</strong><p className="text-xs text-slate-500">{data.classes.find((item) => item.id === period.classId)?.name}{period.room ? ` · Room ${period.room}` : ""}</p></div>)}</div></div>; })}{!data.timetable.length && <p className="py-6 text-center text-sm text-slate-500">No timetable published for this class.</p>}</div></Card>}

      {tab === "Homework" && <div className="space-y-4">{data.assignments.map((assignment) => {
        const submission = data.submissions.find((item) => item.assignmentId === assignment.id);
        const draft = submissionDrafts[assignment.id] || { content: "" };
        return <Card key={assignment.id} title={assignment.title} description={`${subjectName(assignment.subjectId)} · Due ${assignment.dueDate} · ${assignment.maxPoints || "Ungraded"} points`}>
          <p className="whitespace-pre-wrap text-sm text-slate-700">{assignment.instructions}</p>
          {assignment.attachmentPath && <Button size="sm" variant="ghost" className="mt-2 px-0" onClick={() => openSchoolAttachment(assignment.attachmentPath!, assignment.attachmentName || "assignment")}><Download className="mr-2 h-4 w-4" /> {assignment.attachmentName}</Button>}
          {submission ? <div className="mt-4 rounded-xl bg-slate-50 p-3"><Badge variant={submission.status === "REVIEWED" ? "success" : "warning"}>{submission.status}</Badge><p className="mt-2 whitespace-pre-wrap text-sm">{submission.content || "Attachment-only submission"}</p>{submission.attachmentPath && <Button size="sm" variant="ghost" className="mt-2 px-0" onClick={() => openSchoolAttachment(submission.attachmentPath!, submission.attachmentName || "submission")}><Download className="mr-2 h-4 w-4" /> {submission.attachmentName}</Button>}{submission.status === "REVIEWED" && <div className="mt-2 text-sm"><strong>Score: {submission.score ?? "—"}{assignment.maxPoints ? `/${assignment.maxPoints}` : ""}</strong>{submission.feedback && <p className="mt-1 text-slate-600">Feedback: {submission.feedback}</p>}</div>}</div> : <div className="mt-4 space-y-3"><label className="block text-sm font-medium">Your response<textarea rows={3} className="mt-1 w-full rounded-xl border p-3 text-sm font-normal" value={draft.content} onChange={(event) => setSubmissionDrafts((current) => ({ ...current, [assignment.id]: { ...draft, content: event.target.value } }))} /></label><Input label="Attachment (optional)" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setSubmissionDrafts((current) => ({ ...current, [assignment.id]: { ...draft, file: event.target.files?.[0] } }))} /><Button size="sm" isLoading={busy === assignment.id} onClick={() => submitHomework(assignment)}>Submit homework{isParent ? " for child" : ""}</Button></div>}
        </Card>;
      })}{!data.assignments.length && <Card><p className="py-6 text-center text-sm text-slate-500">No homework assigned.</p></Card>}</div>}

      {tab === "Results" && <Card title="Published exam results" noPadding><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr className="bg-slate-50 text-left text-xs text-slate-500"><th className="p-3">Exam</th><th className="p-3">Subject</th><th className="p-3">Date</th><th className="p-3">Marks</th><th className="p-3">Grade</th><th className="p-3">Remarks</th></tr></thead><tbody className="divide-y">{data.results.map((result) => { const exam = data.exams.find((item) => item.id === result.examId); return <tr key={result.id}><td className="p-3">{exam?.name || "Exam"}</td><td className="p-3">{exam ? subjectName(exam.subjectId) : "Subject"}</td><td className="p-3">{exam?.examDate}</td><td className="p-3">{result.marks}/{exam?.maxMarks}</td><td className="p-3"><Badge variant={result.grade === "F" ? "danger" : "success"}>{result.grade}</Badge></td><td className="p-3">{result.remarks || "—"}</td></tr>; })}</tbody></table>{!data.results.length && <p className="p-6 text-center text-sm text-slate-500">No published results available.</p>}</div></Card>}

      {tab === "Fees" && <div className="space-y-4"><Alert variant="info">Online payment here is a demo only and charges no money. Manual receipts issued by the school remain in the payment history.</Alert>{data.invoices.map((invoice) => <Card key={invoice.id} title={invoice.title}><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-slate-500">Due {invoice.dueDate}</p><p className="mt-1 text-lg font-bold">{formatINR(outstandingFee(invoice))} <span className="text-sm font-normal text-slate-500">balance of {formatINR(invoice.amount)}</span></p><p className="text-xs text-slate-500">Paid: {formatINR(invoice.paidAmount)}</p></div><div className="flex items-center gap-2"><Badge variant={invoice.status === "PAID" ? "success" : invoice.status === "OVERDUE" ? "danger" : "warning"}>{invoice.status}</Badge>{outstandingFee(invoice) > 0 && <Button size="sm" variant="outline" isLoading={busy === invoice.id} onClick={() => demoPayment(invoice)}>Pay {formatINR(outstandingFee(invoice))} (demo)</Button>}</div></div>{data.payments.filter((payment) => payment.invoiceId === invoice.id).map((payment) => <p key={payment.id} className="mt-2 border-t pt-2 text-xs text-slate-500">Receipt {payment.id}: {formatINR(payment.amount)} · {payment.method} · {new Date(payment.paidAt).toLocaleDateString()}{payment.demo ? " · Demo" : ""}</p>)}</Card>)}{!data.invoices.length && <Card><p className="py-6 text-center text-sm text-slate-500">No fee invoices available.</p></Card>}</div>}

      {tab === "Notices" && <div className="space-y-3">{data.updates.map((update) => <Card key={update.id} title={update.title}><div className="mb-2 flex items-center gap-2"><Badge variant={update.official ? "success" : "slate"}>{update.official ? "Official circular" : "Teacher update"}</Badge><span className="text-xs text-slate-500">{update.authorName} · {new Date(update.createdAt).toLocaleDateString()}</span></div><p className="whitespace-pre-wrap text-sm text-slate-700">{update.content}</p></Card>)}{!data.updates.length && <Card><p className="py-6 text-center text-sm text-slate-500">No school notices available.</p></Card>}</div>}
    </div>
  );
}
