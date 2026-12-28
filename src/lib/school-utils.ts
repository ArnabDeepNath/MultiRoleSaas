import type {
  AttendanceStatus,
  SchoolAttendance,
  SchoolFeeInvoice,
  SchoolFeeInvoiceStatus,
  SchoolMemberRole,
  SchoolTimetablePeriod,
} from "@/types";

export function schoolMembershipId(schoolId: string, userId: string): string {
  return `${schoolId}_${userId}`;
}

export function schoolAttendanceId(schoolId: string, classId: string, date: string, studentId: string): string {
  return `${schoolId}_${classId}_${date}_${studentId}`;
}

export function schoolSubmissionId(assignmentId: string, studentId: string): string {
  return `${assignmentId}_${studentId}`;
}

export function schoolResultId(examId: string, studentId: string): string {
  return `${examId}_${studentId}`;
}

export function schoolInvoiceId(feeStructureId: string, studentId: string): string {
  return `${feeStructureId}_${studentId}`;
}

export function generateSchoolJoinCode(): string {
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `SCH-${random}`;
}

export function calculateGrade(marks: number, maxMarks: number): string {
  if (!Number.isFinite(marks) || !Number.isFinite(maxMarks) || maxMarks <= 0 || marks < 0 || marks > maxMarks) {
    throw new Error("Marks must be between zero and the exam maximum.");
  }
  const percentage = (marks / maxMarks) * 100;
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B+";
  if (percentage >= 60) return "B";
  if (percentage >= 50) return "C";
  if (percentage >= 40) return "D";
  return "F";
}

export function feeInvoiceStatus(
  invoice: Pick<SchoolFeeInvoice, "amount" | "paidAmount" | "dueDate">,
  today = new Date(),
): SchoolFeeInvoiceStatus {
  if (invoice.paidAmount >= invoice.amount) return "PAID";
  const due = new Date(`${invoice.dueDate}T23:59:59`);
  if (!Number.isNaN(due.getTime()) && due.getTime() < today.getTime()) return "OVERDUE";
  return invoice.paidAmount > 0 ? "PARTIAL" : "PENDING";
}

export function attendanceSummary(records: Pick<SchoolAttendance, "status">[]): Record<AttendanceStatus | "TOTAL", number> {
  const summary: Record<AttendanceStatus | "TOTAL", number> = {
    PRESENT: 0,
    ABSENT: 0,
    LATE: 0,
    EXCUSED: 0,
    TOTAL: records.length,
  };
  records.forEach((record) => { summary[record.status] += 1; });
  return summary;
}

function minutes(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return Number.NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function validPeriodTimes(startTime: string, endTime: string): boolean {
  const start = minutes(startTime);
  const end = minutes(endTime);
  return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= 24 * 60 && end > start;
}

/** Detects class and teacher double-booking using half-open period intervals. */
export function timetableConflicts(
  candidate: Pick<SchoolTimetablePeriod, "classId" | "teacherId" | "dayOfWeek" | "startTime" | "endTime"> & { id?: string },
  periods: SchoolTimetablePeriod[],
): SchoolTimetablePeriod[] {
  if (!validPeriodTimes(candidate.startTime, candidate.endTime)) return [];
  const start = minutes(candidate.startTime);
  const end = minutes(candidate.endTime);
  return periods.filter((period) => {
    if (period.id === candidate.id || period.dayOfWeek !== candidate.dayOfWeek) return false;
    if (period.classId !== candidate.classId && period.teacherId !== candidate.teacherId) return false;
    return start < minutes(period.endTime) && end > minutes(period.startTime);
  });
}

export function canManageSchool(role?: SchoolMemberRole): boolean {
  return role === "SCHOOL_ADMIN";
}

export function canTeachSchool(role?: SchoolMemberRole): boolean {
  return role === "SCHOOL_ADMIN" || role === "TEACHER";
}

export function schoolClassLabel(value: { grade: string; section: string; name?: string }): string {
  return value.name?.trim() || `${value.grade}${value.section ? ` - ${value.section}` : ""}`;
}

export function outstandingFee(invoice: Pick<SchoolFeeInvoice, "amount" | "paidAmount">): number {
  return Math.max(0, invoice.amount - invoice.paidAmount);
}
