import type { UseQueryResult } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors } from '@/theme';

/** One record on its own screen: back, then loading, error, or the content once it is in. */
export function DetailScreen<T>({
  back,
  title,
  query,
  missing,
  refreshable = true,
  children,
}: {
  back: Href;
  title?: string;
  query: UseQueryResult<T>;
  /** Shown for a 404. */
  missing: string;
  /** false for a form: pulling down must not replace what is being typed. */
  refreshable?: boolean;
  children: (data: T) => ReactNode;
}) {
  const head = (
    <>
      <BackButton fallback={back} />
      {title ? <Text variant="title">{title}</Text> : null}
    </>
  );
  if (query.data !== undefined) {
    return (
      <Screen
        edges={['top', 'bottom']}
        onRefresh={refreshable ? () => void query.refetch() : undefined}
        refreshing={refreshable && query.isRefetching}
      >
        {head}
        {children(query.data)}
      </Screen>
    );
  }
  const error = query.isError ? toApiError(query.error) : null;
  const notFound = error?.status === 404 || error?.status === 400;
  return (
    <Screen scroll={false}>
      {head}
      {error ? (
        <ErrorState
          message={notFound ? missing : error.message}
          onRetry={notFound ? undefined : () => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : (
        <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ loading: { flex: 1 } });
