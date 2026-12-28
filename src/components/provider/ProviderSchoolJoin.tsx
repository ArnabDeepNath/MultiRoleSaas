"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth-context";
import { getMembershipsForUser, getSchoolByJoinCode, requestSchoolMembership } from "@/lib/services/school";
import type { SchoolMembership } from "@/types";

export function ProviderSchoolJoin() {
  const { user } = useAuth();
  const [memberships, setMemberships] = useState<SchoolMembership[]>([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (user) getMembershipsForUser(user.uid).then(setMemberships).catch((err) => setError((err as Error).message));
  }, [user]);

  async function join(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;
    setBusy(true);
    setError("");
    try {
      const school = await getSchoolByJoinCode(code);
      if (!school) throw new Error("No verified school matches this code.");
      const membership = await requestSchoolMembership(school, user, "TEACHER", user.uid);
      setMemberships((current) => [membership, ...current.filter((item) => item.id !== membership.id)]);
      setSuccess(`Join request sent to ${school.name}.`);
      setCode("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const current = memberships.find((item) => item.status === "ACTIVE") || memberships[0];

  return (
    <Card title="School workspace" description="Join a verified school as a teacher while keeping your existing tutor/provider account.">
      {error && <Alert variant="error" className="mb-3">{error}</Alert>}
      {success && <Alert variant="success" className="mb-3">{success}</Alert>}
      {current ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600">Latest school link: <strong>{current.status}</strong></p><Button asChild size="sm" variant="outline"><Link href="/school/dashboard">Open school workspace</Link></Button></div> : <form onSubmit={join} className="flex flex-col gap-3 sm:flex-row sm:items-end"><Input label="School join code" required value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="SCH-ABC123" /><Button type="submit" isLoading={busy}>Request teacher link</Button></form>}
    </Card>
  );
}
