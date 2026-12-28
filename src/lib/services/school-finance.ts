import { db, ensureFirebaseInit } from "@/lib/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import type { SchoolFeeInvoice, SchoolFeePayment, SchoolFeeStructure } from "@/types";
import { feeInvoiceStatus, outstandingFee, schoolInvoiceId } from "@/lib/school-utils";
import { getSchoolEnrollments } from "@/lib/services/school";
import { omitUndefinedFields } from "@/lib/utils";

function ready() {
  if (!ensureFirebaseInit()) throw new Error("Firebase configuration is missing.");
}

export async function getSchoolFeeStructures(schoolId: string, academicYearId?: string): Promise<SchoolFeeStructure[]> {
  ready();
  const constraints = [where("schoolId", "==", schoolId)];
  if (academicYearId) constraints.push(where("academicYearId", "==", academicYearId));
  const snap = await getDocs(query(collection(db, "schoolFeeStructures"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolFeeStructure)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export async function createSchoolFeeStructure(
  input: Omit<SchoolFeeStructure, "id" | "active" | "createdAt" | "updatedAt">,
): Promise<SchoolFeeStructure> {
  ready();
  if (!input.name.trim() || !Number.isFinite(input.amount) || input.amount <= 0 || !input.dueDate) {
    throw new Error("Fee name, positive amount, and due date are required.");
  }
  const target = doc(collection(db, "schoolFeeStructures"));
  const now = Date.now();
  const value: SchoolFeeStructure = {
    ...input,
    id: target.id,
    name: input.name.trim(),
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  await writeBatch(db).set(target, value).commit();
  return value;
}

export async function issueSchoolFeeInvoices(structure: SchoolFeeStructure): Promise<number> {
  ready();
  const [enrollments, existing] = await Promise.all([
    getSchoolEnrollments({ schoolId: structure.schoolId, classId: structure.classId, academicYearId: structure.academicYearId }),
    getDocs(query(collection(db, "schoolFeeInvoices"), where("feeStructureId", "==", structure.id))),
  ]);
  const alreadyIssued = new Set(existing.docs.map((item) => item.data().studentId as string));
  const students = enrollments.filter((enrollment) => enrollment.status === "ACTIVE" && !alreadyIssued.has(enrollment.studentId));
  const now = Date.now();
  for (let offset = 0; offset < students.length; offset += 400) {
    const batch = writeBatch(db);
    students.slice(offset, offset + 400).forEach((enrollment) => {
      const id = schoolInvoiceId(structure.id, enrollment.studentId);
      const invoice: SchoolFeeInvoice = {
        id,
        schoolId: structure.schoolId,
        studentId: enrollment.studentId,
        classId: structure.classId,
        feeStructureId: structure.id,
        title: structure.name,
        amount: structure.amount,
        paidAmount: 0,
        dueDate: structure.dueDate,
        status: feeInvoiceStatus({ amount: structure.amount, paidAmount: 0, dueDate: structure.dueDate }),
        issuedAt: now,
        updatedAt: now,
      };
      batch.set(doc(db, "schoolFeeInvoices", id), invoice);
    });
    await batch.commit();
  }
  return students.length;
}

export async function getSchoolFeeInvoices(filters: { schoolId: string; studentId?: string; classId?: string }): Promise<SchoolFeeInvoice[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.studentId) constraints.push(where("studentId", "==", filters.studentId));
  if (filters.classId) constraints.push(where("classId", "==", filters.classId));
  const snap = await getDocs(query(collection(db, "schoolFeeInvoices"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolFeeInvoice)
    .map((invoice) => ({ ...invoice, status: feeInvoiceStatus(invoice) }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export async function getSchoolFeePayments(filters: { schoolId: string; invoiceId?: string; studentId?: string }): Promise<SchoolFeePayment[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.invoiceId) constraints.push(where("invoiceId", "==", filters.invoiceId));
  if (filters.studentId) constraints.push(where("studentId", "==", filters.studentId));
  const snap = await getDocs(query(collection(db, "schoolFeePayments"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolFeePayment)
    .sort((a, b) => b.paidAt - a.paidAt);
}

export async function recordSchoolFeePayment(input: {
  invoice: SchoolFeeInvoice;
  amount: number;
  method: SchoolFeePayment["method"];
  reference?: string;
  recordedBy: string;
}): Promise<SchoolFeePayment> {
  ready();
  const invoiceRef = doc(db, "schoolFeeInvoices", input.invoice.id);
  const latestSnap = await getDoc(invoiceRef);
  if (!latestSnap.exists()) throw new Error("This fee invoice no longer exists.");
  const latest = { id: latestSnap.id, ...latestSnap.data() } as SchoolFeeInvoice;
  const balance = outstandingFee(latest);
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > balance) {
    throw new Error(`Enter an amount greater than zero and no more than the ₹${balance} balance.`);
  }
  const target = doc(collection(db, "schoolFeePayments"));
  const now = Date.now();
  const payment: SchoolFeePayment = omitUndefinedFields<SchoolFeePayment>({
    id: target.id,
    schoolId: latest.schoolId,
    invoiceId: latest.id,
    studentId: latest.studentId,
    amount: input.amount,
    method: input.method,
    reference: input.reference?.trim() || undefined,
    status: "COMPLETED",
    paidAt: now,
    recordedBy: input.recordedBy,
    demo: input.method === "DEMO" || undefined,
  });
  const paidAmount = latest.paidAmount + input.amount;
  const batch = writeBatch(db);
  batch.set(target, payment);
  batch.update(invoiceRef, {
    paidAmount,
    status: feeInvoiceStatus({ ...latest, paidAmount }),
    lastPaymentId: target.id,
    updatedAt: now,
  });
  await batch.commit();
  return payment;
}
