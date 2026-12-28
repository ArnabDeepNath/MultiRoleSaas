import {
  LayoutDashboard,
  Search,
  Bus,
  ShoppingCart,
  Briefcase,
  CreditCard,
  Gift,
  MapPin,
  UserCircle,
  Users,
  Settings,
  BarChart3,
  Wallet,
  FileText,
  School,
  GraduationCap,
  Bell,
  Calendar,
  ClipboardCheck,
  BookOpen,
  Megaphone,
  Building2,
  type LucideIcon,
} from "lucide-react";
import { UserRole } from "@/types";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

function normalizeRole(role: UserRole | null | undefined): UserRole | null {
  if (role === "TEACHER" || role === "TRANSPORTER") return "SERVICE_PROVIDER";
  return role ?? null;
}

/** Full navigation list per role (sidebar + mobile drawer). */
export function getNavItems(role: UserRole | null, providerType?: string): NavItem[] {
  const normalizedRole = normalizeRole(role);
  if (normalizedRole === "STUDENT") {
    return [
      { label: "Home", href: "/student/dashboard", icon: LayoutDashboard },
      { label: "Tutors & Institutions", href: "/student/dashboard/tutors", icon: Search },
      { label: "My School", href: "/student/dashboard/school", icon: School },
      { label: "Availed Services", href: "/student/dashboard/requests", icon: GraduationCap },
      { label: "School Transport", href: "/student/dashboard/transport", icon: Bus },
      { label: "Marketplace", href: "/student/dashboard/marketplace", icon: ShoppingCart },
      { label: "Job Board", href: "/student/dashboard/jobs", icon: Briefcase },
      { label: "Payments", href: "/student/dashboard/payments", icon: CreditCard },
      { label: "Rewards", href: "/student/dashboard/rewards", icon: Gift },
      { label: "GPS Tracking", href: "/student/dashboard/tracking", icon: MapPin },
      { label: "Account", href: "/student/dashboard/account", icon: UserCircle },
    ];
  }

  if (normalizedRole === "PARENT") {
    return [
      { label: "Family Overview", href: "/parent/dashboard", icon: LayoutDashboard },
      { label: "My Children", href: "/parent/dashboard/children", icon: Users },
      { label: "Find Tutors / Institutions", href: "/parent/dashboard/tutors", icon: Search },
      { label: "School Transport", href: "/parent/dashboard/transport", icon: Bus },
      { label: "My School", href: "/parent/dashboard/school", icon: School },
      { label: "School Updates", href: "/parent/dashboard/school-updates", icon: Bell },
      { label: "Learning & Services", href: "/parent/dashboard/services", icon: GraduationCap },
      { label: "Marketplace", href: "/parent/dashboard/marketplace", icon: ShoppingCart },
      { label: "Payments", href: "/parent/dashboard/payments", icon: CreditCard },
      { label: "Rewards", href: "/parent/dashboard/rewards", icon: Gift },
      { label: "Notifications", href: "/parent/dashboard/notifications", icon: Bell },
      { label: "Account", href: "/parent/dashboard/account", icon: UserCircle },
    ];
  }

  if (normalizedRole === "SERVICE_PROVIDER") {
    return [
      { label: "Dashboard", href: "/provider/dashboard", icon: LayoutDashboard },
      { label: "My Services", href: "/provider/dashboard/services", icon: Briefcase },
      { label: "Requests", href: "/provider/dashboard/requests", icon: Users },
      { label: "Earnings", href: "/provider/dashboard/earnings", icon: Wallet },
      { label: "Lead Generator", href: "/provider/dashboard/leads", icon: Users },
      { label: "Documents & Verification", href: "/provider/dashboard/documents", icon: FileText },
      ...((providerType === "TRANSPORTER" || role === "TRANSPORTER") ? [
        { label: "Transport Console", href: "/provider/dashboard/transport", icon: Bus },
        { label: "GPS Check-in", href: "/provider/dashboard/checkin", icon: MapPin },
        { label: "Driver Assignments", href: "/provider/dashboard/drivers", icon: Users },
      ] : [{ label: "School Updates", href: "/provider/dashboard/school-updates", icon: School }]),
      ...((providerType === "TEACHER" || providerType === "INSTITUTION" || role === "TEACHER") ? [
        { label: "School Workspace", href: "/school/dashboard", icon: Building2 },
      ] : []),
      { label: "Profile", href: "/provider/dashboard/profile", icon: UserCircle },
    ];
  }

  if (normalizedRole === "SCHOOL_ADMIN") {
    return [
      { label: "School Overview", href: "/school/dashboard", icon: LayoutDashboard },
      { label: "People & Admissions", href: "/school/dashboard/people", icon: Users },
      { label: "Academic Setup", href: "/school/dashboard/academics", icon: GraduationCap },
      { label: "Attendance", href: "/school/dashboard/attendance", icon: ClipboardCheck },
      { label: "Timetable", href: "/school/dashboard/timetable", icon: Calendar },
      { label: "Homework", href: "/school/dashboard/homework", icon: BookOpen },
      { label: "Exams & Grades", href: "/school/dashboard/exams", icon: FileText },
      { label: "School Fees", href: "/school/dashboard/fees", icon: CreditCard },
      { label: "Announcements", href: "/school/dashboard/announcements", icon: Megaphone },
      { label: "Transport & Providers", href: "/school/dashboard/transport", icon: Bus },
      { label: "Reports", href: "/school/dashboard/reports", icon: BarChart3 },
      { label: "School Settings", href: "/school/dashboard/settings", icon: Settings },
    ];
  }

  if (normalizedRole === "SUPER_ADMIN") {
    return [
      { label: "Overview", href: "/admin/dashboard", icon: LayoutDashboard },
      { label: "User Management", href: "/admin/dashboard/users", icon: Users },
      { label: "Provider Verification", href: "/admin/dashboard/verification", icon: FileText },
      { label: "School Verification", href: "/admin/dashboard/schools", icon: School },
      { label: "Subscription Plans", href: "/admin/dashboard/subscriptions", icon: CreditCard },
      { label: "Escrow & Commissions", href: "/admin/dashboard/escrow", icon: Wallet },
      { label: "Site Settings", href: "/admin/dashboard/settings", icon: Settings },
      { label: "System Reports", href: "/admin/dashboard/reports", icon: BarChart3 },
      { label: "Activity Logs", href: "/admin/dashboard/logs", icon: FileText },
    ];
  }

  if (role === "DRIVER") return [{ label: "Driver Console", href: "/driver/dashboard", icon: Bus }];
  return [{ label: "Home", href: "/", icon: LayoutDashboard }];
}

/** Primary destinations for the mobile bottom tab bar (a "Menu" tab is appended by the tab bar itself). */
export function getMobileTabItems(role: UserRole | null): NavItem[] {
  if (role === "DRIVER") return [{ label: "Trip", href: "/driver/dashboard", icon: Bus }];
  const normalizedRole = normalizeRole(role);

  if (normalizedRole === "STUDENT") {
    return [
      { label: "Home", href: "/student/dashboard", icon: LayoutDashboard },
      { label: "Transport", href: "/student/dashboard/transport", icon: Bus },
      { label: "Tutors", href: "/student/dashboard/tutors", icon: Search },
      { label: "Market", href: "/student/dashboard/marketplace", icon: ShoppingCart },
    ];
  }

  if (normalizedRole === "PARENT") {
    return [
      { label: "Home", href: "/parent/dashboard", icon: LayoutDashboard },
      { label: "Children", href: "/parent/dashboard/children", icon: Users },
      { label: "Transport", href: "/parent/dashboard/transport", icon: Bus },
      { label: "Services", href: "/parent/dashboard/services", icon: GraduationCap },
    ];
  }

  if (normalizedRole === "SERVICE_PROVIDER") {
    return [
      { label: "Home", href: "/provider/dashboard", icon: LayoutDashboard },
      { label: "Services", href: "/provider/dashboard/services", icon: Briefcase },
      { label: "Requests", href: "/provider/dashboard/requests", icon: Users },
      { label: "Earnings", href: "/provider/dashboard/earnings", icon: Wallet },
    ];
  }

  if (normalizedRole === "SCHOOL_ADMIN") {
    return [
      { label: "Home", href: "/school/dashboard", icon: LayoutDashboard },
      { label: "People", href: "/school/dashboard/people", icon: Users },
      { label: "Attendance", href: "/school/dashboard/attendance", icon: ClipboardCheck },
      { label: "Fees", href: "/school/dashboard/fees", icon: CreditCard },
    ];
  }

  if (normalizedRole === "SUPER_ADMIN") {
    return [
      { label: "Home", href: "/admin/dashboard", icon: LayoutDashboard },
      { label: "Users", href: "/admin/dashboard/users", icon: Users },
      { label: "Plans", href: "/admin/dashboard/subscriptions", icon: CreditCard },
      { label: "Reports", href: "/admin/dashboard/reports", icon: BarChart3 },
    ];
  }

  return [{ label: "Home", href: "/", icon: LayoutDashboard }];
}

export function getDashboardLink(role: UserRole | null | undefined): string {
  if (role === "DRIVER") return "/driver/dashboard";
  const normalizedRole = normalizeRole(role);
  if (normalizedRole === "SUPER_ADMIN") return "/admin/dashboard";
  if (normalizedRole === "SCHOOL_ADMIN") return "/school/dashboard";
  if (normalizedRole === "SERVICE_PROVIDER") return "/provider/dashboard";
  if (normalizedRole === "STUDENT") return "/student/dashboard";
  if (normalizedRole === "PARENT") return "/parent/dashboard";
  return "/";
}
