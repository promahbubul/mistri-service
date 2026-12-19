import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';

import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { toApiError } from '@/lib/api-error';
import { colors } from '@/theme';

/** Loading and error of one settings card; the content once the saved values are in. */
export function LoadedCard<T>({
  query,
  children,
}: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
}) {
  if (query.data) return children(query.data);
  if (query.isError) {
    return (
      <ErrorState
        message={toApiError(query.error).message}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    );
  }
  return (
    <Card>
      <ActivityIndicator color={colors.primary} accessibilityLabel="তথ্য আনা হচ্ছে" />
    </Card>
  );
}
