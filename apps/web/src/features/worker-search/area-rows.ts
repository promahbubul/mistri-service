import { buildAreaTree, type Area, type AreaNode } from '@mistri/shared';

function flatten(nodes: AreaNode[], depth = 0): { area: Area; depth: number }[] {
  return nodes.flatMap((node) => [{ area: node, depth }, ...flatten(node.children, depth + 1)]);
}

/** Areas for a <select>: parents before children, with how far to indent each. */
export const areaRows = (areas: Area[]) => flatten(buildAreaTree(areas));
