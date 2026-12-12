import { AREA_PARENT_TYPES, type AdminArea, type AreaType } from '@mistri/shared';

import { areaRows } from '@/features/worker-search/area-rows';

/** Every area below the one it is in, with how far to indent it. */
export function adminAreaRows(areas: readonly AdminArea[]): { area: AdminArea; depth: number }[] {
  const byId = new Map(areas.map((area) => [area.id, area]));
  return areaRows([...areas]).flatMap(({ area, depth }) => {
    const found = byId.get(area.id);
    return found ? [{ area: found, depth }] : [];
  });
}

/** Where a new area of this type can go: "ওয়ার্ড ১ (ফুলবাড়িয়া পৌরসভা)". */
export function parentChoices(
  areas: readonly AdminArea[],
  type: AreaType,
): { id: number; label: string }[] {
  const nameOf = new Map(areas.map((area) => [area.id, area.nameBn]));
  return adminAreaRows(areas)
    .filter(({ area }) => AREA_PARENT_TYPES[type].includes(area.type))
    .map(({ area }) => {
      const around = area.parentId === null ? undefined : nameOf.get(area.parentId);
      return { id: area.id, label: around ? `${area.nameBn} (${around})` : area.nameBn };
    });
}
