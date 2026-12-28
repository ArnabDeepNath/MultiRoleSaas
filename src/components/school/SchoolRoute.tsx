"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { SchoolProvider, useSchool } from "@/lib/school-context";
import { useAuth } from "@/lib/auth-context";
import { acceptSchoolInvitation } from "@/lib/services/school";
import { cn } from "@/lib/utils";

const teacherLinks = [
  ["Overview", "/school/dashboard"],
  ["Attendance", "/school/dashboard/attendance"],
  ["Timetable", "/school/dashboard/timetable"],
  ["Homework", "/school/dashboard/homework"],
  ["Exams", "/school/dashboard/exams"],
  ["Announcements", "/school/dashboard/announcements"],
] as const;

function SchoolSubnav() {
  const pathname = usePathname();
  const { isSchoolAdmin } = useSchool();
  if (isSchoolAdmin) return null;
  return (
    <nav aria-label="School workspace" className="mb-5 flex gap-2 overflow-x-auto pb-1">
      {teacherLinks.map(([label, href]) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "shrink-0 rounded-xl border px-3 py-2 text-sm font-medium",
            pathname === href ? "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]" : "border-slate-200 bg-white text-slate-600",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function SchoolGuard({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { school, membership, loading, error, refreshSchool } = useSchool();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>;
  if (error) return <Alert variant="error">{error}</Alert>;

  if (!membership || !school) {
    return (
      <Card title="No school workspace linked">
        <p className="text-sm text-slate-600">
          {user?.role === "SCHOOL_ADMIN"
            ? "Complete school registration to create your institution workspace."
            : "Ask your school administrator for an invitation, or join from your provider dashboard with the school code."}
        </p>
        {user?.role === "SCHOOL_ADMIN" && <Button asChild className="mt-4"><Link href="/register/profile">Complete school registration</Link></Button>}
      </Card>
    );
  }

  if (membership.status === "INVITED") {
    return (
      <Card title={`Invitation from ${school.name}`} description="Accept to access your assigned school workspace.">
        {actionError && <Alert variant="error" className="mb-3">{actionError}</Alert>}
        <Button
          isLoading={busy}
          onClick={async () => {
            if (!user) return;
            setBusy(true);
            setActionError("");
            try {
              await acceptSchoolInvitation(school.id, user.uid);
              await refreshSchool();
            } catch (err) {
              setActionError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Accept school invitation
        </Button>
      </Card>
    );
  }

  if (membership.status === "PENDING") {
    return <Card title="School approval pending"><p className="text-sm text-slate-600">Your request to join {school.name} is waiting for the school administrator.</p></Card>;
  }

  if (membership.status === "REVOKED") {
    return <Alert variant="warning">Your access to {school.name} has been revoked. Contact the school administrator.</Alert>;
  }

  if (school.verificationStatus === "PENDING") {
    return (
      <Card title="School verification pending" description={school.name}>
        <p className="text-sm text-slate-600">Your school profile is saved. A platform administrator must verify it before academic and member management becomes available.</p>
        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">School join code: <strong className="text-slate-800">{school.joinCode}</strong></p>
      </Card>
    );
  }

  if (school.verificationStatus === "REJECTED" || !school.active) {
    return <Alert variant="error">School access is unavailable{school.verificationReason ? `: ${school.verificationReason}` : "."}</Alert>;
  }

  return <><SchoolSubnav />{children}</>;
}

export function SchoolRoute({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={["SCHOOL_ADMIN", "SERVICE_PROVIDER", "TEACHER"]}>
      <SchoolProvider>
        <DashboardLayout title={title}>
          <SchoolGuard>{children}</SchoolGuard>
        </DashboardLayout>
      </SchoolProvider>
    </ProtectedRoute>
  );
}
