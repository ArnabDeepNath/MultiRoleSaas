"use client";

import ProtectedRoute from "@/components/auth/ProtectedRoute";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { SchoolFamilyPortal } from "@/components/school/SchoolFamilyPortal";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth-context";
import type { StudentProfile } from "@/types";

export default function StudentSchoolPage() {
  const { user, loading } = useAuth();
  return (
    <ProtectedRoute allowedRoles={["STUDENT"]}>
      <DashboardLayout title="My School">
        <SchoolPageHeader title="My School" description="Your verified school connection, daily academics, published results, fees, and official communications." />
        {loading || !user ? <Spinner /> : <SchoolFamilyPortal student={user as StudentProfile} isParent={false} />}
      </DashboardLayout>
    </ProtectedRoute>
  );
}
