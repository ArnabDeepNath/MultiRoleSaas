import assert from "node:assert/strict";
import test from "node:test";
import {
  attendanceSummary,
  calculateGrade,
  canManageSchool,
  canTeachSchool,
  feeInvoiceStatus,
  outstandingFee,
  schoolAttendanceId,
  schoolInvoiceId,
  schoolMembershipId,
  schoolResultId,
  schoolSubmissionId,
  timetableConflicts,
  validPeriodTimes,
} from "../src/lib/school-utils.ts";
import { subscriptionAudience } from "../src/lib/feature-utils.ts";

test("school document IDs are deterministic and scoped", () => {
  assert.equal(schoolMembershipId("school1", "user1"), "school1_user1");
  assert.equal(schoolAttendanceId("school1", "class1", "2026-12-28", "student1"), "school1_class1_2026-12-28_student1");
  assert.equal(schoolSubmissionId("assignment1", "student1"), "assignment1_student1");
  assert.equal(schoolResultId("exam1", "student1"), "exam1_student1");
  assert.equal(schoolInvoiceId("fee1", "student1"), "fee1_student1");
});

test("grade calculation applies boundaries and rejects invalid marks", () => {
  assert.equal(calculateGrade(90, 100), "A+");
  assert.equal(calculateGrade(80, 100), "A");
  assert.equal(calculateGrade(70, 100), "B+");
  assert.equal(calculateGrade(60, 100), "B");
  assert.equal(calculateGrade(50, 100), "C");
  assert.equal(calculateGrade(40, 100), "D");
  assert.equal(calculateGrade(39, 100), "F");
  assert.throws(() => calculateGrade(-1, 100));
  assert.throws(() => calculateGrade(101, 100));
  assert.throws(() => calculateGrade(10, 0));
});

test("fee status handles pending, partial, paid, and overdue invoices", () => {
  const now = new Date("2026-12-28T12:00:00");
  assert.equal(feeInvoiceStatus({ amount: 1000, paidAmount: 0, dueDate: "2027-01-31" }, now), "PENDING");
  assert.equal(feeInvoiceStatus({ amount: 1000, paidAmount: 400, dueDate: "2027-01-31" }, now), "PARTIAL");
  assert.equal(feeInvoiceStatus({ amount: 1000, paidAmount: 1000, dueDate: "2026-01-31" }, now), "PAID");
  assert.equal(feeInvoiceStatus({ amount: 1000, paidAmount: 400, dueDate: "2026-01-31" }, now), "OVERDUE");
  assert.equal(outstandingFee({ amount: 1000, paidAmount: 400 }), 600);
  assert.equal(outstandingFee({ amount: 1000, paidAmount: 1200 }), 0);
});

test("attendance summary counts every state", () => {
  assert.deepEqual(attendanceSummary([
    { status: "PRESENT" }, { status: "PRESENT" }, { status: "LATE" }, { status: "ABSENT" }, { status: "EXCUSED" },
  ]), { PRESENT: 2, ABSENT: 1, LATE: 1, EXCUSED: 1, TOTAL: 5 });
});

test("timetable validation and conflicts detect class and teacher overlap only", () => {
  const periods = [
    { id: "p1", schoolId: "s1", academicYearId: "y1", classId: "c1", subjectId: "sub1", teacherId: "t1", dayOfWeek: 1, startTime: "08:00", endTime: "09:00", createdAt: 0, updatedAt: 0 },
    { id: "p2", schoolId: "s1", academicYearId: "y1", classId: "c2", subjectId: "sub1", teacherId: "t2", dayOfWeek: 1, startTime: "09:00", endTime: "10:00", createdAt: 0, updatedAt: 0 },
  ] as const;
  assert.equal(validPeriodTimes("08:00", "09:00"), true);
  assert.equal(validPeriodTimes("09:00", "08:00"), false);
  assert.equal(timetableConflicts({ classId: "c1", teacherId: "t3", dayOfWeek: 1, startTime: "08:30", endTime: "09:30" }, [...periods]).length, 1);
  assert.equal(timetableConflicts({ classId: "c2", teacherId: "t1", dayOfWeek: 1, startTime: "08:30", endTime: "09:30" }, [...periods]).length, 2);
  assert.equal(timetableConflicts({ classId: "c1", teacherId: "t1", dayOfWeek: 1, startTime: "09:00", endTime: "10:00" }, [...periods]).length, 0);
  assert.equal(timetableConflicts({ id: "p1", classId: "c1", teacherId: "t1", dayOfWeek: 1, startTime: "08:00", endTime: "09:00" }, [...periods]).length, 0);
});

test("school management and subscription audiences preserve teacher/provider distinction", () => {
  assert.equal(canManageSchool("SCHOOL_ADMIN"), true);
  assert.equal(canManageSchool("TEACHER"), false);
  assert.equal(canTeachSchool("TEACHER"), true);
  assert.equal(canTeachSchool("STUDENT"), false);
  assert.equal(subscriptionAudience({ role: "SCHOOL_ADMIN" } as never), "INSTITUTION");
  assert.equal(subscriptionAudience({ role: "SERVICE_PROVIDER", providerType: "TEACHER" } as never), "TEACHER");
});
