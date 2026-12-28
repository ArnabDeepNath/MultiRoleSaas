"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ReceiptIndianRupee } from "lucide-react";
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
import { useAuth } from "@/lib/auth-context";
import { useSchoolAcademicData } from "@/lib/use-school-academics";
import { createSchoolFeeStructure, getSchoolFeeInvoices, getSchoolFeePayments, getSchoolFeeStructures, issueSchoolFeeInvoices, recordSchoolFeePayment } from "@/lib/services/school-finance";
import { outstandingFee } from "@/lib/school-utils";
import { formatINR } from "@/lib/utils";
import type { SchoolFeeInvoice, SchoolFeePayment, SchoolFeeStructure } from "@/types";

function FeeManager() {
  const { user } = useAuth();
  const { school, activeYear, classes, enrollments, loading, error: loadError } = useSchoolAcademicData();
  const [structures, setStructures] = useState<SchoolFeeStructure[]>([]);
  const [invoices, setInvoices] = useState<SchoolFeeInvoice[]>([]);
  const [payments, setPayments] = useState<SchoolFeePayment[]>([]);
  const [form, setForm] = useState({ classId: "", name: "Tuition fee", amount: "", dueDate: "" });
  const [paymentForm, setPaymentForm] = useState({ invoiceId: "", amount: "", method: "CASH" as SchoolFeePayment["method"], reference: "" });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!school) return;
    try {
      const [structureData, invoiceData, paymentData] = await Promise.all([
        getSchoolFeeStructures(school.id),
        getSchoolFeeInvoices({ schoolId: school.id }),
        getSchoolFeePayments({ schoolId: school.id }),
      ]);
      setStructures(structureData);
      setInvoices(invoiceData);
      setPayments(paymentData);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [school]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!school || !activeYear) return setError("Configure an active academic year first.");
    setBusy("create");
    setError("");
    try {
      await createSchoolFeeStructure({ ...form, amount: Number(form.amount), schoolId: school.id, academicYearId: activeYear.id });
      setForm({ classId: form.classId, name: "Tuition fee", amount: "", dueDate: "" });
      setSuccess("Fee structure created. Issue invoices when you are ready to bill the class.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function issue(structure: SchoolFeeStructure) {
    setBusy(structure.id);
    setError("");
    try {
      const count = await issueSchoolFeeInvoices(structure);
      setSuccess(`${count} new invoice${count === 1 ? "" : "s"} issued; existing invoices were not duplicated.`);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function record(event: React.FormEvent) {
    event.preventDefault();
    const invoice = invoices.find((item) => item.id === paymentForm.invoiceId);
    if (!invoice || !user) return setError("Select an invoice with an outstanding balance.");
    setBusy("payment");
    setError("");
    try {
      await recordSchoolFeePayment({ invoice, amount: Number(paymentForm.amount), method: paymentForm.method, reference: paymentForm.reference, recordedBy: user.uid });
      setPaymentForm({ invoiceId: "", amount: "", method: "CASH", reference: "" });
      setSuccess("Payment recorded and invoice balance updated.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (loading) return <Spinner />;
  const studentName = (id: string) => enrollments.find((item) => item.studentId === id)?.studentName || "Student";
  const className = (id: string) => classes.find((item) => item.id === id)?.name || "Class";
  const openInvoices = invoices.filter((invoice) => outstandingFee(invoice) > 0);
  const selectedInvoice = invoices.find((item) => item.id === paymentForm.invoiceId);

  return (
    <div>
      <SchoolPageHeader title="School fees" description="Create class fee structures, issue non-duplicated invoices, record partial payments, and retain receipt history." />
      {(loadError || error) && <Alert variant="error" className="mb-4">{loadError || error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Create fee structure">
          <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
            <Select label="Class" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} options={[{ value: "", label: "Select class" }, ...classes.map((item) => ({ value: item.id, label: item.name }))]} />
            <Input label="Fee name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input label="Amount (INR)" type="number" min="1" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <Input label="Due date" type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            <Button type="submit" isLoading={busy === "create"}>Create fee</Button>
          </form>
        </Card>
        <Card title="Record a payment" description="Manual receipts are for payments received outside the platform.">
          <form onSubmit={record} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Select label="Outstanding invoice" required value={paymentForm.invoiceId} onChange={(e) => { const invoice = invoices.find((item) => item.id === e.target.value); setPaymentForm({ ...paymentForm, invoiceId: e.target.value, amount: invoice ? String(outstandingFee(invoice)) : "" }); }} options={[{ value: "", label: "Select invoice" }, ...openInvoices.map((invoice) => ({ value: invoice.id, label: `${studentName(invoice.studentId)} · ${invoice.title} · ${formatINR(outstandingFee(invoice))} due` }))]} /></div>
            <Input label={`Amount${selectedInvoice ? ` (max ${formatINR(outstandingFee(selectedInvoice))})` : ""}`} type="number" min="1" max={selectedInvoice ? outstandingFee(selectedInvoice) : undefined} required value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} />
            <Select label="Method" value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value as SchoolFeePayment["method"] })} options={["CASH", "BANK_TRANSFER", "UPI"].map((method) => ({ value: method, label: method.replace("_", " ") }))} />
            <Input label="Receipt / transaction reference" value={paymentForm.reference} onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })} />
            <div className="flex items-end"><Button type="submit" isLoading={busy === "payment"}>Record payment</Button></div>
          </form>
        </Card>
      </div>

      <Card title="Fee structures" className="mt-5">
        <div className="space-y-2">
          {structures.map((structure) => <div key={structure.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm"><div><strong>{structure.name} · {formatINR(structure.amount)}</strong><p className="text-xs text-slate-500">{className(structure.classId)} · Due {structure.dueDate}</p></div><Button size="sm" variant="outline" isLoading={busy === structure.id} onClick={() => issue(structure)}>Issue class invoices</Button></div>)}
          {!structures.length && <p className="text-sm text-slate-500">No fee structures configured.</p>}
        </div>
      </Card>

      <Card title="Invoices" className="mt-5" noPadding>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead><tr className="bg-slate-50 text-left text-xs text-slate-500"><th className="p-3">Student</th><th className="p-3">Fee</th><th className="p-3">Due date</th><th className="p-3">Total</th><th className="p-3">Paid</th><th className="p-3">Balance</th><th className="p-3">Status</th></tr></thead><tbody className="divide-y">{invoices.map((invoice) => <tr key={invoice.id}><td className="p-3">{studentName(invoice.studentId)}<p className="text-xs text-slate-500">{className(invoice.classId)}</p></td><td className="p-3">{invoice.title}</td><td className="p-3">{invoice.dueDate}</td><td className="p-3">{formatINR(invoice.amount)}</td><td className="p-3">{formatINR(invoice.paidAmount)}</td><td className="p-3">{formatINR(outstandingFee(invoice))}</td><td className="p-3"><Badge variant={invoice.status === "PAID" ? "success" : invoice.status === "OVERDUE" ? "danger" : "warning"}>{invoice.status}</Badge></td></tr>)}</tbody></table>{!invoices.length && <p className="p-6 text-center text-sm text-slate-500">No invoices issued.</p>}</div>
      </Card>

      <Card title="Recent receipts" className="mt-5">
        <div className="space-y-2">{payments.slice(0, 12).map((payment) => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm"><div className="flex items-center gap-3"><ReceiptIndianRupee className="h-5 w-5 text-emerald-600" /><div><strong>{studentName(payment.studentId)} · {formatINR(payment.amount)}</strong><p className="text-xs text-slate-500">{payment.method.replace("_", " ")} · {new Date(payment.paidAt).toLocaleString()} {payment.reference ? `· ${payment.reference}` : ""}</p></div></div><span className="font-mono text-xs text-slate-400">{payment.id}</span></div>)}{!payments.length && <p className="text-sm text-slate-500">No payments recorded.</p>}</div>
      </Card>
    </div>
  );
}

export default function SchoolFeesPage() {
  return <SchoolRoute title="School Fees"><SchoolAdminOnly><FeeManager /></SchoolAdminOnly></SchoolRoute>;
}
