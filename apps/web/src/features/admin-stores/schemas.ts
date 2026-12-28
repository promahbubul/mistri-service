import {
  createStoreBodySchema,
  type CreateStoreBody,
  formatPhoneLocal,
  type CreateStoreData,
  type Store,
  type UpdateStoreBody,
} from '@/contracts';

/** The api's own rules: blanks become null, a local number becomes +880…. */
export const storeFormSchema = createStoreBodySchema;
export type StoreFormValues = CreateStoreBody;

export const NEW_STORE: StoreFormValues = {
  nameBn: '',
  ownerName: '',
  phone: '',
  address: '',
  note: '',
  isActive: true,
};

export const toStoreFormValues = (store: Store): StoreFormValues => ({
  nameBn: store.nameBn,
  ownerName: store.ownerName ?? '',
  phone: store.phone ? formatPhoneLocal(store.phone) : '',
  address: store.address ?? '',
  note: store.note ?? '',
  isActive: store.isActive,
});

const FIELDS = ['nameBn', 'ownerName', 'phone', 'address', 'note', 'isActive'] as const;

/** Only what differs from the saved store; null when nothing changed. */
export function changedStore(saved: Store, next: CreateStoreData): UpdateStoreBody | null {
  const changed = FIELDS.filter((field) => saved[field] !== next[field]);
  if (changed.length === 0) return null;
  return Object.fromEntries(changed.map((field) => [field, next[field]])) as UpdateStoreBody;
}
