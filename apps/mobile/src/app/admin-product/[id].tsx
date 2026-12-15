import { useLocalSearchParams } from 'expo-router';

import { AdminProductFormView } from '@/features/admin-products/components/admin-product-form-view';

/** `id` is "new" for a new product. */
export default function AdminProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminProductFormView key={id} id={id} />;
}
