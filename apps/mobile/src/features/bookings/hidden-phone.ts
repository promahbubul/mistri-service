import { FINAL_BOOKING_STATUSES, type BookingStatus } from '@mistri/shared';

/** Why there is no phone number: not accepted yet, or the booking is over (see canSeeContact). */
export function hiddenPhoneText(status: BookingStatus, viewer: 'CUSTOMER' | 'WORKER'): string {
  if (FINAL_BOOKING_STATUSES.includes(status)) {
    return status === 'CANCELLED'
      ? 'বুকিং বাতিল হয়েছে, তাই ফোন নম্বর আর দেখানো হয় না।'
      : 'কাজ শেষ, তাই ফোন নম্বর আর দেখানো হয় না।';
  }
  return viewer === 'WORKER'
    ? 'কাজটা গ্রহণ করলে গ্রাহকের ফোন নম্বর দেখতে পাবেন।'
    : 'মিস্ত্রী কাজটা গ্রহণ করলে তার ফোন নম্বর দেখতে পাবেন।';
}
