import { db, ensureFirebaseInit } from "@/lib/firebase";
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import type { UserProfile } from "@/types";
import type {
  AcademicYear,
  School,
  SchoolClass,
  SchoolEnrollment,
  SchoolMemberRole,
  SchoolMembership,
  SchoolMembershipStatus,
  SchoolSubject,
  SchoolTeacherAssignment,
  SchoolVerificationStatus,
} from "@/types";
import { generateSchoolJoinCode, schoolMembershipId } from "@/lib/school-utils";
import { omitUndefinedFields } from "@/lib/utils";

function ready() {
  if (!ensureFirebaseInit()) throw new Error("Firebase configuration is missing.");
}

function schoolRef(id: string) {
  ready();
  return doc(db, "schools", id);
}

function membershipRef(schoolId: string, userId: string) {
  ready();
  return doc(db, "schoolMemberships", schoolMembershipId(schoolId, userId));
}

export interface CreateSchoolInput {
  name: string;
  registrationNumber?: string;
  board: string;
  address: string;
  city: string;
  state: string;
  district?: string;
  pincode: string;
}

export async function createSchoolForAdmin(admin: UserProfile, input: CreateSchoolInput): Promise<School> {
  ready();
  if (!input.name.trim() || !input.address.trim() || !input.city.trim() || !input.state.trim()) {
    throw new Error("School name, address, city, and state are required.");
  }
  if (admin.role !== "SCHOOL_ADMIN") throw new Error("Only a school administrator account can register a school.");
  if (admin.schoolId) throw new Error("This account is already linked to a school.");

  const schoolDocument = doc(collection(db, "schools"));
  const now = Date.now();
  const school: School = omitUndefinedFields<School>({
    id: schoolDocument.id,
    name: input.name.trim(),
    adminId: admin.uid,
    registrationNumber: input.registrationNumber?.trim() || undefined,
    board: input.board.trim() || "CBSE",
    email: admin.email,
    phoneNumber: admin.phoneNumber || "",
    address: input.address.trim(),
    city: input.city.trim(),
    state: input.state.trim(),
    district: input.district?.trim() || input.city.trim(),
    pincode: input.pincode.trim(),
    country: "India",
    joinCode: generateSchoolJoinCode(),
    verificationStatus: "PENDING",
    active: true,
    createdAt: now,
    updatedAt: now,
  });
  const membership: SchoolMembership = {
    id: schoolMembershipId(school.id, admin.uid),
    schoolId: school.id,
    userId: admin.uid,
    userName: admin.displayName,
    userEmail: admin.email,
    role: "SCHOOL_ADMIN",
    status: "ACTIVE",
    invitedBy: admin.uid,
    createdAt: now,
    updatedAt: now,
    joinedAt: now,
  };
  const batch = writeBatch(db);
  batch.set(schoolDocument, school);
  batch.set(membershipRef(school.id, admin.uid), membership);
  batch.update(doc(db, "users", admin.uid), {
    schoolId: school.id,
    displayName: admin.displayName,
    phoneNumber: admin.phoneNumber || "",
    address: school.address,
    city: school.city,
    state: school.state,
    district: school.district,
    pincode: school.pincode,
    country: school.country,
    updatedAt: now,
  });
  await batch.commit();
  return school;
}

export async function getSchool(schoolId: string): Promise<School | null> {
  const snap = await getDoc(schoolRef(schoolId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as School) : null;
}

export async function getAllSchools(): Promise<School[]> {
  ready();
  const snap = await getDocs(collection(db, "schools"));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as School)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getVerifiedSchools(): Promise<School[]> {
  ready();
  const snap = await getDocs(query(collection(db, "schools"), where("verificationStatus", "==", "VERIFIED")));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as School)
    .filter((school) => school.active)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getSchoolByJoinCode(joinCode: string): Promise<School | null> {
  ready();
  const normalized = joinCode.trim().toUpperCase();
  if (!normalized) throw new Error("Enter a school join code.");
  const snap = await getDocs(query(collection(db, "schools"), where("joinCode", "==", normalized)));
  const school = snap.empty ? null : ({ id: snap.docs[0].id, ...snap.docs[0].data() } as School);
  if (!school || !school.active || school.verificationStatus !== "VERIFIED") {
    throw new Error("No verified school matches this join code.");
  }
  return school;
}

export async function reviewSchool(
  schoolId: string,
  status: Extract<SchoolVerificationStatus, "VERIFIED" | "REJECTED">,
  reason = "",
): Promise<void> {
  if (status === "REJECTED" && !reason.trim()) throw new Error("Enter a rejection reason.");
  await updateDoc(schoolRef(schoolId), {
    verificationStatus: status,
    verificationReason: reason.trim(),
    updatedAt: Date.now(),
  });
}

export async function updateSchoolProfile(
  schoolId: string,
  data: Partial<Pick<School, "name" | "registrationNumber" | "board" | "email" | "phoneNumber" | "address" | "city" | "state" | "district" | "pincode">>,
): Promise<void> {
  await updateDoc(schoolRef(schoolId), omitUndefinedFields({ ...data, updatedAt: Date.now() }));
}

export async function getSchoolMembership(schoolId: string, userId: string): Promise<SchoolMembership | null> {
  const snap = await getDoc(membershipRef(schoolId, userId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as SchoolMembership) : null;
}

export async function getMembershipsForUser(userId: string): Promise<SchoolMembership[]> {
  ready();
  const snap = await getDocs(query(collection(db, "schoolMemberships"), where("userId", "==", userId)));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolMembership)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getSchoolMemberships(schoolId: string, role?: SchoolMemberRole): Promise<SchoolMembership[]> {
  ready();
  const constraints = [where("schoolId", "==", schoolId)];
  if (role) constraints.push(where("role", "==", role));
  const snap = await getDocs(query(collection(db, "schoolMemberships"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolMembership)
    .sort((a, b) => a.userName.localeCompare(b.userName));
}

export async function inviteSchoolMember(input: {
  schoolId: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: Exclude<SchoolMemberRole, "SCHOOL_ADMIN">;
  invitedBy: string;
  parentId?: string;
}): Promise<SchoolMembership> {
  if (!input.userId.trim() || !input.userName.trim()) throw new Error("Member account ID and name are required.");
  const now = Date.now();
  const membership: SchoolMembership = omitUndefinedFields<SchoolMembership>({
    id: schoolMembershipId(input.schoolId, input.userId),
    schoolId: input.schoolId,
    userId: input.userId.trim(),
    userName: input.userName.trim(),
    userEmail: input.userEmail.trim(),
    role: input.role,
    parentId: input.parentId,
    status: "INVITED",
    invitedBy: input.invitedBy,
    createdAt: now,
    updatedAt: now,
  });
  const batch = writeBatch(db);
  batch.set(membershipRef(input.schoolId, input.userId), membership);
  await batch.commit();
  return membership;
}

export async function requestSchoolMembership(
  school: School,
  member: Pick<UserProfile, "uid" | "displayName" | "email"> & { parentId?: string },
  role: Exclude<SchoolMemberRole, "SCHOOL_ADMIN">,
  actorId: string,
): Promise<SchoolMembership> {
  if (school.verificationStatus !== "VERIFIED" || !school.active) throw new Error("This school is not accepting members.");
  const now = Date.now();
  const membership: SchoolMembership = omitUndefinedFields<SchoolMembership>({
    id: schoolMembershipId(school.id, member.uid),
    schoolId: school.id,
    userId: member.uid,
    userName: member.displayName,
    userEmail: member.email,
    role,
    parentId: member.parentId,
    status: "PENDING",
    invitedBy: actorId,
    createdAt: now,
    updatedAt: now,
  });
  const batch = writeBatch(db);
  batch.set(membershipRef(school.id, member.uid), membership);
  await batch.commit();
  return membership;
}

export async function setSchoolMembershipStatus(
  schoolId: string,
  userId: string,
  status: Extract<SchoolMembershipStatus, "ACTIVE" | "REVOKED">,
): Promise<void> {
  ready();
  const target = membershipRef(schoolId, userId);
  const membershipSnap = await getDoc(target);
  if (!membershipSnap.exists()) throw new Error("School membership not found.");
  const membership = membershipSnap.data() as SchoolMembership;
  const studentSnap = membership.role === "STUDENT" ? await getDoc(doc(db, "users", userId)) : null;
  const linkedParentId = membership.parentId || (studentSnap?.data()?.parentId as string | undefined);
  const now = Date.now();
  const batch = writeBatch(db);
  batch.update(target, {
    status,
    ...(linkedParentId ? { parentId: linkedParentId } : {}),
    updatedAt: now,
    ...(status === "ACTIVE" ? { joinedAt: now } : {}),
  });

  // A parent receives school access only through an actively linked child.
  if (membership.role === "STUDENT" && linkedParentId) {
    const [parentSnap, parentMembershipSnap] = await Promise.all([
      getDoc(doc(db, "users", linkedParentId)).catch(() => null),
      getDoc(membershipRef(schoolId, linkedParentId)).catch(() => null),
    ]);
    let parentStatus: "ACTIVE" | "REVOKED" = status;
    if (status === "REVOKED") {
      const siblingIds = (parentSnap?.data()?.children as string[] | undefined) || [];
      const siblingMemberships = await Promise.all(siblingIds.filter((id) => id !== userId).map((id) => getDoc(membershipRef(schoolId, id))));
      if (siblingMemberships.some((item) => item.exists() && item.data().status === "ACTIVE")) parentStatus = "ACTIVE";
      if (!parentSnap) {
        const schoolMembers = await getSchoolMemberships(schoolId, "STUDENT");
        if (schoolMembers.some((item) => item.userId !== userId && item.parentId === linkedParentId && item.status === "ACTIVE")) parentStatus = "ACTIVE";
      }
    }
    const parentMembership: SchoolMembership = {
      id: schoolMembershipId(schoolId, linkedParentId),
      schoolId,
      userId: linkedParentId,
      userName: parentSnap?.data()?.displayName || parentMembershipSnap?.data()?.userName || "Parent / Guardian",
      userEmail: parentSnap?.data()?.email || parentMembershipSnap?.data()?.userEmail || "",
      role: "PARENT",
      status: parentStatus,
      invitedBy: membership.invitedBy,
      linkedStudentId: userId,
      createdAt: parentMembershipSnap?.exists() ? (parentMembershipSnap.data().createdAt as number) : now,
      updatedAt: now,
      ...(parentStatus === "ACTIVE" ? { joinedAt: parentMembershipSnap?.data()?.joinedAt as number || now } : {}),
    };
    batch.set(membershipRef(schoolId, linkedParentId), parentMembership, { merge: true });
  }
  await batch.commit();
}

export async function acceptSchoolInvitation(schoolId: string, userId: string): Promise<void> {
  const membership = await getSchoolMembership(schoolId, userId);
  if (!membership || membership.status !== "INVITED") throw new Error("This invitation is no longer available.");
  await setSchoolMembershipStatus(schoolId, userId, "ACTIVE");
}

export async function getAcademicYears(schoolId: string): Promise<AcademicYear[]> {
  ready();
  const snap = await getDocs(query(collection(db, "academicYears"), where("schoolId", "==", schoolId)));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as AcademicYear)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export async function createAcademicYear(
  schoolId: string,
  data: Pick<AcademicYear, "name" | "startDate" | "endDate" | "active">,
): Promise<AcademicYear> {
  ready();
  if (!data.name.trim() || !data.startDate || !data.endDate || data.endDate <= data.startDate) {
    throw new Error("Enter a valid academic year name and date range.");
  }
  const target = doc(collection(db, "academicYears"));
  const now = Date.now();
  const value: AcademicYear = { id: target.id, schoolId, ...data, name: data.name.trim(), createdAt: now, updatedAt: now };
  const batch = writeBatch(db);
  if (data.active) {
    const existing = await getAcademicYears(schoolId);
    existing.filter((year) => year.active).forEach((year) => batch.update(doc(db, "academicYears", year.id), { active: false, updatedAt: now }));
  }
  batch.set(target, value);
  await batch.commit();
  return value;
}

export async function setActiveAcademicYear(schoolId: string, academicYearId: string): Promise<void> {
  ready();
  const years = await getAcademicYears(schoolId);
  const batch = writeBatch(db);
  years.forEach((year) => batch.update(doc(db, "academicYears", year.id), { active: year.id === academicYearId, updatedAt: Date.now() }));
  await batch.commit();
}

export async function getSchoolClasses(schoolId: string, academicYearId?: string): Promise<SchoolClass[]> {
  ready();
  const constraints = [where("schoolId", "==", schoolId)];
  if (academicYearId) constraints.push(where("academicYearId", "==", academicYearId));
  const snap = await getDocs(query(collection(db, "schoolClasses"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolClass)
    .sort((a, b) => `${a.grade} ${a.section}`.localeCompare(`${b.grade} ${b.section}`, undefined, { numeric: true }));
}

export async function createSchoolClass(
  schoolId: string,
  data: Pick<SchoolClass, "academicYearId" | "grade" | "section" | "classTeacherId">,
): Promise<SchoolClass> {
  ready();
  if (!data.academicYearId || !data.grade.trim()) throw new Error("Academic year and grade are required.");
  const target = doc(collection(db, "schoolClasses"));
  const now = Date.now();
  const value: SchoolClass = omitUndefinedFields<SchoolClass>({
    id: target.id,
    schoolId,
    academicYearId: data.academicYearId,
    grade: data.grade.trim(),
    section: data.section.trim(),
    name: `${data.grade.trim()}${data.section.trim() ? ` - ${data.section.trim()}` : ""}`,
    classTeacherId: data.classTeacherId || undefined,
    active: true,
    createdAt: now,
    updatedAt: now,
  });
  const batch = writeBatch(db);
  batch.set(target, value);
  if (value.classTeacherId) {
    batch.set(doc(db, "schoolTeacherClasses", `${schoolId}_${value.id}_${value.classTeacherId}`), {
      id: `${schoolId}_${value.id}_${value.classTeacherId}`,
      schoolId,
      classId: value.id,
      teacherId: value.classTeacherId,
      subjectIds: [],
      academicYearIds: [value.academicYearId],
      updatedAt: now,
    }, { merge: true });
  }
  await batch.commit();
  return value;
}

export async function updateSchoolClass(classId: string, data: Partial<Pick<SchoolClass, "classTeacherId" | "active">>): Promise<void> {
  ready();
  const target = doc(db, "schoolClasses", classId);
  const existing = await getDoc(target);
  if (!existing.exists()) throw new Error("Class not found.");
  const current = existing.data() as SchoolClass;
  const batch = writeBatch(db);
  batch.update(target, omitUndefinedFields({ ...data, updatedAt: Date.now() }));
  if (data.classTeacherId && data.classTeacherId !== current.classTeacherId) {
    batch.set(doc(db, "schoolTeacherClasses", `${current.schoolId}_${classId}_${data.classTeacherId}`), {
      id: `${current.schoolId}_${classId}_${data.classTeacherId}`,
      schoolId: current.schoolId,
      classId,
      teacherId: data.classTeacherId,
      subjectIds: [],
      academicYearIds: [current.academicYearId],
      updatedAt: Date.now(),
    }, { merge: true });
  }
  if (current.classTeacherId && data.classTeacherId !== current.classTeacherId) {
    const assignments = await getDocs(query(collection(db, "schoolTeacherAssignments"),
      where("schoolId", "==", current.schoolId), where("classId", "==", classId), where("teacherId", "==", current.classTeacherId)));
    if (assignments.empty) batch.delete(doc(db, "schoolTeacherClasses", `${current.schoolId}_${classId}_${current.classTeacherId}`));
  }
  await batch.commit();
}

export async function getSchoolSubjects(schoolId: string): Promise<SchoolSubject[]> {
  ready();
  const snap = await getDocs(query(collection(db, "schoolSubjects"), where("schoolId", "==", schoolId)));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolSubject)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createSchoolSubject(schoolId: string, name: string, code: string): Promise<SchoolSubject> {
  ready();
  if (!name.trim() || !code.trim()) throw new Error("Subject name and code are required.");
  const target = doc(collection(db, "schoolSubjects"));
  const now = Date.now();
  const value: SchoolSubject = { id: target.id, schoolId, name: name.trim(), code: code.trim().toUpperCase(), active: true, createdAt: now, updatedAt: now };
  await writeBatch(db).set(target, value).commit();
  return value;
}

export async function getSchoolEnrollments(filters: { schoolId: string; classId?: string; studentId?: string; academicYearId?: string }): Promise<SchoolEnrollment[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.classId) constraints.push(where("classId", "==", filters.classId));
  if (filters.studentId) constraints.push(where("studentId", "==", filters.studentId));
  if (filters.academicYearId) constraints.push(where("academicYearId", "==", filters.academicYearId));
  const snap = await getDocs(query(collection(db, "schoolEnrollments"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolEnrollment)
    .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }) || a.studentName.localeCompare(b.studentName));
}

export async function upsertSchoolEnrollment(input: Omit<SchoolEnrollment, "id" | "createdAt" | "updatedAt">): Promise<SchoolEnrollment> {
  ready();
  if (!input.classId || !input.studentId || !input.rollNumber.trim()) throw new Error("Class, student, and roll number are required.");
  const target = doc(db, "schoolEnrollments", `${input.schoolId}_${input.academicYearId}_${input.studentId}`);
  const existing = await getDoc(target).catch(() => null);
  const now = Date.now();
  const value: SchoolEnrollment = {
    ...input,
    id: target.id,
    rollNumber: input.rollNumber.trim(),
    createdAt: existing?.exists() ? (existing.data().createdAt as number) : now,
    updatedAt: now,
  };
  await writeBatch(db).set(target, value).commit();
  return value;
}

export async function getSchoolTeacherAssignments(filters: { schoolId: string; teacherId?: string; classId?: string; academicYearId?: string }): Promise<SchoolTeacherAssignment[]> {
  ready();
  const constraints = [where("schoolId", "==", filters.schoolId)];
  if (filters.teacherId) constraints.push(where("teacherId", "==", filters.teacherId));
  if (filters.classId) constraints.push(where("classId", "==", filters.classId));
  if (filters.academicYearId) constraints.push(where("academicYearId", "==", filters.academicYearId));
  const snap = await getDocs(query(collection(db, "schoolTeacherAssignments"), ...constraints));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolTeacherAssignment);
}

export async function assignSchoolTeacher(input: Omit<SchoolTeacherAssignment, "id" | "createdAt" | "updatedAt">): Promise<SchoolTeacherAssignment> {
  ready();
  if (!input.teacherId || !input.classId || !input.subjectId) throw new Error("Teacher, class, and subject are required.");
  const target = doc(db, "schoolTeacherAssignments", `${input.schoolId}_${input.academicYearId}_${input.classId}_${input.subjectId}`);
  const existing = await getDoc(target).catch(() => null);
  const now = Date.now();
  const value: SchoolTeacherAssignment = {
    ...input,
    id: target.id,
    createdAt: existing?.exists() ? (existing.data().createdAt as number) : now,
    updatedAt: now,
  };
  const accessId = `${input.schoolId}_${input.classId}_${input.teacherId}`;
  const batch = writeBatch(db);
  batch.set(target, value);
  batch.set(doc(db, "schoolTeacherClasses", accessId), {
    id: accessId,
    schoolId: input.schoolId,
    classId: input.classId,
    teacherId: input.teacherId,
    subjectIds: arrayUnion(input.subjectId),
    academicYearIds: arrayUnion(input.academicYearId),
    updatedAt: now,
  }, { merge: true });
  await batch.commit();
  return value;
}
