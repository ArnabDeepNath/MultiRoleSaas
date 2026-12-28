export type SchoolVerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";
export type SchoolMembershipStatus = "INVITED" | "PENDING" | "ACTIVE" | "REVOKED";
export type SchoolMemberRole = "SCHOOL_ADMIN" | "TEACHER" | "STUDENT" | "PARENT";

export interface School {
  id: string;
  name: string;
  adminId: string;
  registrationNumber?: string;
  board: string;
  email: string;
  phoneNumber: string;
  address: string;
  city: string;
  state: string;
  district?: string;
  pincode: string;
  country: string;
  joinCode: string;
  verificationStatus: SchoolVerificationStatus;
  verificationReason?: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolMembership {
  id: string;
  schoolId: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: SchoolMemberRole;
  status: SchoolMembershipStatus;
  invitedBy: string;
  createdAt: number;
  updatedAt: number;
  joinedAt?: number;
  /** Parent linked to a student membership, when applicable. */
  parentId?: string;
  /** Child that grants a parent access to this school. */
  linkedStudentId?: string;
}

export interface SchoolTeacherClassAccess {
  id: string;
  schoolId: string;
  classId: string;
  teacherId: string;
  subjectIds: string[];
  academicYearIds: string[];
  updatedAt: number;
}

export interface AcademicYear {
  id: string;
  schoolId: string;
  name: string;
  startDate: string;
  endDate: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  academicYearId: string;
  name: string;
  grade: string;
  section: string;
  classTeacherId?: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolSubject {
  id: string;
  schoolId: string;
  name: string;
  code: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export type SchoolEnrollmentStatus = "ACTIVE" | "PROMOTED" | "WITHDRAWN";

export interface SchoolEnrollment {
  id: string;
  schoolId: string;
  academicYearId: string;
  classId: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  status: SchoolEnrollmentStatus;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolTeacherAssignment {
  id: string;
  schoolId: string;
  academicYearId: string;
  teacherId: string;
  teacherName: string;
  classId: string;
  subjectId: string;
  createdAt: number;
  updatedAt: number;
}

export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";

export interface SchoolAttendance {
  id: string;
  schoolId: string;
  classId: string;
  studentId: string;
  date: string;
  status: AttendanceStatus;
  markedBy: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export type SchoolWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface SchoolTimetablePeriod {
  id: string;
  schoolId: string;
  academicYearId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  dayOfWeek: SchoolWeekday;
  startTime: string;
  endTime: string;
  room?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolAssignment {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  title: string;
  instructions: string;
  dueDate: string;
  maxPoints?: number;
  attachmentName?: string;
  attachmentPath?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolSubmission {
  id: string;
  schoolId: string;
  assignmentId: string;
  studentId: string;
  content: string;
  attachmentName?: string;
  attachmentPath?: string;
  status: "SUBMITTED" | "REVIEWED";
  feedback?: string;
  score?: number;
  submittedAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
}

export interface SchoolExam {
  id: string;
  schoolId: string;
  academicYearId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  name: string;
  examDate: string;
  maxMarks: number;
  published: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolResult {
  id: string;
  schoolId: string;
  examId: string;
  studentId: string;
  marks: number;
  grade: string;
  remarks?: string;
  published: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolFeeStructure {
  id: string;
  schoolId: string;
  academicYearId: string;
  classId: string;
  name: string;
  amount: number;
  dueDate: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export type SchoolFeeInvoiceStatus = "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";

export interface SchoolFeeInvoice {
  id: string;
  schoolId: string;
  studentId: string;
  classId: string;
  feeStructureId: string;
  title: string;
  amount: number;
  paidAmount: number;
  dueDate: string;
  status: SchoolFeeInvoiceStatus;
  lastPaymentId?: string;
  issuedAt: number;
  updatedAt: number;
}

export interface SchoolFeePayment {
  id: string;
  schoolId: string;
  invoiceId: string;
  studentId: string;
  amount: number;
  method: "CASH" | "BANK_TRANSFER" | "UPI" | "DEMO";
  reference?: string;
  status: "COMPLETED";
  paidAt: number;
  recordedBy: string;
  demo?: boolean;
}

export interface SchoolTransportLink {
  id: string;
  schoolId: string;
  serviceId: string;
  providerId: string;
  routeName: string;
  providerName: string;
  status: "ACTIVE" | "INACTIVE";
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface SchoolDashboardStats {
  students: number;
  teachers: number;
  attendanceMarked: number;
  attendancePresent: number;
  pendingHomework: number;
  upcomingExams: number;
  outstandingFees: number;
  activeRoutes: number;
}
