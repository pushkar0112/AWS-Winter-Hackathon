import type {
  DonationStatus,
  ItemCategory,
  RequestStatus,
  TaskStatus,
  DeliveryStatus,
  Urgency,
  Condition,
  RecommendationStatus,
} from "@/types";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger" | "accent";

interface Meta {
  label: string;
  tone: BadgeTone;
}

export const donationStatusMeta: Record<DonationStatus, Meta> = {
  pending: { label: "Pending collection", tone: "neutral" },
  submitted: { label: "Submitted", tone: "neutral" },
  approved: { label: "Approved", tone: "info" },
  received: { label: "Received", tone: "info" },
  verified: { label: "Verified", tone: "success" },
  inventory_available: { label: "In inventory", tone: "success" },
  collected: { label: "Collected", tone: "info" },
  in_transit: { label: "In transit", tone: "accent" },
  delivered: { label: "Delivered", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const requestStatusMeta: Record<RequestStatus, Meta> = {
  pending: { label: "Pending review", tone: "warning" },
  approved: { label: "Approved", tone: "info" },
  fulfilled: { label: "Fulfilled", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const taskStatusMeta: Record<TaskStatus, Meta> = {
  available: { label: "Available", tone: "info" },
  claimed: { label: "Claimed by you", tone: "accent" },
  picked_up: { label: "Picked up", tone: "info" },
  delivered: { label: "Delivered", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
  delayed: { label: "Delayed", tone: "warning" },
};

export const deliveryStatusMeta: Record<DeliveryStatus, Meta> = {
  scheduled: { label: "Scheduled", tone: "neutral" },
  in_transit: { label: "In transit", tone: "accent" },
  delivered: { label: "Delivered", tone: "success" },
  delayed: { label: "Delayed", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const urgencyMeta: Record<Urgency, Meta> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "info" },
  high: { label: "High", tone: "warning" },
  critical: { label: "Critical", tone: "danger" },
};

export const conditionMeta: Record<Condition, Meta> = {
  new: { label: "New", tone: "success" },
  gently_used: { label: "Gently used", tone: "neutral" },
};

export const recommendationStatusMeta: Record<RecommendationStatus, Meta> = {
  pending: { label: "Awaiting review", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const categoryMeta: Record<ItemCategory, { label: string; plural: string }> = {
  blanket: { label: "Blanket", plural: "Blankets" },
  jacket: { label: "Jacket", plural: "Jackets" },
  sweater: { label: "Sweater", plural: "Sweaters" },
};
