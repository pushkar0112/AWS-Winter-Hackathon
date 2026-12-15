export type Role = "admin" | "donor" | "volunteer" | "shelter";

export type ItemCategory = "blanket" | "jacket" | "sweater";

export type DonationStatus =
  | "pending"
  | "submitted"
  | "approved"
  | "received"
  | "verified"
  | "inventory_available"
  | "collected"
  | "in_transit"
  | "delivered"
  | "rejected"
  | "cancelled";

export type Condition = "new" | "gently_used";

export type Urgency = "low" | "medium" | "high" | "critical";

export type RequestStatus = "pending" | "approved" | "fulfilled" | "rejected";

export type TaskStatus = "available" | "claimed" | "picked_up" | "delivered" | "cancelled" | "delayed";

export type DeliveryStatus = "scheduled" | "in_transit" | "delivered" | "delayed" | "cancelled";

export type RecommendationStatus = "pending" | "approved" | "rejected";

export interface Donation {
  id: string;
  donorId: string;
  donorName: string;
  category: ItemCategory;
  quantity: number;
  condition: Condition;
  status: DonationStatus;
  collectionCenter: string;
  shelterName: string | null;
  createdAt: string;
  photoCount: number;
  /** S3 object keys. The API returns them for the donor's own donations. */
  photoKeys?: string[];
  notes: string;
}

export interface NewDonationInput {
  category: ItemCategory;
  quantity: number;
  condition: Condition;
  collectionCenterId: string;
  notes: string;
}

export interface UploadTarget {
  key: string;
  uploadUrl: string;
  expiresIn: number;
  headers: Record<string, string>;
}

export interface UploadUrls {
  donationId: string;
  uploads: UploadTarget[];
}

export interface DonationImage {
  key: string;
  url: string | null;
}

export interface DonationImages {
  donationId: string;
  images: DonationImage[];
  missing: string[];
}

export interface CollectionCenter {
  id: string;
  name: string;
  city: string;
  address: string;
  hours: string;
  contact: string;
  distanceKm: number;
}

export interface Shelter {
  id: string;
  name: string;
  city: string;
  address: string;
  capacity: number;
  occupants: number;
  priority: Urgency;
  contactName: string;
  contactPhone: string;
  itemsOnHand: number;
  openRequests: number;
}

export interface ShelterRequest {
  id: string;
  shelterId: string;
  shelterName: string;
  category: ItemCategory;
  quantity: number;
  urgency: Urgency;
  status: RequestStatus;
  createdAt: string;
  neededBy: string;
}

export interface NewRequestInput {
  category: ItemCategory;
  quantity: number;
  urgency: Urgency;
  neededBy: string;
  notes: string;
}

export interface InventoryRow {
  id: string;
  category: ItemCategory;
  center: string;
  available: number;
  reserved: number;
  distributed: number;
}

export interface VolumePoint {
  month: string;
  received: number;
  delivered: number;
}

export interface DonationTrendPoint {
  label: string;
  blankets: number;
  jackets: number;
  sweaters: number;
}

export interface VolunteerTask {
  id: string;
  title: string;
  category: ItemCategory;
  quantity: number;
  pickupCenter: string;
  pickupAddress: string;
  shelterName: string;
  shelterAddress: string;
  window: string;
  distanceKm: number;
  status: TaskStatus;
  claimedBy: string | null;
  priority: Urgency;
}

export interface Delivery {
  id: string;
  reference: string;
  shelterName: string;
  volunteerName: string;
  items: string;
  status: DeliveryStatus;
  scheduledFor: string;
  completedAt: string | null;
}

export interface Volunteer {
  id: string;
  name: string;
  city: string;
  status: "active" | "on_delivery" | "offline";
  completedDeliveries: number;
  activeTasks: number;
  joinedAt: string;
}

export interface Recommendation {
  id: string;
  inventoryCenter: string;
  category: ItemCategory;
  quantity?: number;
  shelterId: string;
  shelterName: string;
  urgency: Urgency;
  matchScore?: number;
  distanceKm: number;
  etaHours: number;
  reasons: string[];
  status: RecommendationStatus;
  requestId?: string;
  requestedQuantity?: number;
  recommendedQuantity?: number;
  approvedQuantity?: number;
  priorityScore?: number;
  priorityCategory?: string;
  availableInventory?: number;
  unfulfilledQuantity?: number;
  inventoryCenterId?: string;
  explanation?: string;
  warnings?: string[];
  missingInformation?: string[];
  createdAt?: string;
  scoringBreakdown?: {
    priorityScore: number;
    factors: {
      name: string;
      rawScore: number;
      weight: number;
      contribution: number;
      available: boolean;
      note: string;
    }[];
    effectiveWeights: Record<string, number>;
    omittedFactors: string[];
    normalization: string;
  };
}

export interface AnalyticsRange {
  preset: string;
  start: string;
  end: string;
}

export interface AnalyticsTimeSeriesPoint {
  date: string;
  donations: number;
  donationQuantity: number;
  deliveries: number;
  requests: number;
}

export interface AnalyticsCategoryBreakdown {
  category: string;
  quantity: number;
}

export interface AnalyticsInventoryBreakdown {
  center: string;
  category: string;
  available: number;
  reserved: number;
  distributed: number;
}

export interface AnalyticsShelterRanking {
  shelterId: string;
  name: string;
  fulfilledRequests: number;
  deliveredQuantity: number;
}

export interface AnalyticsUrgencyCount {
  urgency: string;
  count: number;
}

export interface AnalyticsGeoPoint {
  id: string;
  name: string;
  kind: string;
  latitude: number;
  longitude: number;
  value: number;
}

export interface AnalyticsDeliveryPerformance {
  total: number;
  delivered: number;
  delayed: number;
  scheduled: number;
  inTransit: number;
  successRate: number;
  averageCompletionDays: number;
}

export interface AnalyticsReport {
  role: string;
  generatedAt: string;
  range: AnalyticsRange;
  metrics: Record<string, number>;
  donationsOverTime: AnalyticsTimeSeriesPoint[];
  donationsByCategory: AnalyticsCategoryBreakdown[];
  requestStatusCounts: Record<string, number>;
  inventoryBreakdown: AnalyticsInventoryBreakdown[];
  shelterRankings: AnalyticsShelterRanking[];
  deliveryPerformance: AnalyticsDeliveryPerformance;
  urgencyDistribution: AnalyticsUrgencyCount[];
  geographic: AnalyticsGeoPoint[];
  geographicAvailable: boolean;
}

export interface Metric {
  id: string;
  label: string;
  value: number;
  unit?: string;
  hint: string;
  trend?: { direction: "up" | "down"; value: string };
}

export interface NavItem {
  label: string;
  href: string;
  icon: string;
  badge?: string;
}

export interface DemoUser {
  id: string;
  name: string;
  role: Role;
  subtitle: string;
}
