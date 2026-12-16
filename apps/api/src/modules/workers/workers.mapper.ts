import type { Prisma } from '../../db/index.ts';
import type {
  AdminWorker,
  Area,
  EngineerInfo,
  MyWorkerProfile,
  PortfolioItem,
  Skill,
  WorkerCard,
  WorkerProfile,
} from '../../contracts/index.ts';

import type { Storage } from '../../lib/storage.ts';
import { toSkill } from '../catalog/skill.mapper.ts';

/** Everything the worker views need, in one query. */
export const workerInclude = {
  user: { select: { id: true, name: true, phone: true, avatarKey: true } },
  skills: { include: { skill: true } },
  areas: { include: { area: true } },
  portfolioItems: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
  engineerProfile: true,
} satisfies Prisma.WorkerInclude;

export type WorkerRow = Prisma.WorkerGetPayload<{ include: typeof workerInclude }>;

type Urls = Pick<Storage, 'tryPublicUrl'>;

function skills(row: WorkerRow, urls: Urls): Skill[] {
  return row.skills
    .map(({ skill }) => skill)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map((skill) => toSkill(skill, urls));
}

/** The public part of an engineer's details (never the certificate). */
function engineer(row: WorkerRow): EngineerInfo | null {
  const profile = row.engineerProfile;
  // Kept when the worker drops their engineer skills, but then not shown.
  if (!profile || !row.skills.some(({ skill }) => skill.group === 'ENGINEER')) return null;
  return {
    degree: profile.degree,
    institution: profile.institution,
    passingYear: profile.passingYear,
    membershipNo: profile.membershipNo,
    consultationFee: profile.consultationFee,
  };
}

function areas(row: WorkerRow): Area[] {
  return row.areas
    .map(({ area }) => area)
    .sort((a, b) => a.id - b.id)
    .map(({ id, nameBn, nameEn, type, parentId }) => ({ id, nameBn, nameEn, type, parentId }));
}

/** null when the URL cannot be built (Cloudinary not configured locally). */
export function toPortfolioItem(
  item: WorkerRow['portfolioItems'][number],
  urls: Urls,
): PortfolioItem | null {
  const url = urls.tryPublicUrl(item.mediaKey, item.mediaType === 'VIDEO' ? 'video' : 'image');
  if (!url) return null;
  return {
    id: item.id,
    mediaType: item.mediaType,
    url,
    caption: item.caption,
    sortOrder: item.sortOrder,
    createdAt: item.createdAt.toISOString(),
  };
}

function portfolio(row: WorkerRow, urls: Urls): PortfolioItem[] {
  return row.portfolioItems.flatMap((item) => toPortfolioItem(item, urls) ?? []);
}

/** Search card. Callers make sure the worker is APPROVED (workerCode set). */
export function toWorkerCard(row: WorkerRow, urls: Urls): WorkerCard {
  return {
    id: row.id,
    workerCode: row.workerCode ?? '',
    name: row.user.name ?? '',
    avatarUrl: urls.tryPublicUrl(row.user.avatarKey),
    skills: skills(row, urls),
    areas: areas(row),
    engineer: engineer(row),
    availability: row.availability,
    avgRating: row.avgRating.toNumber(),
    ratingCount: row.ratingCount,
    totalJobs: row.totalJobs,
    experienceYears: row.experienceYears,
    dailyRate: row.dailyRate,
  };
}

/** Public profile of an APPROVED worker. */
export function toWorkerProfile(row: WorkerRow, urls: Urls): WorkerProfile {
  return {
    ...toWorkerCard(row, urls),
    bio: row.bio,
    training: row.training,
    contractNote: row.contractNote,
    portfolio: portfolio(row, urls),
    approvedAt: (row.approvedAt ?? row.createdAt).toISOString(),
  };
}

/** The worker's own view, in any status. */
export function toMyWorkerProfile(row: WorkerRow, urls: Urls): MyWorkerProfile {
  return {
    ...toWorkerProfile(row, urls),
    workerCode: row.workerCode,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    status: row.status,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The admin view: the phone number too, never the NID. */
export function toAdminWorker(row: WorkerRow, urls: Urls): AdminWorker {
  return {
    ...toMyWorkerProfile(row, urls),
    userId: row.userId,
    phone: row.user.phone,
    approvedById: row.approvedById,
  };
}
