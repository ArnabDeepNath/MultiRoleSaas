"use client";

import React from "react";
import { Alert } from "@/components/ui/Alert";
import { useSchool } from "@/lib/school-context";

export function SchoolAdminOnly({ children }: { children: React.ReactNode }) {
  const { isSchoolAdmin } = useSchool();
  if (!isSchoolAdmin) return <Alert variant="warning">This area is restricted to the school administrator.</Alert>;
  return <>{children}</>;
}
