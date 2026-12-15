import {
  AREA_PARENT_TYPES,
  buildAreaTree,
  type AdminArea,
  type AreaNode,
  type AreaType,
} from '@/contracts';

function flatten(nodes: AreaNode[], depth = 0): { id: number; depth: number }[] {
  return nodes.flatMap((node) => [{ id: node.id, depth }, ...flatten(node.children, depth + 1)]);
}

/** Every area below the one it is in, with how far to indent it. */
export function adminAreaRows(areas: readonly AdminArea[]): { area: AdminArea; depth: number }[] {
  const byId = new Map(areas.map((area) => [area.id, area]));
  return flatten(buildAreaTree([...areas])).flatMap(({ id, depth }) => {
    const found = byId.get(id);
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
