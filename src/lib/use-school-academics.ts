"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useSchool } from "@/lib/school-context";
import {
  getAcademicYears,
  getSchoolClasses,
  getSchoolEnrollments,
  getSchoolSubjects,
  getSchoolTeacherAssignments,
} from "@/lib/services/school";
import type { AcademicYear, SchoolClass, SchoolEnrollment, SchoolSubject, SchoolTeacherAssignment } from "@/types";

export function useSchoolAcademicData() {
  const { user } = useAuth();
  const { school, membership, isSchoolAdmin } = useSchool();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [allClasses, setAllClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<SchoolSubject[]>([]);
  const [assignments, setAssignments] = useState<SchoolTeacherAssignment[]>([]);
  const [allEnrollments, setAllEnrollments] = useState<SchoolEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const schoolId = school?.id;
  const userId = user?.uid;

  const reload = useCallback(async () => {
    if (!schoolId) return;
    setLoading(true);
    setError("");
    try {
      const [yearData, classData, subjectData, assignmentData] = await Promise.all([
        getAcademicYears(schoolId),
        getSchoolClasses(schoolId),
        getSchoolSubjects(schoolId),
        getSchoolTeacherAssignments({ schoolId }),
      ]);
      const allowedClasses = isSchoolAdmin ? [] : [...new Set([
        ...assignmentData.filter((assignment) => assignment.teacherId === userId).map((assignment) => assignment.classId),
        ...classData.filter((item) => item.classTeacherId === userId).map((item) => item.id),
      ])];
      const enrollmentGroups = isSchoolAdmin
        ? [await getSchoolEnrollments({ schoolId })]
        : await Promise.all(allowedClasses.map((classId) => getSchoolEnrollments({ schoolId, classId })));
      const enrollmentData = enrollmentGroups.flat();
      setYears(yearData);
      setAllClasses(classData);
      setSubjects(subjectData);
      setAssignments(assignmentData);
      setAllEnrollments(enrollmentData);
    } catch (err) {
      setError((err as Error).message || "Unable to load academic data.");
    } finally {
      setLoading(false);
    }
  }, [schoolId, isSchoolAdmin, userId]);

  useEffect(() => { queueMicrotask(() => { void reload(); }); }, [reload]);

  const teacherAssignments = useMemo(
    () => isSchoolAdmin ? assignments : assignments.filter((assignment) => assignment.teacherId === userId),
    [assignments, isSchoolAdmin, userId],
  );
  const allowedClassIds = useMemo(() => {
    if (isSchoolAdmin) return new Set(allClasses.map((item) => item.id));
    return new Set([
      ...teacherAssignments.map((assignment) => assignment.classId),
      ...allClasses.filter((item) => item.classTeacherId === userId).map((item) => item.id),
    ]);
  }, [allClasses, isSchoolAdmin, teacherAssignments, userId]);
  const classes = useMemo(() => allClasses.filter((item) => allowedClassIds.has(item.id)), [allClasses, allowedClassIds]);
  const enrollments = useMemo(() => allEnrollments.filter((item) => allowedClassIds.has(item.classId)), [allEnrollments, allowedClassIds]);
  const activeYear = years.find((year) => year.active) || years[0] || null;

  return {
    school,
    membership,
    isSchoolAdmin,
    years,
    classes,
    allClasses,
    subjects,
    assignments: teacherAssignments,
    allAssignments: assignments,
    enrollments,
    allEnrollments,
    activeYear,
    loading,
    error,
    reload,
  };
}
