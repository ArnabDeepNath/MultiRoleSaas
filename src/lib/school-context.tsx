"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { getMembershipsForUser, getSchool } from "@/lib/services/school";
import type { School, SchoolMembership } from "@/types";

interface SchoolContextValue {
  school: School | null;
  membership: SchoolMembership | null;
  memberships: SchoolMembership[];
  loading: boolean;
  error: string;
  isSchoolAdmin: boolean;
  canTeach: boolean;
  refreshSchool: () => Promise<void>;
}

const SchoolContext = createContext<SchoolContextValue>({
  school: null,
  membership: null,
  memberships: [],
  loading: true,
  error: "",
  isSchoolAdmin: false,
  canTeach: false,
  refreshSchool: async () => {},
});

export function SchoolProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [school, setSchool] = useState<School | null>(null);
  const [membership, setMembership] = useState<SchoolMembership | null>(null);
  const [memberships, setMemberships] = useState<SchoolMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshSchool = useCallback(async () => {
    if (!user) {
      setSchool(null);
      setMembership(null);
      setMemberships([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const allMemberships = await getMembershipsForUser(user.uid);
      const preferred = allMemberships.find((item) => item.schoolId === user.schoolId)
        || allMemberships.find((item) => item.status === "ACTIVE")
        || allMemberships[0]
        || null;
      setMemberships(allMemberships);
      setMembership(preferred);
      setSchool(preferred ? await getSchool(preferred.schoolId) : null);
    } catch (err) {
      setError((err as Error).message || "Unable to load school access.");
      setSchool(null);
      setMembership(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) queueMicrotask(() => { void refreshSchool(); });
  }, [authLoading, refreshSchool]);

  const isSchoolAdmin = membership?.role === "SCHOOL_ADMIN" && membership.status === "ACTIVE";
  const canTeach = isSchoolAdmin || (membership?.role === "TEACHER" && membership.status === "ACTIVE");

  return (
    <SchoolContext.Provider value={{ school, membership, memberships, loading, error, isSchoolAdmin, canTeach, refreshSchool }}>
      {children}
    </SchoolContext.Provider>
  );
}

export function useSchool() {
  return useContext(SchoolContext);
}
