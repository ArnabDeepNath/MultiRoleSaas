import { db, storage, ensureFirebaseInit } from "@/lib/firebase";
import { addDoc, collection, doc, getDocs, query, where, updateDoc, writeBatch } from "firebase/firestore";
import { ref, uploadBytes, getBlob } from "firebase/storage";
import type { ProviderDocument, ProviderLead, SchoolUpdate, DriverAssignment } from "@/types";
import type { SubscriptionConfig, SubscriptionBilling } from "@/types";
import { getDoc } from "firebase/firestore";

function ready() { if (!ensureFirebaseInit()) throw new Error("Firebase configuration is missing."); }

export async function getProviderDocuments(providerId: string): Promise<ProviderDocument[]> {
  ready(); const snap = await getDocs(query(collection(db, "providerDocuments"), where("providerId", "==", providerId)));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as ProviderDocument);
}

export async function uploadProviderDocument(providerId: string, file: File, category: string) {
  ready();
  if (!category.trim()) throw new Error("Enter a document category.");
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Upload PDF, JPG or PNG files up to 5 MB.");
  const document = doc(collection(db, "providerDocuments"));
  const storagePath = `provider-documents/${providerId}/${document.id}`;
  await uploadBytes(ref(storage, storagePath), file, { contentType: file.type });
  const payload = { providerId, name: file.name, category: category.trim(), storagePath, createdAt: Date.now() };
  const batch = writeBatch(db);
  batch.set(document, payload);
  batch.update(doc(db, "users", providerId), { verificationStatus: "PENDING", isVerified: false, updatedAt: Date.now() });
  await batch.commit();
  return { ...payload, id: document.id } as ProviderDocument;
}

export async function openProviderDocument(document: ProviderDocument) {
  ready();
  const blob = document.storagePath.startsWith("demo://")
    ? new Blob([
        "OmniStud demo verification document\n\nThis fixture represents a teacher qualification document for testing the admin approval workflow. It is not a real credential.",
      ], { type: "text/plain" })
    : await getBlob(ref(storage, document.storagePath));
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a"); link.href = url; link.download = document.name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function reviewProvider(providerId: string, status: "VERIFIED" | "REJECTED", reason: string) {
  ready();
  if (status === "REJECTED" && !reason.trim()) throw new Error("Enter a rejection reason.");
  if (status === "VERIFIED" && !(await getProviderDocuments(providerId)).length) throw new Error("No uploaded documents to verify.");
  await updateDoc(doc(db, "users", providerId), { verificationStatus: status, isVerified: status === "VERIFIED", verificationReason: reason.trim(), updatedAt: Date.now() });
}

export async function getProviderLeads(providerId: string): Promise<ProviderLead[]> {
  ready(); const snap = await getDocs(query(collection(db, "providerLeads"), where("providerId", "==", providerId)));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as ProviderLead).sort((a, b) => b.createdAt - a.createdAt);
}

export async function createProviderLead(data: Omit<ProviderLead, "id" | "status" | "createdAt">) {
  ready(); if (!data.message.trim()) throw new Error("Enter your enquiry.");
  await addDoc(collection(db, "providerLeads"), { ...data, status: "NEW", createdAt: Date.now() });
}

export async function updateLeadStatus(id: string, status: ProviderLead["status"]) {
  ready(); await updateDoc(doc(db, "providerLeads", id), { status });
}

export async function getSchoolUpdates(schools?: string[]): Promise<SchoolUpdate[]> {
  ready(); if (schools && !schools.length) return [];
  const results: SchoolUpdate[] = [];
  const groups = schools ? [...new Set(schools)].map(school => query(collection(db, "schoolUpdates"), where("school", "==", school))) : [collection(db, "schoolUpdates")];
  for (const group of groups) { const snap = await getDocs(group); results.push(...snap.docs.map(d => ({ ...d.data(), id: d.id }) as SchoolUpdate)); }
  return results.sort((a, b) => b.createdAt - a.createdAt);
}

export async function postSchoolUpdate(data: Omit<SchoolUpdate, "id" | "createdAt">) {
  ready(); if (![data.title, data.school, data.content].every(v => v.trim())) throw new Error("School, title and content are required.");
  await addDoc(collection(db, "schoolUpdates"), { ...data, createdAt: Date.now() });
}

export async function getSchoolUpdatesByAuthor(authorId: string): Promise<SchoolUpdate[]> {
  ready();
  const snap = await getDocs(query(collection(db, "schoolUpdates"), where("authorId", "==", authorId)));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as SchoolUpdate).sort((a, b) => b.createdAt - a.createdAt);
}

export async function getSchoolUpdatesBySchoolId(schoolId: string): Promise<SchoolUpdate[]> {
  ready();
  const snap = await getDocs(query(collection(db, "schoolUpdates"), where("schoolId", "==", schoolId)));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as SchoolUpdate).sort((a, b) => b.createdAt - a.createdAt);
}

export async function postOfficialSchoolUpdate(data: Omit<SchoolUpdate, "id" | "createdAt" | "schoolId" | "official"> & { schoolId: string; official: boolean }) {
  ready();
  if (![data.title, data.school, data.content].every(v => v.trim())) throw new Error("School, title and content are required.");
  const document = await addDoc(collection(db, "schoolUpdates"), { ...data, createdAt: Date.now() });
  const { getSchoolMemberships } = await import("@/lib/services/school");
  const { createNotification } = await import("@/lib/services/services");
  // Only school admins may enumerate the full member directory. Teacher posts
  // remain valid even when member-notification fan-out is not permitted.
  const members = await getSchoolMemberships(data.schoolId).catch(() => []);
  await Promise.all(members.filter(member => member.status === "ACTIVE" && member.userId !== data.authorId).map(member => createNotification({
    userId: member.userId,
    title: data.official ? `School notice: ${data.title}` : `Teacher update: ${data.title}`,
    message: `${data.school}: ${data.content.slice(0, 180)}`,
    type: "INFO",
  })));
  return document.id;
}

export async function getDriverAssignments(id: string, field: "driverId" | "providerId"): Promise<DriverAssignment[]> {
  ready(); const snap = await getDocs(query(collection(db, "driverAssignments"), where(field, "==", id)));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as DriverAssignment);
}

export async function provisionDriverAccount(driverUid: string, transporterUid: string) {
  ready();
  const [driver, transporter] = await Promise.all([getDoc(doc(db, "users", driverUid)), getDoc(doc(db, "users", transporterUid))]);
  if (!driver.exists() || driver.data().role === "SUPER_ADMIN") throw new Error("Choose an existing non-admin account registered by the driver.");
  if (transporter.data()?.providerType !== "TRANSPORTER" && transporter.data()?.role !== "TRANSPORTER") throw new Error("Choose a transporter account.");
  await updateDoc(driver.ref, { role: "DRIVER", transporterId: transporterUid, updatedAt: Date.now() });
}

export async function completeDemoSubscription(userId: string, plan: SubscriptionConfig, billing: SubscriptionBilling) {
  ready(); if (!plan.id || !plan.active) throw new Error("This plan is unavailable.");
  const latest = await getDoc(doc(db, "subscriptionPlans", plan.id));
  if (!latest.exists() || !latest.data().active || latest.data().audience !== plan.audience || latest.data().monthlyPrice !== plan.monthlyPrice || latest.data().yearlyPrice !== plan.yearlyPrice) throw new Error("This plan has changed. Reload and select an available plan.");
  const { subscriptionAudience } = await import("@/lib/feature-utils");
  const user = await getDoc(doc(db, "users", userId));
  if (!user.exists() || subscriptionAudience(user.data() as import("@/types").UserProfile) !== plan.audience) throw new Error("This plan does not apply to your account role.");
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "payments")), { userId, amount: billing === "MONTHLY" ? plan.monthlyPrice : plan.yearlyPrice, status: "COMPLETED", createdAt: Date.now(), paymentMethod: "Demo Gateway", plan: plan.plan, planId: plan.id, billing });
  batch.update(doc(db, "users", userId), { subscriptionPlan: plan.plan, subscriptionPlanId: plan.id, subscriptionBilling: billing, paymentStatus: "COMPLETED", updatedAt: Date.now() });
  await batch.commit();
}

export async function publishDriverLocation(assignment: DriverAssignment, coords: { lat: number; lng: number }) {
  ready(); const { setDoc } = await import("firebase/firestore");
  await setDoc(doc(db, "driverLiveLocations", assignment.id), { ...coords, driverId: assignment.driverId, providerId: assignment.providerId, studentId: assignment.studentId, parentId: assignment.parentId, active: true, updatedAt: Date.now() });
}

export async function stopDriverLocation(id: string) {
  ready(); const target = doc(db, "driverLiveLocations", id);
  if ((await getDoc(target)).exists()) await updateDoc(target, { active: false, updatedAt: Date.now() });
}

export async function syncLegacyServiceAccess(): Promise<number> {
  ready(); const requests = await getDocs(collection(db, "serviceRequests"));
  for (const request of requests.docs) {
    const data = request.data();
    const [student, service] = await Promise.all([getDoc(doc(db, "users", data.studentId)), getDoc(doc(db, "services", data.serviceId))]);
    if (!student.exists() || !service.exists()) continue;
    const batch = writeBatch(db);
    batch.set(doc(db, "serviceAccess", `${data.providerId}_${data.studentId}`), { providerId: data.providerId, studentId: data.studentId, parentId: student.data().parentId || "", requestId: request.id, status: data.status }, { merge: true });
    if (student.data().parentId && service.data().providerType === "TRANSPORTER" && data.status === "APPROVED") batch.set(doc(db, "transportAccess", `${data.providerId}_${student.data().parentId}`), { providerId: data.providerId, studentId: data.studentId, parentId: student.data().parentId, requestId: request.id }, { merge: true });
    await batch.commit();
  }
  return requests.size;
}