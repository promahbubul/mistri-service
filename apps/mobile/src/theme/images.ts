/**
 * Every bundled picture of the app, in one place. Screens use `images.*`, never a path.
 * Metro gives each `require` a number (an asset id) that expo-image's `source` accepts.
 */
type Asset = number;

export const images = {
  brand: {
    /** The full logo: house, hammer, name and the 24/7 clock (transparent background). */
    logo: require('../../assets/images/brand/logo.webp') as Asset,
  },
  /** Big round shortcuts on the customer home screen. */
  actions: {
    book: require('../../assets/images/actions/book.webp') as Asset,
    findWorker: require('../../assets/images/actions/find-worker.webp') as Asset,
    help: require('../../assets/images/actions/help.webp') as Asset,
    shop: require('../../assets/images/actions/shop.webp') as Asset,
  },
  banners: {
    acService: require('../../assets/images/banners/ac-service.webp') as Asset,
    homePaint: require('../../assets/images/banners/home-paint.webp') as Asset,
    joinWorker: require('../../assets/images/banners/join-worker.webp') as Asset,
  },
  empty: {
    bookings: require('../../assets/images/empty/no-bookings.webp') as Asset,
    earnings: require('../../assets/images/empty/no-earnings.webp') as Asset,
    jobs: require('../../assets/images/empty/no-jobs.webp') as Asset,
    notifications: require('../../assets/images/empty/no-notifications.webp') as Asset,
    orders: require('../../assets/images/empty/no-orders.webp') as Asset,
    results: require('../../assets/images/empty/no-results.webp') as Asset,
  },
  guides: {
    beforeAfterPhoto: require('../../assets/images/guides/before-after-photo.webp') as Asset,
    nidPhoto: require('../../assets/images/guides/nid-photo.webp') as Asset,
  },
  onboarding: {
    find: require('../../assets/images/onboarding/customer-1-find.webp') as Asset,
    track: require('../../assets/images/onboarding/customer-2-track.webp') as Asset,
    pay: require('../../assets/images/onboarding/customer-3-pay.webp') as Asset,
    workerJobs: require('../../assets/images/onboarding/worker-1-jobs.webp') as Asset,
    workerEarn: require('../../assets/images/onboarding/worker-2-earn.webp') as Asset,
  },
  placeholder: {
    avatar: require('../../assets/images/placeholder/avatar.webp') as Asset,
    avatarWorker: require('../../assets/images/placeholder/avatar-worker.webp') as Asset,
  },
  status: {
    applicationApproved: require('../../assets/images/status/application-approved.webp') as Asset,
    applicationNeedsUpdate:
      require('../../assets/images/status/application-needs-update.webp') as Asset,
    applicationPending: require('../../assets/images/status/application-pending.webp') as Asset,
    bookingSuccess: require('../../assets/images/status/booking-success.webp') as Asset,
    paymentSubmitted: require('../../assets/images/status/payment-submitted.webp') as Asset,
    ratingThanks: require('../../assets/images/status/rating-thanks.webp') as Asset,
    workComplete: require('../../assets/images/status/work-complete.webp') as Asset,
  },
  system: {
    error: require('../../assets/images/system/error.webp') as Asset,
    noInternet: require('../../assets/images/system/no-internet.webp') as Asset,
    permissionCamera: require('../../assets/images/system/permission-camera.webp') as Asset,
    permissionNotifications:
      require('../../assets/images/system/permission-notifications.webp') as Asset,
  },
  /** The four numbers on the worker dashboard. */
  worker: {
    activeJobs: require('../../assets/images/worker/active-jobs.webp') as Asset,
    commissionDue: require('../../assets/images/worker/commission-due.webp') as Asset,
    earnings: require('../../assets/images/worker/earnings.webp') as Asset,
    newJobs: require('../../assets/images/worker/new-jobs.webp') as Asset,
  },
} as const;

/** The 3D picture of each seeded skill, by slug. Skills an admin adds later show their icon. */
const SKILL_PHOTOS: Record<string, Asset> = {
  electrician: require('../../assets/images/skills/electrician.webp') as Asset,
  plumber: require('../../assets/images/skills/plumber.webp') as Asset,
  mason: require('../../assets/images/skills/mason.webp') as Asset,
  carpenter: require('../../assets/images/skills/carpenter.webp') as Asset,
  painter: require('../../assets/images/skills/painter.webp') as Asset,
  'ac-fridge': require('../../assets/images/skills/ac-fridge.webp') as Asset,
  welder: require('../../assets/images/skills/welder.webp') as Asset,
  tiles: require('../../assets/images/skills/tiles.webp') as Asset,
};

export const allServicesImage = require('../../assets/images/skills/all-services.webp') as Asset;

export function skillImage(slug: string): Asset | null {
  return SKILL_PHOTOS[slug] ?? null;
}
