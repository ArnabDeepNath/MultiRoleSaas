export * from "./school";

export type UserRole = 'SUPER_ADMIN' | 'SERVICE_PROVIDER' | 'STUDENT' | 'PARENT' | 'TEACHER' | 'TRANSPORTER' | 'DRIVER' | 'SCHOOL_ADMIN';
export type ProviderType = 'TEACHER' | 'TRANSPORTER' | 'INSTITUTION';
export type PaymentStatus = 'PENDING' | 'COMPLETED';
export type SubscriptionPlan = 'BASIC' | 'PRO' | 'ENTERPRISE' | 'FREE_PROVIDER';
export type SubscriptionBilling = 'MONTHLY' | 'YEARLY';

export interface ProviderVehicle {
  id: string;
  vehicleType: string;
  vehicleNumber: string;
  licenseNumber?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  createdAt: number;
  updatedAt: number;
  phoneNumber?: string;
  paymentStatus: PaymentStatus;
  isDemo?: boolean;
  subscriptionPlan?: SubscriptionPlan;
  subscriptionBilling?: SubscriptionBilling;
  subscriptionPlanId?: string;
  transporterId?: string;
  /** Current/default verified school. Membership history lives in schoolMemberships. */
  schoolId?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  blocked?: boolean;
  /** Nullable referral owner uid captured at signup (if provided). */
  referredBy?: string | null;
  district?: string;
  lat?: number;
  lng?: number;
  locationCapturedAt?: number;
  locationAccuracy?: number;
}

export interface ServiceProviderProfile extends UserProfile {
  role: 'SERVICE_PROVIDER' | 'TEACHER' | 'TRANSPORTER';
  providerType: ProviderType | string;
  teacherCategory?: TeacherCategory | string;
  bio?: string;
  rating?: number;
  services: string[];
  earnings?: number;
  institutionName?: string;
  vehicleType?: string;
  vehicleNumber?: string;
  licenseNumber?: string;
  vehicles?: ProviderVehicle[];
  isVerified?: boolean;
  verificationStatus?: 'VERIFIED' | 'PENDING' | 'REJECTED';
}

export interface StudentProfile extends UserProfile {
  role: 'STUDENT';
  parentId?: string;
  assignedServices: string[];
  grade?: string;
  school?: string;
  board?: string;
  campus?: string;
  studentIdCode?: string;
  dateOfBirth?: string;
  gender?: string;
  age?: number;
  hobby?: string;
  isManagedChild?: boolean;
  active?: boolean;
}

export interface ParentProfile extends UserProfile {
  role: 'PARENT';
  children: string[];
  title?: string;
  relationship?: string;
  profession?: string;
  qualification?: string;
}

export type TransportNeedOption = 'YES' | 'ALREADY_HAVE' | 'NO' | 'NOT_SURE';
export type TransportDemandStatus = 'ACTIVE' | 'MATCHED' | 'FULFILLED' | 'INACTIVE';

export interface TransportRequirement {
  id: string;
  parentId: string;
  childId?: string;
  childName: string;
  schoolName: string;
  schoolId?: string;
  city: string;
  state?: string;
  needTransport: TransportNeedOption;
  pickupLocation: string;
  dropLocation: string;
  morningPickup: boolean;
  afternoonDrop: boolean;
  preferredPickupTime?: string;
  preferredDropTime?: string;
  currentProvider?: string;
  startDate?: string;
  specialRequirement?: string;
  status: TransportDemandStatus;
  createdAt: number;
  updatedAt?: number;
}

export interface AppSettings {
  registrationFee: number;
  allowedServiceProviderTypes: string[];
  maintenanceMode: boolean;
  adminKey: string;
  platformCommission?: number;
  /** When enabled, escrow funds are released automatically after service completion. */
  instantEscrowRelease?: boolean;
  logoUrl?: string;
  thankYouLetter?: string;
  providerFreePlanEnabled?: boolean;
  defaultProviderCoins?: number;
  leadUnlockCost?: number;
}

export interface Payment {
  id: string;
  userId: string;
  amount: number;
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  createdAt: number;
  paymentMethod?: string;
  plan?: SubscriptionPlan;
  billing?: SubscriptionBilling;
}

export type RateUnit = "PER_HOUR" | "PER_SESSION" | "PER_DAY" | "PER_MONTH";
export type TeachingMode = "ONLINE" | "OFFLINE" | "HOME_TUITION";
export type TeacherGender = "MALE" | "FEMALE";
export type DriverAssignmentType = "PRIMARY" | "SECONDARY";
export type TeacherCategory =
  | "SCHOOL_TEACHER"
  | "RETIRED_PRIVATE_SCHOOL_TEACHER"
  | "RETIRED_GOVT_SCHOOL_TEACHER"
  | "OTHER";

export const RATE_UNIT_LABELS: Record<RateUnit, string> = {
  PER_HOUR: "hour",
  PER_SESSION: "session",
  PER_DAY: "day",
  PER_MONTH: "month",
};

export const TEACHER_CATEGORY_LABELS: Record<TeacherCategory, string> = {
  SCHOOL_TEACHER: "School Teacher",
  RETIRED_PRIVATE_SCHOOL_TEACHER: "Retired (Private School)",
  RETIRED_GOVT_SCHOOL_TEACHER: "Retired (Govt. School)",
  OTHER: "Other",
};

export const TEACHING_MODE_LABELS: Record<TeachingMode, string> = {
  ONLINE: "Online",
  OFFLINE: "Offline",
  HOME_TUITION: "Home Tuition",
};

export const TEACHER_GENDER_LABELS: Record<TeacherGender, string> = {
  MALE: "Male",
  FEMALE: "Female",
};

export interface Service {
  id: string;
  providerId: string;
  providerName?: string;
  providerPhone?: string;
  providerCity?: string;
  providerEmail?: string;
  state?: string;
  city?: string;
  district?: string;
  address?: string;
  isDemo?: boolean;
  name: string;
  description: string;
  price: number;
  rateUnit?: RateUnit;
  providerType: string;
  schoolId?: string;
  category?: string;
  teacherCategory?: TeacherCategory;
  qualification?: string;
  teachingMode?: TeachingMode;
  gender?: TeacherGender;
  subject?: string;
  hobby?: string;
  school?: string;
  board?: string;
  otherMaster?: string;
  route?: string;
  area?: string;
  vehicleType?: string;
  primaryDriverId?: string;
  primaryDriverName?: string;
  secondaryDriverId?: string;
  secondaryDriverName?: string;
  location?: string;
  lat?: number;
  lng?: number;
  rating?: number;
  reviews?: number;
}

export interface ServiceRequest {
  id: string;
  serviceId: string;
  studentId: string;
  providerId: string;
  schoolId?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: number;
  updatedAt: number;
}

export interface Child {
  uid: string;
  name: string;
  grade: string;
  school: string;
  services: string[];
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  read: boolean;
  createdAt: number;
}

export interface EscrowTransaction {
  id: string;
  payerId: string;
  providerId: string;
  amount: number;
  commission: number;
  status: 'HELD' | 'RELEASED' | 'REFUNDED';
  serviceName: string;
  createdAt: number;
  releasedAt?: number;
}

export interface LeadProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  providerType?: string;
  lat: number;
  lng: number;
  state?: string;
  district?: string;
  city?: string;
  hasPhone?: boolean;
  updatedAt: number;
}

export interface LeadContact {
  uid: string;
  email: string;
  phoneNumber: string;
}

export interface CoinWallet {
  uid: string;
  balance: number;
  lastUnlockId?: string;
  updatedAt: number;
}

export interface LeadUnlock {
  id: string;
  providerId: string;
  leadId: string;
  coinsSpent: number;
  createdAt: number;
}

export interface SubscriptionConfig {
  id?: string;
  audience?: SubscriptionAudience;
  active?: boolean;
  entitlements?: string[];
  childLimit?: number;
  plan: SubscriptionPlan;
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
  features: string[];
  popular?: boolean;
  color: string;
}

export type SubscriptionAudience = 'PARENT' | 'STUDENT' | 'TEACHER' | 'INSTITUTION' | 'TRANSPORTER';

export interface ProviderDocument {
  id: string;
  providerId: string;
  name: string;
  category: string;
  storagePath: string;
  createdAt: number;
}

export interface ProviderLead {
  id: string;
  providerId: string;
  customerId: string;
  customerName: string;
  phone: string;
  email: string;
  message: string;
  status: 'NEW' | 'CONTACTED' | 'CONVERTED' | 'CLOSED';
  createdAt: number;
}

export interface SchoolUpdate {
  id: string;
  authorId: string;
  authorName: string;
  school: string;
  schoolId?: string;
  classIds?: string[];
  official?: boolean;
  grade: string;
  title: string;
  content: string;
  createdAt: number;
}

export interface DriverAssignment {
  id: string;
  driverId: string;
  providerId: string;
  schoolId?: string;
  serviceId?: string;
  requestId?: string;
  assignmentType?: DriverAssignmentType;
  studentId: string;
  studentName: string;
  parentId: string;
  parentPhone: string;
  ownerPhone: string;
  routeName: string;
  vehicleType?: string;
  active: boolean;
  updatedAt?: number;
}

// ---------------------------------------------------------------------------
// Master services catalog (admin-managed master list of all service types)
// ---------------------------------------------------------------------------
export interface ServiceCatalogItem {
  id: string;
  name: string;
  category: string;
  providerType: string; // TEACHER | TRANSPORTER | INSTITUTION
  active: boolean;
  createdAt: number;
}

// ---------------------------------------------------------------------------
// Marketplace (buy & sell, old books)
// ---------------------------------------------------------------------------
export type MarketplaceCategory = "BOOK" | "UNIFORM" | "STATIONERY" | "ELECTRONICS" | "OTHER";
export type MarketplaceCondition = "NEW" | "LIKE_NEW" | "GOOD" | "FAIR";

export interface MarketplaceItem {
  id: string;
  sellerId: string;
  sellerName?: string;
  sellerPhone?: string;
  title: string;
  description: string;
  price: number;
  category: MarketplaceCategory;
  condition?: MarketplaceCondition;
  grade?: string; // book-specific
  school?: string; // book-specific
  board?: string; // book-specific
  location?: string;
  lat?: number;
  lng?: number;
  status: "ACTIVE" | "SOLD";
  createdAt: number;
}

export interface MarketplaceEnquiry {
  id: string;
  itemId: string;
  sellerId: string;
  buyerId: string;
  buyerName?: string;
  createdAt: number;
}

// ---------------------------------------------------------------------------
// Job board
// ---------------------------------------------------------------------------
export interface Job {
  id: string;
  posterId: string;
  posterName?: string;
  title: string;
  description: string;
  category: string;
  budget?: number;
  location?: string;
  lat?: number;
  lng?: number;
  status: "OPEN" | "CLOSED";
  createdAt: number;
}

// ---------------------------------------------------------------------------
// Engagement: referrals, feedback, contest entries
// ---------------------------------------------------------------------------
export interface Referral {
  id: string;
  referrerId: string;
  refereeId?: string;
  refereeEmail?: string;
  refereeName?: string;
  status: "PENDING" | "SIGNED_UP" | "PAID";
  commission: number;
  createdAt: number;
}

export interface FeedbackEntry {
  id: string;
  userId: string;
  userName?: string;
  message: string;
  rating?: number;
  createdAt: number;
}

export interface ContestEntry {
  id: string;
  userId: string;
  userName?: string;
  feedbackId?: string;
  month: string; // e.g. "2025-08"
  createdAt: number;
}

// ---------------------------------------------------------------------------
// Reviews (real user reviews + aggregated metrics)
// ---------------------------------------------------------------------------
export interface ServiceReview {
  id: string;
  serviceId: string;
  providerId: string;
  reviewerId: string;
  reviewerName?: string;
  rating: number;
  comment: string;
  createdAt: number;
  updatedAt: number;
}

export interface SellerReview {
  id: string;
  sellerId: string;
  reviewerId: string;
  reviewerName?: string;
  rating: number;
  comment: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReviewSummary {
  average: number;
  count: number;
}
