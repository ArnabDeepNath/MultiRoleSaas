import type { DriverAssignmentType, EscrowTransaction, LeadProfile, Service, StudentProfile, SubscriptionAudience, SubscriptionConfig, UserProfile, UserRole } from "@/types";

export function isTeacherProvider(user: { role: UserRole; providerType?: string }): boolean {
  return user.role === "TEACHER" || user.providerType === "TEACHER";
}

/** Paid teacher subscriptions include direct customer contact access; the free tier never does. */
export function hasPaidTeacherContactAccess(user: {
  role: UserRole;
  providerType?: string;
  paymentStatus: UserProfile["paymentStatus"];
  subscriptionPlan?: UserProfile["subscriptionPlan"];
}): boolean {
  return isTeacherProvider(user) && user.paymentStatus === "COMPLETED" &&
    Boolean(user.subscriptionPlan && user.subscriptionPlan !== "FREE_PROVIDER");
}

export function isCustomerLeadRole(role: UserRole): boolean {
  return role === "STUDENT" || role === "PARENT";
}

/** Teachers and transporters generate customer leads, never leads for competing providers. */
export function providerCanReceiveLead(
  provider: { uid: string; role: UserRole; providerType?: string },
  lead: Pick<LeadProfile, "uid" | "role">
): boolean {
  if (lead.uid === provider.uid || lead.role === "SUPER_ADMIN") return false;
  if (isTeacherProvider(provider) || provider.role === "TRANSPORTER" || provider.providerType === "TRANSPORTER") {
    return isCustomerLeadRole(lead.role);
  }
  return lead.role !== "DRIVER";
}

export function serviceDriverSlots(service: Pick<Service,
  "primaryDriverId" | "primaryDriverName" | "secondaryDriverId" | "secondaryDriverName"
>): { driverId: string; driverName: string; assignmentType: DriverAssignmentType }[] {
  const slots: { driverId: string; driverName: string; assignmentType: DriverAssignmentType }[] = [];
  if (service.primaryDriverId) slots.push({
    driverId: service.primaryDriverId,
    driverName: service.primaryDriverName || "Primary driver",
    assignmentType: "PRIMARY",
  });
  if (service.secondaryDriverId && service.secondaryDriverId !== service.primaryDriverId) slots.push({
    driverId: service.secondaryDriverId,
    driverName: service.secondaryDriverName || "Secondary driver",
    assignmentType: "SECONDARY",
  });
  return slots;
}

/** Includes driver and service so a student can have distinct primary and secondary assignments. */
export function driverAssignmentId(providerId: string, serviceId: string | undefined, studentId: string, driverId: string): string {
  return [providerId, serviceId || "manual", studentId, driverId].join("_");
}

export function subscriptionAudience(user: UserProfile & { providerType?: string }): SubscriptionAudience | null {
  if (user.role === "PARENT" || user.role === "STUDENT") return user.role;
  if (user.role === "SCHOOL_ADMIN") return "INSTITUTION";
  if (user.role === "TEACHER" || user.role === "TRANSPORTER") return user.role;
  if (user.role === "SERVICE_PROVIDER" && ["TEACHER", "TRANSPORTER", "INSTITUTION"].includes(user.providerType || "")) {
    return user.providerType as SubscriptionAudience;
  }
  return null;
}

export function plansForAudience(plans: SubscriptionConfig[], audience: SubscriptionAudience): SubscriptionConfig[] {
  // Legacy plans remain valid for existing subscribers, but are not sold as role-specific plans.
  return plans.filter((plan) => plan.audience === audience && plan.active === true);
}

export function monthlyRevenue(transactions: EscrowTransaction[], now = new Date()): number {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  return transactions.filter((tx) => tx.status === "RELEASED" && tx.releasedAt !== undefined && tx.releasedAt >= start && tx.releasedAt < end)
    .reduce((sum, tx) => sum + tx.amount - tx.commission, 0);
}

export function hasTransport(services: Service[], child?: StudentProfile): boolean {
  return child?.active !== false && services.some((service) => service.providerType === "TRANSPORTER");
}

export function validDateOfBirth(value: string, today = new Date()): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  const local = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return !Number.isNaN(date.getTime()) && local === value && date <= today;
}

export function contactEmail(user: { email?: string; isManagedChild?: boolean }): string {
  return user.isManagedChild || user.email?.endsWith("@student.omnistud.internal") ? "No contact email provided" : user.email || "Not provided";
}

export function matchesServiceFilters(service: Service, filters: { state: string; city: string; area: string; rating: string }): boolean {
  const normalize = (value: string) => value.trim().toLowerCase();
  const district = service.district || service.city || service.providerCity || "";
  const legacyLocation = service.location || "";
  return (!filters.state || normalize(service.state || "") === normalize(filters.state) || normalize(legacyLocation).includes(normalize(filters.state))) &&
    (!filters.city || normalize(district) === normalize(filters.city) || normalize(legacyLocation).includes(normalize(filters.city))) &&
    (!filters.area || normalize(`${service.address || ""} ${service.area || ""} ${legacyLocation}`).includes(normalize(filters.area))) &&
    (!filters.rating || (service.rating ?? 0) >= Number(filters.rating));
}
