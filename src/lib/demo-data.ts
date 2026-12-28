import { FirebaseApp, getApps, initializeApp } from "firebase/app";
import {
  Auth,
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import {
  doc,
  Firestore,
  getDoc,
  getFirestore,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { ensureFirebaseInit, getFirebaseConfig } from "./firebase";
import { omitUndefinedFields } from "@/lib/utils";
import { AppSettings, EscrowTransaction, Service, ServiceRequest, SubscriptionConfig, UserProfile } from "@/types";
import { driverAssignmentId } from "@/lib/feature-utils";

export const DEMO_CREDENTIALS = {
  admin: { email: "admin@omnistud.com", password: "demo123", name: "OmniStud Admin" },
  teacher: { email: "teacher@omnistud.com", password: "demo123", name: "Demo Teacher" },
  transporter: { email: "transporter@omnistud.com", password: "demo123", name: "Demo Transporter" },
  student: { email: "student@omnistud.com", password: "demo123", name: "Demo Student" },
  parent: { email: "parent@omnistud.com", password: "demo123", name: "Demo Parent" },
  driver: { email: "driver@omnistud.com", password: "demo123", name: "Demo Driver" },
  school: { email: "school@omnistud.com", password: "demo123", name: "Demo School Admin" },
};

export const DEFAULT_ADMIN_KEY = "ADMIN123";

const DEMO_COORDINATES: Record<DemoRole, { lat: number; lng: number }> = {
  admin: { lat: 26.1445, lng: 91.7362 },
  teacher: { lat: 26.145, lng: 91.7368 },
  transporter: { lat: 26.146, lng: 91.737 },
  student: { lat: 26.1448, lng: 91.7365 },
  parent: { lat: 26.1452, lng: 91.736 },
  driver: { lat: 26.1454, lng: 91.7364 },
  school: { lat: 26.1451, lng: 91.7362 },
};

export const TEACHER_SUBSCRIPTION_PLAN: SubscriptionConfig = {
  id: "TEACHER_BASIC",
  audience: "TEACHER",
  active: true,
  plan: "BASIC",
  name: "Teacher Contact Access",
  monthlyPrice: 99,
  yearlyPrice: 999,
  features: ["Create a Teacher account", "Post tuition services", "View student/parent phone and email", "No coin charge for lead contacts"],
  entitlements: ["CUSTOMER_CONTACT_ACCESS"],
  popular: true,
  color: "#DC2626",
};

export const SUBSCRIPTION_PLANS = [
  {
    plan: "BASIC",
    name: "OmniBasic Student",
    monthlyPrice: 15,
    yearlyPrice: 144,
    features: ["Search for tutors", "View basic transport routes", "Access book marketplace"],
    color: "#DC2626",
  },
  {
    plan: "PRO",
    name: "OmniPro Family",
    monthlyPrice: 30,
    yearlyPrice: 288,
    features: ["All Basic features", "Unlimited tutor searches", "Live GPS transport tracking", "Ad-free marketplace listings", "Priority booking"],
    popular: true,
    color: "#f59e0b",
  },
  {
    plan: "ENTERPRISE",
    name: "OmniSchool Partner",
    monthlyPrice: 200,
    yearlyPrice: 1920,
    features: ["School-wide access", "Bulk accounts", "Integrated school transport", "Administrative dashboard", "Custom feature requests"],
    color: "#7c3aed",
  },
];

type DemoRole = keyof typeof DEMO_CREDENTIALS;
type DemoCreds = (typeof DEMO_CREDENTIALS)[DemoRole];

// ---------------------------------------------------------------------------
// Secondary Firebase app used exclusively for demo seeding.
//
// Seeding must NEVER touch the primary `auth` instance: signIn / createUser
// calls fire `onAuthStateChanged` on the shared auth, which previously
// hijacked the real user's session (auto-login as a demo user on the login
// page, random account flips after logout). A secondary, named app gets its
// own isolated Auth + Firestore pipeline, so the main app's auth state is
// left completely untouched. The secondary auth also uses in-memory
// persistence so no demo session is ever written to browser storage.
// ---------------------------------------------------------------------------

const SEED_APP_NAME = "omnistud-demo-seeder";

let seedApp: FirebaseApp | null = null;
let seedAuth: Auth | null = null;
let seedDb: Firestore | null = null;

async function getSeedContext(): Promise<{ auth: Auth; db: Firestore }> {
  if (!ensureFirebaseInit()) {
    throw new Error("Firebase is not initialized; cannot seed demo data.");
  }
  const config = getFirebaseConfig();
  if (!config.apiKey) {
    throw new Error("Firebase config is missing; cannot seed demo data.");
  }

  if (!seedApp) {
    seedApp =
      getApps().find((existing) => existing.name === SEED_APP_NAME) ??
      initializeApp(config, SEED_APP_NAME);
  }
  if (!seedAuth) {
    seedAuth = getAuth(seedApp);
    // Never persist demo-seed sessions to browser storage.
    await setPersistence(seedAuth, inMemoryPersistence);
  }
  if (!seedDb) {
    seedDb = getFirestore(seedApp);
  }
  return { auth: seedAuth, db: seedDb };
}

/**
 * Signs in as the demo user on the SECONDARY auth, creating the account when
 * it does not exist yet. Returns the uid, or null when the account already
 * exists with a different password (e.g. changed through the demo UI).
 *
 * NOTE: on success the secondary auth stays signed in as this user, which is
 * required for the profile write below (rules: users.create needs isOwner).
 */
async function ensureDemoUser(seedAuth: Auth, creds: DemoCreds): Promise<string | null> {
  try {
    const credential = await signInWithEmailAndPassword(seedAuth, creds.email, creds.password);
    return credential.user.uid;
  } catch {
    // Account does not exist yet (or the password no longer matches) - try creating it.
  }

  try {
    const newUser = await createUserWithEmailAndPassword(seedAuth, creds.email, creds.password);
    await updateProfile(newUser.user, { displayName: creds.name });
    return newUser.user.uid;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/email-already-in-use") {
      console.warn(
        `[demo-seed] ${creds.email} already exists with a different password. Skipping this demo user.`
      );
      return null;
    }
    throw err;
  }
}

async function upsertDemoProfile(
  seedDb: Firestore,
  role: DemoRole,
  uid: string,
  creds: DemoCreds
): Promise<void> {
  const userRef = doc(seedDb, "users", uid);
  const userSnap = await getDoc(userRef);

  const baseProfile: Partial<UserProfile> = {
    uid,
    email: creds.email,
    displayName: creds.name,
    paymentStatus: "COMPLETED",
    subscriptionPlan:
      role === "parent" ? "PRO" : role === "student" ? "BASIC" : role === "admin" || role === "school" ? "ENTERPRISE" : "PRO",
    subscriptionBilling: "MONTHLY",
    ...(role === "teacher" ? { subscriptionPlanId: "TEACHER_BASIC" } : {}),
    isDemo: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    phoneNumber: "+91 98765 43210",
    address: "Guwahati, Assam, India",
    city: "Guwahati",
    state: "Assam",
    country: "India",
    pincode: "781001",
    district: "Kamrup Metropolitan",
    ...DEMO_COORDINATES[role],
    locationCapturedAt: Date.now(),
  };

  if (!userSnap.exists()) {
    if (role === "admin") {
      await setDoc(userRef, {
        ...baseProfile,
        role: "SUPER_ADMIN",
      });
    } else if (role === "teacher") {
      await setDoc(userRef, {
        ...baseProfile,
        role: "SERVICE_PROVIDER",
        providerType: "TEACHER",
        bio: "Experienced Mathematics and Science teacher with 10+ years of experience.",
        rating: 4.8,
        services: [],
        earnings: 45000,
        institutionName: "Guwahati Prep Academy",
        verificationStatus: "PENDING",
        isVerified: false,
      });
    } else if (role === "transporter") {
      await setDoc(userRef, {
        ...baseProfile,
        role: "SERVICE_PROVIDER",
        providerType: "TRANSPORTER",
        bio: "Reliable school transport service with GPS tracking.",
        rating: 4.6,
        services: [],
        earnings: 32000,
        vehicleType: "School Bus",
        vehicleNumber: "AS-01-AB-1234",
        licenseNumber: "DL-1234567890",
        verificationStatus: "VERIFIED",
        isVerified: true,
      });
    } else if (role === "school") {
      await setDoc(userRef, {
        ...baseProfile,
        role: "SCHOOL_ADMIN",
        schoolId: "demo_school",
      });
    } else if (role === "student") {
      await setDoc(userRef, {
        ...baseProfile,
        role: "STUDENT",
        assignedServices: [],
        grade: "Grade 5",
        school: "Guwahati Prep School",
        board: "CBSE",
      });
    } else if (role === "parent" || role === "driver") {
      // Driver access is granted by the admin phase after the ordinary account exists.
      await setDoc(userRef, {
        ...baseProfile,
        role: "PARENT",
        children: [],
      });
    }
  } else {
    await updateDoc(userRef, {
      paymentStatus: "COMPLETED",
      isDemo: true,
      lat: baseProfile.lat,
      lng: baseProfile.lng,
      locationCapturedAt: Date.now(),
      updatedAt: Date.now(),
    });
  }
}

let seedPromise: Promise<void> | null = null;

/**
 * Seeds demo users and demo data. Safe to call on every app load:
 * - runs on a SECONDARY Firebase app, so it never touches the real auth session
 * - uses deterministic document ids, so re-runs never create duplicates
 * - concurrent calls share a single in-flight run
 */
export function seedDemoData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().finally(() => {
      seedPromise = null;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const { auth: seedAuth, db: seedDb } = await getSeedContext();

  const createdUsers: Record<string, string> = {};

  // Phase 1: ensure the demo Auth accounts exist and each one owns its
  // Firestore profile doc (rules: users.create requires isOwner).
  const entries = Object.entries(DEMO_CREDENTIALS) as Array<[DemoRole, DemoCreds]>;
  for (const [role, creds] of entries) {
    try {
      const uid = await ensureDemoUser(seedAuth, creds);
      if (!uid) continue;
      createdUsers[role] = uid;
      await upsertDemoProfile(seedDb, role, uid, creds);
    } catch (error) {
      console.error(`Error seeding ${role} demo user:`, error);
    }
  }

  // Phase 2: privileged seed data, written while signed in as the demo ADMIN
  // on the secondary auth (settings/plans/etc. are admin-only per the rules).
  try {
    await signInWithEmailAndPassword(
      seedAuth,
      DEMO_CREDENTIALS.admin.email,
      DEMO_CREDENTIALS.admin.password
    );
    await seedAdminData(seedDb, createdUsers);
  } catch (error) {
    console.warn("[demo-seed] Skipped admin-level demo data:", error);
  } finally {
    // Always leave the secondary auth signed out.
    await seedAuth.signOut().catch(() => undefined);
  }
}

async function seedAdminData(
  seedDb: Firestore,
  createdUsers: Record<string, string>
): Promise<void> {
  // Seed app settings if not present
  const settingsRef = doc(seedDb, "settings", "app_settings");
  const settingsSnap = await getDoc(settingsRef);
  if (!settingsSnap.exists()) {
    const defaultSettings: AppSettings = {
      registrationFee: 100,
      allowedServiceProviderTypes: ["teacher", "driver", "tutor", "institution"],
      maintenanceMode: false,
      adminKey: DEFAULT_ADMIN_KEY,
      providerFreePlanEnabled: false,
      defaultProviderCoins: 100,
      leadUnlockCost: 10,
    };
    await setDoc(settingsRef, defaultSettings);
  }

  // Seed subscription plans
  for (const plan of SUBSCRIPTION_PLANS) {
    const planRef = doc(seedDb, "subscriptionPlans", plan.plan);
    const planSnap = await getDoc(planRef);
    if (!planSnap.exists()) {
      await setDoc(planRef, plan);
    }
  }

  const teacherPlanRef = doc(seedDb, "subscriptionPlans", "TEACHER_BASIC");
  if (!(await getDoc(teacherPlanRef)).exists()) await setDoc(teacherPlanRef, TEACHER_SUBSCRIPTION_PLAN);

  if (createdUsers.transporter) {
    await updateDoc(doc(seedDb, "users", createdUsers.transporter), {
      verificationStatus: "VERIFIED",
      isVerified: true,
      updatedAt: Date.now(),
    });
  }
  if (createdUsers.driver && createdUsers.transporter) {
    await updateDoc(doc(seedDb, "users", createdUsers.driver), {
      role: "DRIVER",
      transporterId: createdUsers.transporter,
      updatedAt: Date.now(),
    });
  }
  if (createdUsers.teacher) {
    await setDoc(doc(seedDb, "providerDocuments", "demo_teacher_verification"), {
      providerId: createdUsers.teacher,
      name: "demo-teacher-qualification.txt",
      category: "Qualification (Demo)",
      storagePath: "demo://teacher-qualification",
      createdAt: Date.now(),
    });
  }

  // Link parent to student
  if (createdUsers.parent && createdUsers.student) {
    try {
      await updateDoc(doc(seedDb, "users", createdUsers.parent), {
        children: [createdUsers.student],
        updatedAt: Date.now(),
      });
      await updateDoc(doc(seedDb, "users", createdUsers.student), {
        parentId: createdUsers.parent,
        updatedAt: Date.now(),
      });
    } catch (error) {
      console.error("Error linking parent and student:", error);
    }
  }

  // Seed the public proximity directory separately from private contact details.
  for (const [role, uid] of Object.entries(createdUsers)) {
    if (role === "admin" || role === "driver" || role === "school") continue;
    const coordinates = DEMO_COORDINATES[role as DemoRole];
    await setDoc(doc(seedDb, "leadProfiles", uid), omitUndefinedFields({
      uid,
      displayName: DEMO_CREDENTIALS[role as DemoRole].name,
      role: role === "student" ? "STUDENT" : role === "parent" ? "PARENT" : "SERVICE_PROVIDER",
      providerType: role === "teacher" ? "TEACHER" : role === "transporter" ? "TRANSPORTER" : undefined,
      ...coordinates,
      state: "Assam",
      district: "Kamrup Metropolitan",
      city: "Guwahati",
      hasPhone: true,
      updatedAt: Date.now(),
    }), { merge: true });
    await setDoc(doc(seedDb, "leadContacts", uid), {
      uid,
      email: DEMO_CREDENTIALS[role as DemoRole].email,
      phoneNumber: "+91 98765 43210",
    }, { merge: true });
    if (role === "teacher" || role === "transporter") {
      await setDoc(doc(seedDb, "wallets", uid), { uid, balance: 100, lastUnlockId: "", updatedAt: Date.now() }, { merge: true });
    }
  }

  // Seed demo services (deterministic ids -> re-runs never duplicate).
  // `createdAt` is included so the docs appear in orderBy("createdAt") queries.
  const demoServices: Array<{ id: string; data: Omit<Service, "id"> & { createdAt: number } }> = [
    {
      id: "math_tutoring",
      data: {
        providerId: createdUsers.teacher || "teacher",
        name: "Math Tutoring - Grade 5",
        description: "Comprehensive mathematics tutoring for Grade 5 students covering arithmetic, geometry, and problem solving.",
        price: 2500,
        providerType: "TEACHER",
        category: "Tutoring",
        subject: "Mathematics",
        hobby: "Chess",
        location: "Guwahati",
        rating: 4.8,
        reviews: 24,
        createdAt: Date.now() - 172800000,
      },
    },
    {
      id: "science_class",
      data: {
        providerId: createdUsers.teacher || "teacher",
        name: "Science Class - Grade 5",
        description: "Interactive science classes with practical experiments and conceptual learning.",
        price: 2000,
        providerType: "TEACHER",
        category: "Tutoring",
        subject: "Science",
        hobby: "Robotics",
        location: "Guwahati",
        rating: 4.7,
        reviews: 18,
        createdAt: Date.now() - 172700000,
      },
    },
    {
      id: "bus_route_15",
      data: {
        providerId: createdUsers.transporter || "transporter",
        name: "School Bus Route #15",
        description: "Safe school transportation with GPS tracking, covering major areas of Guwahati.",
        price: 3500,
        providerType: "TRANSPORTER",
        category: "Transportation",
        route: "Guwahati Airport → Guwahati Prep School",
        vehicleType: "School Bus",
        location: "Guwahati",
        rating: 4.6,
        reviews: 32,
        createdAt: Date.now() - 172600000,
      },
    },
    {
      id: "van_route_3",
      data: {
        providerId: createdUsers.transporter || "transporter",
        name: "Van Route #3 - City Prep",
        description: "Door-to-door van service for City Prep School students with live tracking.",
        price: 2800,
        providerType: "TRANSPORTER",
        category: "Transportation",
        route: "Zoo Road → City Prep School",
        vehicleType: "Van",
        location: "Guwahati",
        rating: 4.5,
        reviews: 15,
        createdAt: Date.now() - 172500000,
      },
    },
    {
      id: "city_prep_institution",
      data: {
        providerId: createdUsers.teacher || "teacher",
        name: "City Prep Institution - Primary",
        description: "CBSE primary education with hobby clubs and day-boarding facilities.",
        price: 4500,
        providerType: "INSTITUTION",
        category: "School",
        school: "City Prep School",
        board: "CBSE",
        hobby: "Music",
        otherMaster: "Day Boarding",
        location: "Guwahati",
        rating: 4.7,
        reviews: 20,
        createdAt: Date.now() - 172400000,
      },
    },
  ];

  for (const service of demoServices) {
    service.data.isDemo = true;
    service.data.state = "Assam";
    service.data.city = "Guwahati";
    service.data.area = service.id === "science_class" ? "Beltola" : "Ulubari";
    service.data.providerEmail = service.data.providerType === "TRANSPORTER" ? DEMO_CREDENTIALS.transporter.email : DEMO_CREDENTIALS.teacher.email;
    if (service.id === "math_tutoring") { service.data.subject = "Mathematics"; service.data.teacherCategory = "SCHOOL_TEACHER"; }
    if (service.id === "science_class") { service.data.subject = "Science"; service.data.teacherCategory = "RETIRED_GOVT_SCHOOL_TEACHER"; }
    if (service.data.providerType === "TEACHER") {
      service.data.qualification = service.id === "math_tutoring" ? "M.Sc. Mathematics, B.Ed." : "M.Sc. Science, B.Ed.";
      service.data.teachingMode = service.id === "math_tutoring" ? "HOME_TUITION" : "ONLINE";
      service.data.gender = "FEMALE";
    }
    if (service.data.providerType === "TRANSPORTER") {
      service.data.school = service.id === "bus_route_15" ? "Guwahati Prep School" : "City Prep School";
      if (createdUsers.driver) {
        service.data.primaryDriverId = createdUsers.driver;
        service.data.primaryDriverName = DEMO_CREDENTIALS.driver.name;
      }
    }
    const serviceRef = doc(seedDb, "services", service.id);
    const serviceSnap = await getDoc(serviceRef);
    if (!serviceSnap.exists()) {
      await setDoc(serviceRef, service.data);
    } else {
      await updateDoc(serviceRef, {
        isDemo: true,
        state: service.data.state,
        city: service.data.city,
        area: service.data.area,
        providerEmail: service.data.providerEmail,
        ...(service.data.subject ? { subject: service.data.subject } : {}),
        ...(service.data.qualification ? { qualification: service.data.qualification } : {}),
        ...(service.data.teachingMode ? { teachingMode: service.data.teachingMode } : {}),
        ...(service.data.gender ? { gender: service.data.gender } : {}),
        ...(service.data.school ? { school: service.data.school } : {}),
        ...(service.data.primaryDriverId ? { primaryDriverId: service.data.primaryDriverId, primaryDriverName: service.data.primaryDriverName } : {}),
      });
    }
  }
  const extraTutors = [
    { id: "demo_english_ranchi", city: "Ranchi", state: "Jharkhand", area: "Doranda", subject: "English", rating: 3.8, type: "TEACHER" },
    { id: "demo_math_jamshedpur", city: "Jamshedpur", state: "Jharkhand", area: "Bistupur", subject: "Mathematics", rating: 4.6, type: "TEACHER" },
    { id: "demo_institute_guwahati", city: "Guwahati", state: "Assam", area: "Beltola", subject: "Science", rating: 4.2, type: "INSTITUTION" },
  ];
  for (const tutor of extraTutors) {
    const target = doc(seedDb, "services", tutor.id);
    if (!(await getDoc(target)).exists()) await setDoc(target, { providerId: createdUsers.teacher, providerName: "Demo Education Provider", providerEmail: DEMO_CREDENTIALS.teacher.email, name: `${tutor.subject} — ${tutor.city} (Demo)`, description: "Sample tutor listing for filter demonstrations, not a real provider.", price: 2000, rateUnit: "PER_MONTH", providerType: tutor.type, city: tutor.city, state: tutor.state, area: tutor.area, subject: tutor.subject, rating: tutor.rating, reviews: 10, isDemo: true, createdAt: Date.now() });
  }

  // Seed demo service request
  const requestRef = doc(seedDb, "serviceRequests", "demo_request");
  const requestSnap = await getDoc(requestRef);
  if (!requestSnap.exists()) {
    const demoRequest: Omit<ServiceRequest, "id"> = {
      serviceId: "math_tutoring",
      studentId: createdUsers.student || "student",
      providerId: createdUsers.teacher || "teacher",
      status: "APPROVED",
      createdAt: Date.now() - 86400000,
      updatedAt: Date.now(),
    };
    await setDoc(requestRef, demoRequest);
  }

  if (createdUsers.student && createdUsers.transporter) {
    const transportRequest: Omit<ServiceRequest, "id"> = {
      serviceId: "bus_route_15",
      studentId: createdUsers.student,
      providerId: createdUsers.transporter,
      status: "APPROVED",
      createdAt: Date.now() - 86400000,
      updatedAt: Date.now(),
    };
    await setDoc(doc(seedDb, "serviceRequests", "demo_transport_request"), transportRequest);
    await setDoc(doc(seedDb, "serviceAccess", `${createdUsers.transporter}_${createdUsers.student}`), {
      providerId: createdUsers.transporter,
      studentId: createdUsers.student,
      parentId: createdUsers.parent || "",
      requestId: "demo_transport_request",
      status: "APPROVED",
    }, { merge: true });
    if (createdUsers.parent) {
      await setDoc(doc(seedDb, "transportAccess", `${createdUsers.transporter}_${createdUsers.parent}`), {
        providerId: createdUsers.transporter,
        parentId: createdUsers.parent,
        studentId: createdUsers.student,
        requestId: "demo_transport_request",
      }, { merge: true });
    }
    if (createdUsers.driver) {
      const assignmentId = driverAssignmentId(createdUsers.transporter, "bus_route_15", createdUsers.student, createdUsers.driver);
      await setDoc(doc(seedDb, "driverAssignments", assignmentId), {
        providerId: createdUsers.transporter,
        serviceId: "bus_route_15",
        requestId: "demo_transport_request",
        driverId: createdUsers.driver,
        assignmentType: "PRIMARY",
        studentId: createdUsers.student,
        studentName: DEMO_CREDENTIALS.student.name,
        parentId: createdUsers.parent || "",
        parentPhone: "+91 98765 43210",
        ownerPhone: "+91 98765 43210",
        routeName: "Guwahati Airport → Guwahati Prep School",
        vehicleType: "School Bus",
        active: true,
        updatedAt: Date.now(),
      }, { merge: true });
    }
  }

  // Seed demo escrow transactions (deterministic ids)
  const demoEscrow: Array<{ id: string; data: Omit<EscrowTransaction, "id"> }> = [
    {
      id: "demo_escrow_released",
      data: {
        payerId: createdUsers.parent || "parent",
        providerId: createdUsers.teacher || "teacher",
        amount: 2500,
        commission: 125,
        status: "RELEASED",
        serviceName: "Math Tutoring - Grade 5",
        createdAt: Date.now() - 172800000,
        releasedAt: Date.now() - 86400000,
      },
    },
    {
      id: "demo_escrow_held",
      data: {
        payerId: createdUsers.parent || "parent",
        providerId: createdUsers.transporter || "transporter",
        amount: 3500,
        commission: 175,
        status: "HELD",
        serviceName: "School Bus Route #15",
        createdAt: Date.now() - 43200000,
      },
    },
    {
      id: "demo_escrow_transport_released",
      data: {
        payerId: createdUsers.parent || "parent",
        providerId: createdUsers.transporter || "transporter",
        amount: 3500,
        commission: 175,
        status: "RELEASED",
        serviceName: "School Bus Route #15 — previous month",
        createdAt: Date.now() - 259200000,
        releasedAt: Date.now() - 172800000,
      },
    },
  ];
  for (const tx of demoEscrow) {
    const txRef = doc(seedDb, "escrow", tx.id);
    const txSnap = await getDoc(txRef);
    if (!txSnap.exists()) {
      await setDoc(txRef, tx.data);
    }
  }

  await seedSchoolDemoData(seedDb, createdUsers);
}

/** Deterministic, fully linked school ERP fixtures for development and demos. */
async function seedSchoolDemoData(seedDb: Firestore, users: Record<string, string>): Promise<void> {
  const now = Date.now();
  const today = new Date().toLocaleDateString("en-CA");
  const schoolId = "demo_school";
  const schoolAdmin = users.school || "school";
  const teacher = users.teacher || "teacher";
  const student = users.student || "student";
  const parent = users.parent || "parent";
  const set = (collectionName: string, id: string, data: Record<string, unknown>) =>
    setDoc(doc(seedDb, collectionName, id), { ...data, updatedAt: now }, { merge: true });

  await set("schools", schoolId, {
    id: schoolId,
    name: "Guwahati Prep School (Demo)",
    adminId: schoolAdmin,
    registrationNumber: "DEMO-CBSE-001",
    board: "CBSE",
    email: "school@omnistud.com",
    phoneNumber: "+91 98765 43210",
    address: "Demo Campus, Guwahati",
    city: "Guwahati",
    state: "Assam",
    district: "Kamrup Metropolitan",
    pincode: "781001",
    country: "India",
    joinCode: "SCH-DEMO01",
    verificationStatus: "VERIFIED",
    active: true,
    createdAt: now,
  });
  if (users.school) await updateDoc(doc(seedDb, "users", users.school), { schoolId, role: "SCHOOL_ADMIN", updatedAt: now });
  if (users.teacher) await updateDoc(doc(seedDb, "users", users.teacher), { schoolId, updatedAt: now });
  if (users.student) await updateDoc(doc(seedDb, "users", users.student), { schoolId, updatedAt: now });

  const memberships = [
    { userId: schoolAdmin, userName: "Demo School Admin", userEmail: "school@omnistud.com", role: "SCHOOL_ADMIN", parentId: null, linkedStudentId: null },
    { userId: teacher, userName: "Demo Teacher", userEmail: "teacher@omnistud.com", role: "TEACHER", parentId: null, linkedStudentId: null },
    { userId: student, userName: "Demo Student", userEmail: "student@omnistud.com", role: "STUDENT", parentId: parent, linkedStudentId: null },
    { userId: parent, userName: "Demo Parent", userEmail: "parent@omnistud.com", role: "PARENT", parentId: null, linkedStudentId: student },
  ];
  for (const membership of memberships) {
    await set("schoolMemberships", `${schoolId}_${membership.userId}`, {
      id: `${schoolId}_${membership.userId}`,
      schoolId,
      userId: membership.userId,
      userName: membership.userName,
      userEmail: membership.userEmail,
      role: membership.role,
      status: "ACTIVE",
      invitedBy: schoolAdmin,
      parentId: membership.parentId,
      linkedStudentId: membership.linkedStudentId,
      joinedAt: now,
      createdAt: now,
    });
  }

  await set("academicYears", "demo_year", { id: "demo_year", schoolId, name: "2026-27", startDate: "2026-04-01", endDate: "2027-03-31", active: true, createdAt: now });
  await set("schoolClasses", "demo_class", { id: "demo_class", schoolId, academicYearId: "demo_year", name: "Class 5 - A", grade: "Class 5", section: "A", classTeacherId: teacher, active: true, createdAt: now });
  await set("schoolSubjects", "demo_math", { id: "demo_math", schoolId, name: "Mathematics", code: "MATH", active: true, createdAt: now });
  await set("schoolEnrollments", `${schoolId}_demo_year_${student}`, { id: `${schoolId}_demo_year_${student}`, schoolId, academicYearId: "demo_year", classId: "demo_class", studentId: student, studentName: "Demo Student", rollNumber: "05", status: "ACTIVE", createdAt: now });
  await set("schoolTeacherAssignments", `${schoolId}_demo_year_demo_class_demo_math`, { id: `${schoolId}_demo_year_demo_class_demo_math`, schoolId, academicYearId: "demo_year", teacherId: teacher, teacherName: "Demo Teacher", classId: "demo_class", subjectId: "demo_math", createdAt: now });
  await set("schoolTeacherClasses", `${schoolId}_demo_class_${teacher}`, { id: `${schoolId}_demo_class_${teacher}`, schoolId, classId: "demo_class", teacherId: teacher, subjectIds: ["demo_math"], academicYearIds: ["demo_year"] });
  await set("schoolAttendance", `${schoolId}_demo_class_${today}_${student}`, { id: `${schoolId}_demo_class_${today}_${student}`, schoolId, classId: "demo_class", studentId: student, date: today, status: "PRESENT", markedBy: teacher, createdAt: now });
  await set("schoolTimetable", "demo_period", { id: "demo_period", schoolId, academicYearId: "demo_year", classId: "demo_class", subjectId: "demo_math", teacherId: teacher, dayOfWeek: 1, startTime: "08:00", endTime: "08:45", room: "5A", createdAt: now });
  await set("schoolAssignments", "demo_homework", { id: "demo_homework", schoolId, classId: "demo_class", subjectId: "demo_math", teacherId: teacher, title: "Fractions practice", instructions: "Complete the ten fraction problems and show your working.", dueDate: "2027-03-31", maxPoints: 20, createdAt: now });
  await set("schoolSubmissions", `demo_homework_${student}`, { id: `demo_homework_${student}`, schoolId, assignmentId: "demo_homework", studentId: student, content: "Completed the practice questions.", status: "REVIEWED", feedback: "Good work.", score: 18, submittedAt: now, reviewedAt: now, reviewedBy: teacher });
  await set("schoolExams", "demo_exam", { id: "demo_exam", schoolId, academicYearId: "demo_year", classId: "demo_class", subjectId: "demo_math", teacherId: teacher, name: "Mid-term Mathematics", examDate: "2026-12-15", maxMarks: 100, published: true, createdAt: now });
  await set("schoolResults", `demo_exam_${student}`, { id: `demo_exam_${student}`, schoolId, examId: "demo_exam", studentId: student, marks: 86, grade: "A", remarks: "Consistent progress", published: true, createdAt: now });
  await set("schoolFeeStructures", "demo_fee", { id: "demo_fee", schoolId, academicYearId: "demo_year", classId: "demo_class", name: "Term tuition fee", amount: 1500, dueDate: "2027-01-31", active: true, createdAt: now });
  await set("schoolFeeInvoices", `demo_fee_${student}`, { id: `demo_fee_${student}`, schoolId, studentId: student, classId: "demo_class", feeStructureId: "demo_fee", title: "Term tuition fee", amount: 1500, paidAmount: 500, dueDate: "2027-01-31", status: "PARTIAL", lastPaymentId: "demo_fee_payment", issuedAt: now });
  await set("schoolFeePayments", "demo_fee_payment", { id: "demo_fee_payment", schoolId, invoiceId: `demo_fee_${student}`, studentId: student, amount: 500, method: "UPI", reference: "DEMO-RECEIPT-500", status: "COMPLETED", paidAt: now, recordedBy: schoolAdmin });
  await set("schoolUpdates", "demo_notice", { id: "demo_notice", schoolId, school: "Guwahati Prep School (Demo)", authorId: schoolAdmin, authorName: "Demo School Admin", title: "Welcome to the school ERP", content: "This official demo circular shows how verified school communications appear to linked families.", grade: "", classIds: [], official: true, createdAt: now });
  await set("schoolTransportLinks", `${schoolId}_bus_route_15`, { id: `${schoolId}_bus_route_15`, schoolId, serviceId: "bus_route_15", providerId: users.transporter || "transporter", routeName: "Guwahati Airport → Guwahati Prep School", providerName: "Demo Transporter", status: "ACTIVE", createdBy: schoolAdmin, createdAt: now });
  if (users.driver && users.transporter) {
    const assignmentId = driverAssignmentId(users.transporter, "bus_route_15", student, users.driver);
    await set("driverAssignments", assignmentId, { schoolId });
    await set("transportCheckIns", "demo_school_checkin", { id: "demo_school_checkin", schoolId, providerId: users.transporter, studentId: student, driverId: users.driver, assignmentId, type: "CHECK_IN", timestamp: now });
  }
}
