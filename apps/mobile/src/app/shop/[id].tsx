import { useLocalSearchParams } from 'expo-router';

import { ProductDetailView } from '@/features/shop/components/product-detail-view';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProductDetailView id={id} />;
}
