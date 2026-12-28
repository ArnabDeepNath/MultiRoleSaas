"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useAuth } from "@/lib/auth-context";
import { createSchoolForAdmin } from "@/lib/services/school";
import { EDUCATION_BOARDS } from "@/lib/data/geo-schools";

export function SchoolOnboarding() {
  const { user, refreshUser } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({
    adminName: user?.displayName || "",
    phoneNumber: user?.phoneNumber || "",
    name: "",
    registrationNumber: "",
    board: "CBSE",
    address: "",
    city: "Jamshedpur",
    state: "Jharkhand",
    district: "Jamshedpur",
    pincode: "831001",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return setError("Sign in to complete school registration.");
    if (Object.values(form).some((value, index) => index !== 3 && !value.trim())) {
      return setError("Complete all required school and administrator fields.");
    }
    setBusy(true);
    setError("");
    try {
      await createSchoolForAdmin({ ...user, displayName: form.adminName.trim(), phoneNumber: form.phoneNumber.trim() }, {
        name: form.name,
        registrationNumber: form.registrationNumber,
        board: form.board,
        address: form.address,
        city: form.city,
        state: form.state,
        district: form.district,
        pincode: form.pincode,
      });
      await refreshUser();
      router.push("/school/dashboard");
    } catch (err) {
      setError((err as Error).message || "Unable to register the school.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell maxWidth="max-w-3xl">
      <Card>
        <div className="mb-6 flex items-start gap-3">
          <div className="rounded-xl bg-[#DC2626]/10 p-3 text-[#DC2626]"><Building2 className="h-6 w-6" /></div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Register your school</h1>
            <p className="mt-1 text-sm text-slate-600">Create the institution profile. Platform verification is required before members can use the ERP.</p>
          </div>
        </div>
        {error && <Alert variant="error" className="mb-4">{error}</Alert>}
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="School name *" required value={form.name} onChange={(e) => update("name", e.target.value)} />
            <Input label="Registration / affiliation number" value={form.registrationNumber} onChange={(e) => update("registrationNumber", e.target.value)} />
            <Select label="Education board *" options={EDUCATION_BOARDS.map((board) => ({ value: board, label: board }))} value={form.board} onChange={(e) => update("board", e.target.value)} />
            <Input label="Administrator name *" required value={form.adminName} onChange={(e) => update("adminName", e.target.value)} />
            <Input label="Administrator phone *" required value={form.phoneNumber} onChange={(e) => update("phoneNumber", e.target.value)} />
            <Input label="PIN code *" required value={form.pincode} onChange={(e) => update("pincode", e.target.value)} />
          </div>
          <Input label="School address *" required value={form.address} onChange={(e) => update("address", e.target.value)} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="City *" required value={form.city} onChange={(e) => update("city", e.target.value)} />
            <Input label="District *" required value={form.district} onChange={(e) => update("district", e.target.value)} />
            <Input label="State *" required value={form.state} onChange={(e) => update("state", e.target.value)} />
          </div>
          <Alert variant="info">Submitting creates a pending school. It does not mark the institution as verified.</Alert>
          <Button type="submit" size="lg" className="w-full" isLoading={busy}>Create school workspace</Button>
        </form>
      </Card>
    </AuthShell>
  );
}
