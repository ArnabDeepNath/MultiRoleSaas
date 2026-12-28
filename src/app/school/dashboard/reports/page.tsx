"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { SchoolRoute } from "@/components/school/SchoolRoute";
import { SchoolAdminOnly } from "@/components/school/SchoolAdminOnly";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { KpiCard } from "@/components/ui/KpiCard";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useSchoolAcademicData } from "@/lib/use-school-academics";
import { getSchoolAttendance, getSchoolExams, getSchoolResults } from "@/lib/services/school-academics";
import { getSchoolFeeInvoices } from "@/lib/services/school-finance";
import { attendanceSummary, outstandingFee } from "@/lib/school-utils";
import { formatINR } from "@/lib/utils";
import type { SchoolAttendance, SchoolExam, SchoolFeeInvoice, SchoolResult } from "@/types";
import { ClipboardCheck, GraduationCap, Wallet } from "lucide-react";

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function SchoolReports() {
  const { school, classes, enrollments, loading } = useSchoolAcademicData();
  const [classId, setClassId] = useState("ALL");
  const [attendance, setAttendance] = useState<SchoolAttendance[]>([]);
  const [exams, setExams] = useState<SchoolExam[]>([]);
  const [results, setResults] = useState<SchoolResult[]>([]);
  const [invoices, setInvoices] = useState<SchoolFeeInvoice[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!school) return;
    try {
      const [attendanceData, examData, resultData, invoiceData] = await Promise.all([
        getSchoolAttendance({ schoolId: school.id }),
        getSchoolExams({ schoolId: school.id }),
        getSchoolResults({ schoolId: school.id }),
        getSchoolFeeInvoices({ schoolId: school.id }),
      ]);
      setAttendance(attendanceData);
      setExams(examData);
      setResults(resultData);
      setInvoices(invoiceData);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [school]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  if (loading) return <Spinner />;
  const classIds = classId === "ALL" ? new Set(classes.map((item) => item.id)) : new Set([classId]);
  const visibleAttendance = attendance.filter((item) => classIds.has(item.classId));
  const visibleExams = exams.filter((item) => classIds.has(item.classId));
  const examIds = new Set(visibleExams.map((item) => item.id));
  const visibleResults = results.filter((item) => examIds.has(item.examId));
  const visibleInvoices = invoices.filter((item) => classIds.has(item.classId));
  const summary = attendanceSummary(visibleAttendance);
  const attendanceRate = summary.TOTAL ? Math.round(((summary.PRESENT + summary.LATE) / summary.TOTAL) * 100) : 0;
  const average = visibleResults.length ? Math.round(visibleResults.reduce((sum, result) => {
    const exam = visibleExams.find((item) => item.id === result.examId);
    return sum + (exam ? (result.marks / exam.maxMarks) * 100 : 0);
  }, 0) / visibleResults.length) : 0;
  const outstanding = visibleInvoices.reduce((sum, invoice) => sum + outstandingFee(invoice), 0);
  const studentName = (id: string) => enrollments.find((item) => item.studentId === id)?.studentName || id;
  const className = (id: string) => classes.find((item) => item.id === id)?.name || id;

  return (
    <div>
      <SchoolPageHeader title="School reports" description="Attendance, academic performance, and fee collection calculated from current ERP records." actions={<Select aria-label="Report class" value={classId} onChange={(e) => setClassId(e.target.value)} options={[{ value: "ALL", label: "All classes" }, ...classes.map((item) => ({ value: item.id, label: item.name }))]} className="w-52" />} />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Attendance rate" value={`${attendanceRate}%`} subtext={`${summary.TOTAL} attendance records`} icon={<ClipboardCheck className="h-5 w-5" />} iconClassName="bg-emerald-50 text-emerald-600" />
        <KpiCard label="Average exam score" value={`${average}%`} subtext={`${visibleResults.length} published/draft results`} icon={<GraduationCap className="h-5 w-5" />} iconClassName="bg-indigo-50 text-indigo-600" />
        <KpiCard label="Outstanding fees" value={formatINR(outstanding)} subtext={`${visibleInvoices.filter((item) => outstandingFee(item) > 0).length} open invoices`} icon={<Wallet className="h-5 w-5" />} iconClassName="bg-amber-50 text-amber-600" />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Attendance export" description="Student-level records for the selected class scope."><Button variant="outline" onClick={() => downloadCsv("school-attendance.csv", [["Date", "Class", "Student", "Status", "Note"], ...visibleAttendance.map((item) => [item.date, className(item.classId), studentName(item.studentId), item.status, item.note || ""])])}><Download className="mr-2 h-4 w-4" /> Export attendance</Button></Card>
        <Card title="Results export" description="Includes exam, marks, grade, and publication state."><Button variant="outline" onClick={() => downloadCsv("school-results.csv", [["Exam", "Student", "Marks", "Maximum", "Grade", "Published"], ...visibleResults.map((result) => { const exam = visibleExams.find((item) => item.id === result.examId); return [exam?.name || "Exam", studentName(result.studentId), result.marks, exam?.maxMarks || "", result.grade, result.published ? "Yes" : "No"]; })])}><Download className="mr-2 h-4 w-4" /> Export results</Button></Card>
        <Card title="Fee export" description="Invoice balances and current computed statuses."><Button variant="outline" onClick={() => downloadCsv("school-fees.csv", [["Student", "Class", "Fee", "Due", "Amount", "Paid", "Balance", "Status"], ...visibleInvoices.map((invoice) => [studentName(invoice.studentId), className(invoice.classId), invoice.title, invoice.dueDate, invoice.amount, invoice.paidAmount, outstandingFee(invoice), invoice.status])])}><Download className="mr-2 h-4 w-4" /> Export fees</Button></Card>
      </div>
    </div>
  );
}

export default function SchoolReportsPage() {
  return <SchoolRoute title="School Reports"><SchoolAdminOnly><SchoolReports /></SchoolAdminOnly></SchoolRoute>;
}
