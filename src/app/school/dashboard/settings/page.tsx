"use client";

import React, { useState } from "react";
import { SchoolRoute } from "@/components/school/SchoolRoute";
import { SchoolAdminOnly } from "@/components/school/SchoolAdminOnly";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useSchool } from "@/lib/school-context";
import { updateSchoolProfile } from "@/lib/services/school";
import { EDUCATION_BOARDS } from "@/lib/data/geo-schools";

function SchoolSettings() {
  const { school, refreshSchool } = useSchool();
  const [form, setForm] = useState({
    name: school?.name || "", registrationNumber: school?.registrationNumber || "", board: school?.board || "CBSE",
    email: school?.email || "", phoneNumber: school?.phoneNumber || "", address: school?.address || "",
    city: school?.city || "", state: school?.state || "", district: school?.district || "", pincode: school?.pincode || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!school) return;
    setBusy(true);
    setError("");
    try {
      await updateSchoolProfile(school.id, form);
      await refreshSchool();
      setSuccess("School profile updated. Verification status was not changed.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <SchoolPageHeader title="School settings" description="Maintain institution contact and registration details. Verification and join-code ownership cannot be self-modified." />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <Card>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Input label="School name" required value={form.name} onChange={(e) => update("name", e.target.value)} />
          <Input label="Registration number" value={form.registrationNumber} onChange={(e) => update("registrationNumber", e.target.value)} />
          <Select label="Board" value={form.board} onChange={(e) => update("board", e.target.value)} options={EDUCATION_BOARDS.map((board) => ({ value: board, label: board }))} />
          <Input label="School email" type="email" required value={form.email} onChange={(e) => update("email", e.target.value)} />
          <Input label="Phone" value={form.phoneNumber} onChange={(e) => update("phoneNumber", e.target.value)} />
          <Input label="PIN code" required value={form.pincode} onChange={(e) => update("pincode", e.target.value)} />
          <div className="sm:col-span-2"><Input label="Address" required value={form.address} onChange={(e) => update("address", e.target.value)} /></div>
          <Input label="City" required value={form.city} onChange={(e) => update("city", e.target.value)} />
          <Input label="District" value={form.district} onChange={(e) => update("district", e.target.value)} />
          <Input label="State" required value={form.state} onChange={(e) => update("state", e.target.value)} />
          <Input label="School join code" value={school?.joinCode || ""} disabled />
          <div className="sm:col-span-2"><Button type="submit" isLoading={busy}>Save school profile</Button></div>
        </form>
      </Card>
    </div>
  );
}

export default function SchoolSettingsPage() {
  return <SchoolRoute title="School Settings"><SchoolAdminOnly><SchoolSettings /></SchoolAdminOnly></SchoolRoute>;
}
