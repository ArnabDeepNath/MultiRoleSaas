import { db, ensureFirebaseInit } from "@/lib/firebase";
import { collection, doc, getDocs, query, updateDoc, where, writeBatch } from "firebase/firestore";
import type { DriverAssignment, Service, ServiceProviderProfile, SchoolTransportLink } from "@/types";
import type { TransportCheckIn } from "@/lib/services/transport";
import { getAllServices } from "@/lib/services/services";
import { getUserById } from "@/lib/services/users";

function ready() {
  if (!ensureFirebaseInit()) throw new Error("Firebase configuration is missing.");
}

export async function getVerifiedTransporterServices(): Promise<Service[]> {
  const services = (await getAllServices()).filter((service) => service.providerType === "TRANSPORTER");
  const checks = await Promise.all(services.map(async (service) => {
    const provider = await getUserById(service.providerId).catch(() => null) as ServiceProviderProfile | null;
    return provider?.verificationStatus === "VERIFIED" ? service : null;
  }));
  return checks.filter((service): service is Service => Boolean(service));
}

export async function getSchoolTransportLinks(schoolId: string): Promise<SchoolTransportLink[]> {
  ready();
  const snap = await getDocs(query(collection(db, "schoolTransportLinks"), where("schoolId", "==", schoolId)));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as SchoolTransportLink)
    .sort((a, b) => a.routeName.localeCompare(b.routeName));
}

export async function linkSchoolTransport(schoolId: string, service: Service, adminId: string): Promise<SchoolTransportLink> {
  ready();
  const provider = await getUserById(service.providerId) as ServiceProviderProfile | null;
  if (service.providerType !== "TRANSPORTER" || provider?.verificationStatus !== "VERIFIED") {
    throw new Error("Only administrator-verified transporters can be connected to a school.");
  }
  const id = `${schoolId}_${service.id}`;
  const now = Date.now();
  const value: SchoolTransportLink = {
    id,
    schoolId,
    serviceId: service.id,
    providerId: service.providerId,
    routeName: service.route || service.name,
    providerName: service.providerName || provider.displayName,
    status: "ACTIVE",
    createdBy: adminId,
    createdAt: now,
    updatedAt: now,
  };
  await writeBatch(db).set(doc(db, "schoolTransportLinks", id), value).commit();
  return value;
}

export async function setSchoolTransportLinkStatus(link: SchoolTransportLink, status: SchoolTransportLink["status"]): Promise<void> {
  ready();
  await updateDoc(doc(db, "schoolTransportLinks", link.id), { status, updatedAt: Date.now() });
}

export async function getSchoolTransportActivity(links: SchoolTransportLink[]): Promise<{ assignments: DriverAssignment[]; checkIns: TransportCheckIn[] }> {
  ready();
  const activeLinks = links.filter((link) => link.status === "ACTIVE");
  const assignmentGroups = await Promise.all(activeLinks.map(async (link) => {
    const snap = await getDocs(query(collection(db, "driverAssignments"), where("serviceId", "==", link.serviceId)));
    return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as DriverAssignment);
  }));
  const assignments = assignmentGroups.flat().filter((assignment) => assignment.active);
  const checkInGroups = await Promise.all(assignments.slice(0, 30).map(async (assignment) => {
    const snap = await getDocs(query(collection(db, "transportCheckIns"), where("assignmentId", "==", assignment.id)));
    return snap.docs.map((item) => ({ id: item.id, ...item.data() }) as TransportCheckIn);
  }));
  return {
    assignments,
    checkIns: checkInGroups.flat().sort((a, b) => b.timestamp - a.timestamp).slice(0, 30),
  };
}
