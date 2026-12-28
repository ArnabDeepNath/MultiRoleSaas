"use client";

import React, { useEffect, useState } from "react";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { SchoolFamilyPortal } from "@/components/school/SchoolFamilyPortal";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth-context";
import { getChildrenProfiles } from "@/lib/services/users";
import type { StudentProfile } from "@/types";

export default function ParentSchoolPage() {
  const { user } = useAuth();
  const [children, setChildren] = useState<StudentProfile[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    getChildrenProfiles(user.uid).then((data) => {
      setChildren(data);
      setSelectedId((current) => current || data[0]?.uid || "");
    }).catch((err) => setError((err as Error).message)).finally(() => setLoading(false));
  }, [user]);

  const selected = children.find((child) => child.uid === selectedId) || children[0];

  return (
    <ProtectedRoute allowedRoles={["PARENT"]}>
      <DashboardLayout title="My School">
        <SchoolPageHeader
          title="My School"
          description="Select a child to manage their verified school link and view their own academic and fee records."
          actions={children.length > 0 ? <Select aria-label="Select child" value={selected?.uid || ""} onChange={(event) => setSelectedId(event.target.value)} options={children.map((child) => ({ value: child.uid, label: child.displayName }))} className="w-56" /> : undefined}
        />
        {error && <Alert variant="error" className="mb-4">{error}</Alert>}
        {loading ? <Spinner /> : selected ? <SchoolFamilyPortal key={selected.uid} student={selected} isParent /> : <Card title="No children linked"><p className="text-sm text-slate-600">Add or link a child from My Children before connecting to a school.</p></Card>}
      </DashboardLayout>
    </ProtectedRoute>
  );
}
