'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminStaffApi } from './api';

const staffKey = ['admin', 'staff'] as const;

export function useStaff() {
  return useQuery({ queryKey: staffKey, queryFn: adminStaffApi.list });
}

export function useCreateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminStaffApi.create,
    // The answer may hold a password: do not keep it.
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKey }),
  });
}

export function useUpdateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminStaffApi.update,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: staffKey }),
  });
}
