import { db, storage, ensureFirebaseInit } from "@/lib/firebase";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { getBlob, ref, uploadBytes } from "firebase/storage";
import type {
  AttendanceStatus,
  SchoolAssignment,
  SchoolAttendance,
  SchoolExam,
  SchoolResult,
  SchoolSubmission,
  SchoolTimetablePeriod,
} from "@/types";
import {
  calculateGrade,
  schoolAttendanceId,
  schoolResultId,
  schoolSubmissionId,
  timetableConflicts,
  validPeriodTimes,
} from "@/lib/school-utils";
import { omitUndefinedFields } from "@/lib/utils";

function ready() {
  if (!ensureFirebaseInit()) throw new Error("Firebase configuration is missing.");
}

function validateAttachment(file: File) {
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error("Upload PDF, JPG, or PNG files up to 5 MB.");
  }
}

export async function openSchoolAttachment(path: string, name: string): Promise<void> {
  ready();
  const blob = await getBlob(ref(storage, path));
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function getSchoolAttendance(filters: { schoolId: string; classId?: string; studentId?: string; date?: string }): Promise<SchoolAttendance[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.classId) constraints.push(where("classId", "==", filters.classId));
  if (filters.studentId) constraints.push(where("studentId", "==", filters.studentId));
  if (filters.date) constraints.push(where("date", "==", filters.date));
  const snap = await getDocs(query(collection(db, "schoolAttendance"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolAttendance)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function saveSchoolAttendance(input: {
  schoolId: string;
  classId: string;
  date: string;
  markedBy: string;
  records: { studentId: string; status: AttendanceStatus; note?: string }[];
}): Promise<void> {
  ready();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error("Select a valid attendance date.");
  if (!input.records.length) throw new Error("There are no students in this class.");
  const now = Date.now();
  const batch = writeBatch(db);
  input.records.forEach((record) => {
    const id = schoolAttendanceId(input.schoolId, input.classId, input.date, record.studentId);
    const target = doc(db, "schoolAttendance", id);
    batch.set(target, omitUndefinedFields({
      id,
      schoolId: input.schoolId,
      classId: input.classId,
      studentId: record.studentId,
      date: input.date,
      status: record.status,
      markedBy: input.markedBy,
      note: record.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    }), { merge: true });
  });
  await batch.commit();
}

export async function getSchoolTimetable(filters: { schoolId: string; academicYearId?: string; classId?: string; teacherId?: string }): Promise<SchoolTimetablePeriod[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.academicYearId) constraints.push(where("academicYearId", "==", filters.academicYearId));
  if (filters.classId) constraints.push(where("classId", "==", filters.classId));
  if (filters.teacherId) constraints.push(where("teacherId", "==", filters.teacherId));
  const snap = await getDocs(query(collection(db, "schoolTimetable"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolTimetablePeriod)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
}

export async function saveSchoolTimetablePeriod(
  input: Omit<SchoolTimetablePeriod, "id" | "createdAt" | "updatedAt"> & { id?: string },
): Promise<SchoolTimetablePeriod> {
  ready();
  if (!validPeriodTimes(input.startTime, input.endTime)) throw new Error("Period end time must be after its start time.");
  const periods = await getSchoolTimetable({ schoolId: input.schoolId, academicYearId: input.academicYearId });
  const conflicts = timetableConflicts(input, periods);
  if (conflicts.length) throw new Error("This period conflicts with the class or teacher's existing timetable.");
  const target = input.id ? doc(db, "schoolTimetable", input.id) : doc(collection(db, "schoolTimetable"));
  const existing = input.id ? await getDoc(target) : null;
  const now = Date.now();
  const value: SchoolTimetablePeriod = omitUndefinedFields<SchoolTimetablePeriod>({
    ...input,
    id: target.id,
    room: input.room?.trim() || undefined,
    createdAt: existing?.exists() ? (existing.data().createdAt as number) : now,
    updatedAt: now,
  });
  await writeBatch(db).set(target, value).commit();
  return value;
}

export async function deleteSchoolTimetablePeriod(id: string): Promise<void> {
  ready();
  await deleteDoc(doc(db, "schoolTimetable", id));
}

export async function getSchoolAssignments(filters: { schoolId: string; classId?: string; teacherId?: string }): Promise<SchoolAssignment[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.classId) constraints.push(where("classId", "==", filters.classId));
  if (filters.teacherId) constraints.push(where("teacherId", "==", filters.teacherId));
  const snap = await getDocs(query(collection(db, "schoolAssignments"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolAssignment)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.createdAt - a.createdAt);
}

export async function createSchoolAssignment(
  input: Omit<SchoolAssignment, "id" | "createdAt" | "updatedAt" | "attachmentName" | "attachmentPath">,
  file?: File,
): Promise<SchoolAssignment> {
  ready();
  if (!input.title.trim() || !input.instructions.trim() || !input.dueDate) throw new Error("Title, instructions, and due date are required.");
  if (input.maxPoints !== undefined && (!Number.isFinite(input.maxPoints) || input.maxPoints <= 0)) throw new Error("Maximum points must be positive.");
  const target = doc(collection(db, "schoolAssignments"));
  const now = Date.now();
  let attachmentName: string | undefined;
  let attachmentPath: string | undefined;
  if (file) {
    validateAttachment(file);
    attachmentName = file.name;
    attachmentPath = `school-documents/${input.schoolId}/assignments/${target.id}`;
    await uploadBytes(ref(storage, attachmentPath), file, { contentType: file.type });
  }
  const value: SchoolAssignment = omitUndefinedFields<SchoolAssignment>({
    ...input,
    id: target.id,
    title: input.title.trim(),
    instructions: input.instructions.trim(),
    attachmentName,
    attachmentPath,
    createdAt: now,
    updatedAt: now,
  });
  await writeBatch(db).set(target, value).commit();
  return value;
}

export async function getSchoolSubmissions(filters: { schoolId: string; assignmentId?: string; studentId?: string }): Promise<SchoolSubmission[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.assignmentId) constraints.push(where("assignmentId", "==", filters.assignmentId));
  if (filters.studentId) constraints.push(where("studentId", "==", filters.studentId));
  const snap = await getDocs(query(collection(db, "schoolSubmissions"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolSubmission)
    .sort((a, b) => b.submittedAt - a.submittedAt);
}

export async function submitSchoolAssignment(input: {
  schoolId: string;
  assignment: SchoolAssignment;
  studentId: string;
  content: string;
  file?: File;
}): Promise<SchoolSubmission> {
  ready();
  if (!input.content.trim() && !input.file) throw new Error("Enter a response or attach a file.");
  const id = schoolSubmissionId(input.assignment.id, input.studentId);
  const target = doc(db, "schoolSubmissions", id);
  const existing = await getDoc(target).catch(() => null);
  if (existing?.exists() && existing.data().status === "REVIEWED") throw new Error("A reviewed submission cannot be changed.");
  let attachmentName = existing?.data()?.attachmentName as string | undefined;
  let attachmentPath = existing?.data()?.attachmentPath as string | undefined;
  if (input.file) {
    validateAttachment(input.file);
    attachmentName = input.file.name;
    attachmentPath = `school-documents/${input.schoolId}/submissions/${id}`;
    await uploadBytes(ref(storage, attachmentPath), input.file, { contentType: input.file.type });
  }
  const now = Date.now();
  const value: SchoolSubmission = omitUndefinedFields<SchoolSubmission>({
    id,
    schoolId: input.schoolId,
    assignmentId: input.assignment.id,
    studentId: input.studentId,
    content: input.content.trim(),
    attachmentName,
    attachmentPath,
    status: "SUBMITTED",
    submittedAt: now,
  });
  await writeBatch(db).set(target, value).commit();
  return value;
}

export async function reviewSchoolSubmission(
  submission: SchoolSubmission,
  assignment: SchoolAssignment,
  reviewerId: string,
  feedback: string,
  score?: number,
): Promise<void> {
  if (score !== undefined) {
    if (!Number.isFinite(score) || score < 0 || (assignment.maxPoints !== undefined && score > assignment.maxPoints)) {
      throw new Error("Score must be within the assignment's point range.");
    }
  }
  await updateDoc(doc(db, "schoolSubmissions", submission.id), omitUndefinedFields({
    status: "REVIEWED",
    feedback: feedback.trim() || undefined,
    score,
    reviewedBy: reviewerId,
    reviewedAt: Date.now(),
  }));
}

export async function getSchoolExams(filters: { schoolId: string; classId?: string; teacherId?: string; academicYearId?: string; published?: boolean }): Promise<SchoolExam[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.classId) constraints.push(where("classId", "==", filters.classId));
  if (filters.teacherId) constraints.push(where("teacherId", "==", filters.teacherId));
  if (filters.academicYearId) constraints.push(where("academicYearId", "==", filters.academicYearId));
  if (filters.published !== undefined) constraints.push(where("published", "==", filters.published));
  const snap = await getDocs(query(collection(db, "schoolExams"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolExam)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));
}

export async function createSchoolExam(input: Omit<SchoolExam, "id" | "createdAt" | "updatedAt" | "published">): Promise<SchoolExam> {
  ready();
  if (!input.name.trim() || !input.examDate || !Number.isFinite(input.maxMarks) || input.maxMarks <= 0) {
    throw new Error("Exam name, date, and positive maximum marks are required.");
  }
  const target = doc(collection(db, "schoolExams"));
  const now = Date.now();
  const value: SchoolExam = { ...input, id: target.id, name: input.name.trim(), published: false, createdAt: now, updatedAt: now };
  await writeBatch(db).set(target, value).commit();
  return value;
}

export async function getSchoolResults(filters: { schoolId: string; examId?: string; studentId?: string; published?: boolean }): Promise<SchoolResult[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.examId) constraints.push(where("examId", "==", filters.examId));
  if (filters.studentId) constraints.push(where("studentId", "==", filters.studentId));
  if (filters.published !== undefined) constraints.push(where("published", "==", filters.published));
  const snap = await getDocs(query(collection(db, "schoolResults"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolResult);
}

export async function saveSchoolResults(
  exam: SchoolExam,
  markedBy: string,
  records: { studentId: string; marks: number; remarks?: string }[],
): Promise<void> {
  ready();
  void markedBy;
  const now = Date.now();
  const batch = writeBatch(db);
  records.forEach((record) => {
    const grade = calculateGrade(record.marks, exam.maxMarks);
    const id = schoolResultId(exam.id, record.studentId);
    batch.set(doc(db, "schoolResults", id), omitUndefinedFields({
      id,
      schoolId: exam.schoolId,
      examId: exam.id,
      studentId: record.studentId,
      marks: record.marks,
      grade,
      remarks: record.remarks?.trim() || undefined,
      published: exam.published,
      createdAt: now,
      updatedAt: now,
    }), { merge: true });
  });
  await batch.commit();
}

export async function setSchoolExamPublished(exam: SchoolExam, published: boolean): Promise<void> {
  ready();
  const results = await getSchoolResults({ schoolId: exam.schoolId, examId: exam.id });
  const batch = writeBatch(db);
  batch.update(doc(db, "schoolExams", exam.id), { published, updatedAt: Date.now() });
  results.forEach((result) => batch.update(doc(db, "schoolResults", result.id), { published, updatedAt: Date.now() }));
  await batch.commit();
}
