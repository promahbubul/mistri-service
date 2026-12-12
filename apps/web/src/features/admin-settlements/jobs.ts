import type { AdminCommission, Settlement } from '@mistri/shared';

/**
 * Who sent the money and for which jobs. `missing` counts the covered commissions that are not
 * among the fetched rows (the api gives the newest 100 of a worker).
 */
export function settlementJobs(settlement: Settlement, commissions: readonly AdminCommission[]) {
  const covered = new Set(settlement.commissionIds);
  const jobs = commissions.filter((commission) => covered.has(commission.id));
  return {
    worker: commissions[0]?.worker ?? null,
    jobs,
    missing: covered.size - jobs.length,
  };
}
