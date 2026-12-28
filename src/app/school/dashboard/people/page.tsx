"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, UserPlus } from "lucide-react";
import { SchoolRoute } from "@/components/school/SchoolRoute";
import { SchoolAdminOnly } from "@/components/school/SchoolAdminOnly";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useSchool } from "@/lib/school-context";
import {
  assignSchoolTeacher,
  getAcademicYears,
  getSchoolClasses,
  getSchoolEnrollments,
  getSchoolMemberships,
  getSchoolSubjects,
  getSchoolTeacherAssignments,
  inviteSchoolMember,
  setSchoolMembershipStatus,
  upsertSchoolEnrollment,
} from "@/lib/services/school";
import { useAuth } from "@/lib/auth-context";
import type { AcademicYear, SchoolClass, SchoolEnrollment, SchoolMemberRole, SchoolMembership, SchoolSubject, SchoolTeacherAssignment } from "@/types";

function PeopleManager() {
  const { user } = useAuth();
  const { school } = useSchool();
  const [members, setMembers] = useState<SchoolMembership[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<SchoolSubject[]>([]);
  const [enrollments, setEnrollments] = useState<SchoolEnrollment[]>([]);
  const [assignments, setAssignments] = useState<SchoolTeacherAssignment[]>([]);
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [invite, setInvite] = useState({ userId: "", userName: "", userEmail: "", role: "TEACHER" as Exclude<SchoolMemberRole, "SCHOOL_ADMIN"> });
  const [enrollment, setEnrollment] = useState({ studentId: "", academicYearId: "", classId: "", rollNumber: "" });
  const [assignment, setAssignment] = useState({ teacherId: "", academicYearId: "", classId: "", subjectId: "" });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!school) return;
    setLoading(true);
    try {
      const [memberData, yearData, classData, subjectData, enrollmentData, assignmentData] = await Promise.all([
        getSchoolMemberships(school.id),
        getAcademicYears(school.id),
        getSchoolClasses(school.id),
        getSchoolSubjects(school.id),
        getSchoolEnrollments({ schoolId: school.id }),
        getSchoolTeacherAssignments({ schoolId: school.id }),
      ]);
      setMembers(memberData);
      setYears(yearData);
      setClasses(classData);
      setSubjects(subjectData);
      setEnrollments(enrollmentData);
      setAssignments(assignmentData);
      const activeYear = yearData.find((year) => year.active)?.id || yearData[0]?.id || "";
      setEnrollment((current) => ({ ...current, academicYearId: current.academicYearId || activeYear }));
      setAssignment((current) => ({ ...current, academicYearId: current.academicYearId || activeYear }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [school]);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  async function run(key: string, action: () => Promise<void>, message: string) {
    setBusy(key);
    setError("");
    setSuccess("");
    try {
      await action();
      setSuccess(message);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  const activeStudents = members.filter((member) => member.role === "STUDENT" && member.status === "ACTIVE");
  const activeTeachers = members.filter((member) => member.role === "TEACHER" && member.status === "ACTIVE");
  const visibleMembers = members.filter((member) => roleFilter === "ALL" || member.role === roleFilter);
  const className = (id: string) => classes.find((item) => item.id === id)?.name || "Unassigned";
  const yearName = (id: string) => years.find((item) => item.id === id)?.name || "Unknown year";

  if (loading) return <Spinner />;

  return (
    <div>
      <SchoolPageHeader
        title="People & admissions"
        description="Invite existing accounts, approve join requests, enroll students, and assign teachers without duplicating user accounts."
        actions={<Button variant="outline" onClick={async () => { await navigator.clipboard?.writeText(school!.joinCode); setSuccess("School join code copied."); }}><Copy className="mr-2 h-4 w-4" /> {school!.joinCode}</Button>}
      />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}

      <Card title="Invite an existing account" description="The member can accept from their school workspace. For a managed child, use the child profile ID and ask the parent to approve the link.">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(event) => {
          event.preventDefault();
          void run("invite", async () => {
            await inviteSchoolMember({ ...invite, schoolId: school!.id, invitedBy: user!.uid });
            setInvite({ userId: "", userName: "", userEmail: "", role: "TEACHER" });
          }, "Invitation created.");
        }}>
          <Input label="Account / child profile ID" required value={invite.userId} onChange={(e) => setInvite({ ...invite, userId: e.target.value })} />
          <Input label="Member name" required value={invite.userName} onChange={(e) => setInvite({ ...invite, userName: e.target.value })} />
          <Input label="Email (optional for managed child)" type="email" value={invite.userEmail} onChange={(e) => setInvite({ ...invite, userEmail: e.target.value })} />
          <Select label="School role" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value as typeof invite.role })} options={["TEACHER", "STUDENT", "PARENT"].map((role) => ({ value: role, label: role }))} />
          <div className="flex items-end"><Button type="submit" isLoading={busy === "invite"} className="w-full"><UserPlus className="mr-2 h-4 w-4" /> Invite</Button></div>
        </form>
      </Card>

      <Card title="School members" className="mt-5" noPadding>
        <div className="border-b p-4"><Select aria-label="Filter members" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} options={["ALL", "TEACHER", "STUDENT", "PARENT", "SCHOOL_ADMIN"].map((role) => ({ value: role, label: role === "ALL" ? "All roles" : role }))} className="sm:w-56" /></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="bg-slate-50 text-left text-xs text-slate-500"><th className="p-3">Member</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3">Account ID</th><th className="p-3 text-right">Actions</th></tr></thead>
            <tbody className="divide-y">
              {visibleMembers.map((member) => (
                <tr key={member.id}>
                  <td className="p-3"><p className="font-medium">{member.userName}</p><p className="text-xs text-slate-500">{member.userEmail || "Managed profile"}</p></td>
                  <td className="p-3">{member.role}</td>
                  <td className="p-3"><Badge variant={member.status === "ACTIVE" ? "success" : member.status === "REVOKED" ? "danger" : "warning"}>{member.status}</Badge></td>
                  <td className="max-w-40 truncate p-3 font-mono text-xs">{member.userId}</td>
                  <td className="p-3 text-right">
                    {member.role !== "SCHOOL_ADMIN" && <div className="flex justify-end gap-2">
                      {member.status === "PENDING" && <Button size="sm" onClick={() => run(member.id, async () => { await setSchoolMembershipStatus(school!.id, member.userId, "ACTIVE"); }, "Member approved.")}>Approve</Button>}
                      {member.status !== "REVOKED" ? <Button size="sm" variant="outline" onClick={() => run(member.id, async () => { await setSchoolMembershipStatus(school!.id, member.userId, "REVOKED"); }, "Member access revoked.")}>Revoke</Button> : <Button size="sm" variant="outline" onClick={() => run(member.id, async () => { await setSchoolMembershipStatus(school!.id, member.userId, "ACTIVE"); }, "Member reactivated.")}>Reactivate</Button>}
                    </div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visibleMembers.length && <p className="p-6 text-center text-sm text-slate-500">No members in this group.</p>}
        </div>
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Student enrollment" description="One active class enrollment per student and academic year.">
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
            event.preventDefault();
            const student = activeStudents.find((member) => member.userId === enrollment.studentId);
            if (!student) return setError("Select an active student member.");
            void run("enroll", async () => {
              await upsertSchoolEnrollment({ ...enrollment, schoolId: school!.id, studentName: student.userName, status: "ACTIVE" });
              setEnrollment((current) => ({ ...current, rollNumber: "" }));
            }, "Student enrollment saved.");
          }}>
            <Select label="Student" required value={enrollment.studentId} onChange={(e) => setEnrollment({ ...enrollment, studentId: e.target.value })} options={[{ value: "", label: "Select student" }, ...activeStudents.map((member) => ({ value: member.userId, label: member.userName }))]} />
            <Select label="Academic year" required value={enrollment.academicYearId} onChange={(e) => setEnrollment({ ...enrollment, academicYearId: e.target.value })} options={years.map((year) => ({ value: year.id, label: year.name }))} />
            <Select label="Class" required value={enrollment.classId} onChange={(e) => setEnrollment({ ...enrollment, classId: e.target.value })} options={[{ value: "", label: "Select class" }, ...classes.filter((item) => item.academicYearId === enrollment.academicYearId).map((item) => ({ value: item.id, label: item.name }))]} />
            <Input label="Roll number" required value={enrollment.rollNumber} onChange={(e) => setEnrollment({ ...enrollment, rollNumber: e.target.value })} />
            <Button type="submit" isLoading={busy === "enroll"} className="sm:col-span-2">Save enrollment</Button>
          </form>
          <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
            {enrollments.map((item) => <div key={item.id} className="rounded-xl border p-3 text-sm"><strong>#{item.rollNumber} · {item.studentName}</strong><p className="text-xs text-slate-500">{className(item.classId)} · {yearName(item.academicYearId)} · {item.status}</p></div>)}
          </div>
        </Card>

        <Card title="Teacher-class-subject assignments" description="These assignments control teacher access to attendance, homework, and exams.">
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
            event.preventDefault();
            const teacher = activeTeachers.find((member) => member.userId === assignment.teacherId);
            if (!teacher) return setError("Select an active teacher member.");
            void run("assign", async () => {
              await assignSchoolTeacher({ ...assignment, schoolId: school!.id, teacherName: teacher.userName });
            }, "Teacher assignment saved.");
          }}>
            <Select label="Teacher" required value={assignment.teacherId} onChange={(e) => setAssignment({ ...assignment, teacherId: e.target.value })} options={[{ value: "", label: "Select teacher" }, ...activeTeachers.map((member) => ({ value: member.userId, label: member.userName }))]} />
            <Select label="Academic year" required value={assignment.academicYearId} onChange={(e) => setAssignment({ ...assignment, academicYearId: e.target.value })} options={years.map((year) => ({ value: year.id, label: year.name }))} />
            <Select label="Class" required value={assignment.classId} onChange={(e) => setAssignment({ ...assignment, classId: e.target.value })} options={[{ value: "", label: "Select class" }, ...classes.filter((item) => item.academicYearId === assignment.academicYearId).map((item) => ({ value: item.id, label: item.name }))]} />
            <Select label="Subject" required value={assignment.subjectId} onChange={(e) => setAssignment({ ...assignment, subjectId: e.target.value })} options={[{ value: "", label: "Select subject" }, ...subjects.map((subject) => ({ value: subject.id, label: subject.name }))]} />
            <Button type="submit" isLoading={busy === "assign"} className="sm:col-span-2">Save teacher assignment</Button>
          </form>
          <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
            {assignments.map((item) => <div key={item.id} className="rounded-xl border p-3 text-sm"><strong>{item.teacherName}</strong><p className="text-xs text-slate-500">{className(item.classId)} · {subjects.find((subject) => subject.id === item.subjectId)?.name || "Subject"} · {yearName(item.academicYearId)}</p></div>)}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function SchoolPeoplePage() {
  return <SchoolRoute title="People & Admissions"><SchoolAdminOnly><PeopleManager /></SchoolAdminOnly></SchoolRoute>;
}
