"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, CheckCircle, XCircle } from "lucide-react";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { getAllSchools, reviewSchool } from "@/lib/services/school";
import type { School } from "@/types";
import { formatShortDate } from "@/lib/utils";

export default function AdminSchoolsPage() {
  const [schools, setSchools] = useState<School[]>([]);
  const [filter, setFilter] = useState("PENDING");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setSchools(await getAllSchools());
    } catch (err) {
      setError((err as Error).message || "Unable to load schools.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  async function review(school: School, status: "VERIFIED" | "REJECTED") {
    setBusyId(school.id);
    setError("");
    setSuccess("");
    try {
      await reviewSchool(school.id, status, reasons[school.id] || "");
      setSuccess(`${school.name} was ${status === "VERIFIED" ? "verified" : "rejected"}.`);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId("");
    }
  }

  const visible = schools.filter((school) => filter === "ALL" || school.verificationStatus === filter);

  return (
    <ProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
      <DashboardLayout title="School Verification">
        <div className="space-y-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">School verification</h1>
              <p className="text-sm text-slate-500">Review institution details before enabling ERP and member access.</p>
            </div>
            <Select
              aria-label="Filter schools"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              options={["PENDING", "VERIFIED", "REJECTED", "ALL"].map((value) => ({ value, label: value === "ALL" ? "All schools" : value }))}
              className="sm:w-48"
            />
          </div>
          {error && <Alert variant="error">{error}</Alert>}
          {success && <Alert variant="success">{success}</Alert>}
          {loading ? <Spinner /> : visible.length === 0 ? (
            <Card><p className="py-8 text-center text-sm text-slate-500">No schools match this filter.</p></Card>
          ) : visible.map((school) => (
            <Card key={school.id}>
              <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Building2 className="h-5 w-5 text-[#DC2626]" />
                    <h2 className="text-lg font-semibold text-slate-900">{school.name}</h2>
                    <Badge variant={school.verificationStatus === "VERIFIED" ? "success" : school.verificationStatus === "REJECTED" ? "danger" : "warning"}>{school.verificationStatus}</Badge>
                  </div>
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <div><dt className="text-xs text-slate-500">Board / registration</dt><dd>{school.board} · {school.registrationNumber || "Not provided"}</dd></div>
                    <div><dt className="text-xs text-slate-500">Location</dt><dd>{school.city}, {school.state} · {school.pincode}</dd></div>
                    <div><dt className="text-xs text-slate-500">Contact</dt><dd>{school.email}<br />{school.phoneNumber || "No phone"}</dd></div>
                    <div><dt className="text-xs text-slate-500">Address</dt><dd>{school.address}</dd></div>
                    <div><dt className="text-xs text-slate-500">Submitted</dt><dd>{formatShortDate(school.createdAt)}</dd></div>
                    <div><dt className="text-xs text-slate-500">School ID / join code</dt><dd className="break-all font-mono text-xs">{school.id}<br />{school.joinCode}</dd></div>
                  </dl>
                  {school.verificationReason && <p className="mt-3 text-sm text-red-600">Reason: {school.verificationReason}</p>}
                </div>
                <div className="space-y-3 rounded-xl bg-slate-50 p-4">
                  <Input
                    label="Review note (required for rejection)"
                    value={reasons[school.id] || ""}
                    onChange={(event) => setReasons((current) => ({ ...current, [school.id]: event.target.value }))}
                    placeholder="Verification note"
                  />
                  <Button className="w-full" variant="success" isLoading={busyId === school.id} onClick={() => review(school, "VERIFIED")}>
                    <CheckCircle className="mr-2 h-4 w-4" /> Verify school
                  </Button>
                  <Button className="w-full" variant="outline" disabled={busyId === school.id} onClick={() => review(school, "REJECTED")}>
                    <XCircle className="mr-2 h-4 w-4" /> Reject
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
