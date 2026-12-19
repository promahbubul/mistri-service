'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { searchQueryKeys } from '@/features/worker-search/hooks';

import { adminCatalogApi } from './api';

const queryKeys = {
  skills: ['admin', 'catalog', 'skills'] as const,
  areas: ['admin', 'catalog', 'areas'] as const,
};

export function useAdminSkills() {
  return useQuery({ queryKey: queryKeys.skills, queryFn: adminCatalogApi.skills });
}

export function useAdminAreas() {
  return useQuery({ queryKey: queryKeys.areas, queryFn: adminCatalogApi.areas });
}

/**
 * Reads the admin's list and the public one again: the public one counts as fresh for an hour.
 * The save stays pending until then, so a switch does not jump back for a moment.
 */
function useReload(kind: 'skills' | 'areas') {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys[kind] }),
      queryClient.invalidateQueries({ queryKey: searchQueryKeys[kind] }),
    ]);
}

export function useCreateSkill() {
  const reload = useReload('skills');
  return useMutation({ mutationFn: adminCatalogApi.createSkill, onSuccess: reload });
}

export function useUpdateSkill() {
  const reload = useReload('skills');
  return useMutation({ mutationFn: adminCatalogApi.updateSkill, onSuccess: reload });
}

export function useDeleteSkill() {
  const reload = useReload('skills');
  return useMutation({ mutationFn: adminCatalogApi.deleteSkill, onSuccess: reload });
}

export function useDeleteArea() {
  const reload = useReload('areas');
  return useMutation({ mutationFn: adminCatalogApi.deleteArea, onSuccess: reload });
}

export function useCreateArea() {
  const reload = useReload('areas');
  return useMutation({ mutationFn: adminCatalogApi.createArea, onSuccess: reload });
}

export function useUpdateArea() {
  const reload = useReload('areas');
  return useMutation({ mutationFn: adminCatalogApi.updateArea, onSuccess: reload });
}
