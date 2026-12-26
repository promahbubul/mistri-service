/**
 * Bangla labels for every enum value, the only source of user-facing enum text.
 * `Record<Enum, string>` makes TypeScript fail if a new enum value has no label.
 */
import type { BookingAction } from './booking-transitions.ts';
import type { BookingScope } from './bookings.ts';
import type { WorkerAction } from './worker-status.ts';
import type { WorkerSort } from './workers.ts';
import type {
  AreaType,
  Availability,
  BookingMediaKind,
  BookingStatus,
  CommissionStatus,
  ComplaintStatus,
  DeliveryMethod,
  DevicePlatform,
  MediaType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductUnit,
  SkillGroup,
  Role,
  SettlementStatus,
  UserStatus,
  WorkerStatus,
} from './enums.ts';

export const ROLE_LABELS: Record<Role, string> = {
  CUSTOMER: 'গ্রাহক',
  WORKER: 'মিস্ত্রী',
  ADMIN: 'অ্যাডমিন',
  MANAGER: 'ম্যানেজার',
};

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: 'সক্রিয়',
  BLOCKED: 'ব্লক করা',
  DELETED: 'মুছে ফেলা',
};

export const WORKER_STATUS_LABELS: Record<WorkerStatus, string> = {
  PENDING_VERIFICATION: 'যাচাইয়ের অপেক্ষায়',
  APPROVED: 'যাচাইকৃত',
  REJECTED: 'প্রত্যাখ্যাত',
  SUSPENDED: 'সাময়িক নিষ্ক্রিয়',
  BLOCKED: 'ব্লক করা',
};

export const AVAILABILITY_LABELS: Record<Availability, string> = {
  ONLINE: 'অনলাইন',
  OFFLINE: 'অফলাইন',
  BUSY: 'ব্যস্ত',
  ON_LEAVE: 'ছুটি',
};

export const AREA_TYPE_LABELS: Record<AreaType, string> = {
  MUNICIPALITY: 'পৌরসভা',
  UNION: 'ইউনিয়ন',
  WARD: 'ওয়ার্ড',
  VILLAGE: 'গ্রাম',
  BAZAR: 'বাজার',
};

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  IMAGE: 'ছবি',
  VIDEO: 'ভিডিও',
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'অপেক্ষমাণ',
  ASSIGNED: 'বরাদ্দকৃত',
  ACCEPTED: 'নিশ্চিত',
  IN_PROGRESS: 'চলমান',
  COMPLETED: 'সম্পন্ন',
  CONFIRMED: 'গ্রাহক নিশ্চিত করেছেন',
  DISPUTED: 'বিরোধ',
  CANCELLED: 'বাতিল',
};

export const BOOKING_MEDIA_KIND_LABELS: Record<BookingMediaKind, string> = {
  REQUEST: 'বুকিংয়ের ছবি',
  BEFORE: 'কাজের আগের ছবি',
  AFTER: 'কাজের পরের ছবি',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'নগদ টাকা',
  BKASH: 'বিকাশ',
  NAGAD: 'নগদ (মোবাইল)',
  ROCKET: 'রকেট',
  BANK_TRANSFER: 'ব্যাংক ট্রান্সফার',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: 'অপেক্ষমাণ',
  PAID: 'পরিশোধিত',
  FAILED: 'ব্যর্থ',
  REFUNDED: 'ফেরত দেওয়া হয়েছে',
};

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  DUE: 'বকেয়া',
  PAID: 'পরিশোধিত',
  WAIVED: 'মওকুফ',
};

export const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = {
  PENDING: 'যাচাইয়ের অপেক্ষায়',
  VERIFIED: 'যাচাইকৃত',
  REJECTED: 'প্রত্যাখ্যাত',
};

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatus, string> = {
  OPEN: 'খোলা',
  IN_REVIEW: 'পর্যালোচনায়',
  RESOLVED: 'নিষ্পত্তি হয়েছে',
  REJECTED: 'প্রত্যাখ্যাত',
};

export const DEVICE_PLATFORM_LABELS: Record<DevicePlatform, string> = {
  ANDROID: 'Android',
  IOS: 'iOS',
  WEB: 'ওয়েব',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'অর্ডার দেওয়া হয়েছে',
  CONFIRMED: 'নিশ্চিত',
  READY_FOR_PICKUP: 'নেওয়ার জন্য প্রস্তুত',
  OUT_FOR_DELIVERY: 'ডেলিভারির পথে',
  DELIVERED: 'পৌঁছে গেছে',
  CANCELLED: 'বাতিল',
};

export const DELIVERY_METHOD_LABELS: Record<DeliveryMethod, string> = {
  PICKUP: 'দোকান থেকে নেব',
  HOME_DELIVERY: 'বাসায় পৌঁছে দিন',
};

/** Unit after a quantity, e.g. "৫ মিটার". */
export const PRODUCT_UNIT_LABELS: Record<ProductUnit, string> = {
  PIECE: 'পিস',
  METER: 'মিটার',
  KG: 'কেজি',
  FOOT: 'ফুট',
  LITER: 'লিটার',
  BAG: 'বস্তা',
  SET: 'সেট',
};

/** The two sections of the catalog (decision 0008). */
export const SKILL_GROUP_LABELS: Record<SkillGroup, string> = {
  MISTRI: 'মিস্ত্রী',
  ENGINEER: 'ইঞ্জিনিয়ার',
};

/** Button text for booking actions (web and mobile). */
export const BOOKING_ACTION_LABELS: Record<BookingAction, string> = {
  ASSIGN: 'মিস্ত্রী বরাদ্দ দিন',
  ACCEPT: 'গ্রহণ করুন',
  REJECT: 'প্রত্যাখ্যান করুন',
  UNASSIGN: 'বরাদ্দ বাতিল করুন',
  START: 'কাজ শুরু',
  COMPLETE: 'কাজ সম্পন্ন',
  CONFIRM: 'কাজ নিশ্চিত করুন',
  DISPUTE: 'অভিযোগ করুন',
  RESOLVE: 'নিষ্পত্তি করুন',
  CANCEL: 'বুকিং বাতিল করুন',
};

/** Button text for worker account actions (admin panel; REAPPLY in the worker app). */
export const WORKER_ACTION_LABELS: Record<WorkerAction, string> = {
  APPROVE: 'অনুমোদন দিন',
  REJECT: 'প্রত্যাখ্যান করুন',
  REAPPLY: 'আবার আবেদন করুন',
  SUSPEND: 'সাময়িক নিষ্ক্রিয় করুন',
  REINSTATE: 'আবার চালু করুন',
  BLOCK: 'ব্লক করুন',
  UNBLOCK: 'ব্লক তুলুন',
};

/** Sort options in the worker search filter. */
export const WORKER_SORT_LABELS: Record<WorkerSort, string> = {
  rating: 'সেরা রেটিং',
  jobs: 'সবচেয়ে বেশি কাজ',
  experience: 'বেশি অভিজ্ঞতা',
};

/** Tabs in "আমার বুকিং". */
export const BOOKING_SCOPE_LABELS: Record<BookingScope, string> = {
  active: 'চলমান',
  past: 'আগের',
};
