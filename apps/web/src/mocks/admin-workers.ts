/**
 * Fake admin worker routes for the MSW handlers: the list, one worker, the NID view and the status
 * changes. The rules come from src/contracts (canChangeWorkerStatus), like the api.
 */
import {
  adminListWorkersQuerySchema,
  adminUpdateWorkerBodySchema,
  adminWorkerSchema,
  areaWithDescendants,
  canChangeWorkerStatus,
  canUpdateWorkerFields,
  createPortfolioItemBodySchema,
  dataResponse,
  paginatedResponse,
  portfolioItemSchema,
  workerCertificateResponseSchema,
  workerNidResponseSchema,
  workerReasonBodySchema,
  type AdminWorker,
  type AuthUser,
  type MyWorkerProfile,
  type WorkerAction,
} from '@/contracts';

import { fail, ok, page, validationError, type MockResult } from './bookings';
import { MOCK_AREAS, MOCK_SKILLS } from './catalog-data';
import { mockUploadUrl } from './uploads';

export interface WorkerAccount {
  user: AuthUser;
  worker?: MyWorkerProfile;
  nid?: string;
}

const ACTIONS: Record<string, WorkerAction | undefined> = {
  approve: 'APPROVE',
  reject: 'REJECT',
  suspend: 'SUSPEND',
  reinstate: 'REINSTATE',
  block: 'BLOCK',
  unblock: 'UNBLOCK',
};

const NID_LINK_TTL_MS = 5 * 60 * 1000;
const phoneTaken = () => fail(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
const notFound = () => fail(404, 'NOT_FOUND', 'মিস্ত্রী পাওয়া যায়নি');

function view({ user, worker }: WorkerAccount, adminId: string): AdminWorker {
  return adminWorkerSchema.parse({
    ...worker,
    userId: user.id,
    name: user.name ?? '',
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    approvedById: worker?.approvedAt ? adminId : null,
  });
}

/** The picture chosen a moment ago, or a made-up Cloudinary address. */
const fileUrl = (key: string) => mockUploadUrl(key) ?? `https://res.cloudinary.com/mock/${key}`;

/** PATCH /admin/workers/:id: the person and the plain profile fields (no engineer changes here). */
function update(
  account: WorkerAccount,
  worker: MyWorkerProfile,
  input: unknown,
  adminId: string,
  accounts: readonly WorkerAccount[],
): MockResult {
  const body = adminUpdateWorkerBodySchema.safeParse(input);
  if (!body.success) return validationError(body.error.issues);
  // Engineer details stay as they are in the fake api.
  const { name, phone, avatarKey, nidNumber, skillIds, areaIds, ...rest } = body.data;
  const { engineer, nidFrontKey, nidBackKey, ...fields } = rest;
  void [engineer, nidFrontKey, nidBackKey];
  const staff = accounts.find((a) => a.user.id === adminId);
  if (staff && !canUpdateWorkerFields(staff.user.role, JSON.parse(JSON.stringify(body.data)))) {
    return fail(403, 'FORBIDDEN', 'ফোন নম্বর আর NID শুধু অ্যাডমিন বদলাতে পারেন');
  }
  if (phone && accounts.some((a) => a !== account && a.user.phone === phone)) return phoneTaken();
  const skills = skillIds && MOCK_SKILLS.filter((skill) => skillIds.includes(skill.id));
  const areas = areaIds && MOCK_AREAS.filter((area) => areaIds.includes(area.id));
  if (skills?.length !== skillIds?.length || areas?.length !== areaIds?.length) {
    return fail(400, 'VALIDATION_ERROR', 'কাজের বিভাগ বা এলাকা পাওয়া যায়নি');
  }
  account.user = {
    ...account.user,
    ...(name === undefined ? {} : { name }),
    ...(phone === undefined ? {} : { phone }),
    ...(avatarKey === undefined ? {} : { avatarUrl: fileUrl(avatarKey) }),
  };
  if (nidNumber !== undefined) account.nid = nidNumber;
  account.worker = {
    ...worker,
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)),
    ...(skills ? { skills } : {}),
    ...(areas ? { areas } : {}),
  };
  return ok(dataResponse(adminWorkerSchema), { data: view(account, adminId) });
}

function list(accounts: readonly WorkerAccount[], query: unknown, adminId: string): MockResult {
  const parsed = adminListWorkersQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { status, skill, group, area, q } = parsed.data;
  const areaIds = area === undefined ? null : areaWithDescendants(MOCK_AREAS, area);
  const text = q?.toLowerCase();
  const rows = accounts
    .filter((account) => account.worker)
    .map((account) => view(account, adminId))
    .filter(
      (w) =>
        (!status || w.status === status) &&
        (skill === undefined || w.skills.some((s) => s.id === skill)) &&
        (group === undefined || w.skills.some((s) => s.group === group)) &&
        (!areaIds || w.areas.some((a) => areaIds.includes(a.id))) &&
        (!text ||
          [w.name, w.phone, w.workerCode ?? ''].some((v) => v.toLowerCase().includes(text))),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return ok(paginatedResponse(adminWorkerSchema), page(rows, parsed.data));
}

/** A drawn stand-in, clearly fake: there is no file behind a mock upload. */
const fakePicture = (text: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#dfe7e2"/><text x="320" y="210" font-size="36" text-anchor="middle">${text}</text></svg>`,
  )}`;
const nidPicture = (side: string) => fakePicture(`FAKE NID: ${side}`);

/** M247-NNN after the highest one in use. */
function nextWorkerCode(accounts: readonly WorkerAccount[]): string {
  const used = accounts.map((a) => Number(a.worker?.workerCode?.slice('M247-'.length) ?? 0));
  return `M247-${String(Math.max(0, ...used) + 1).padStart(3, '0')}`;
}

function changeStatus(
  accounts: readonly WorkerAccount[],
  account: WorkerAccount,
  worker: MyWorkerProfile,
  action: WorkerAction,
  body: unknown,
  adminId: string,
): MockResult {
  let reason: string | null = null;
  if (action === 'REJECT' || action === 'SUSPEND' || action === 'BLOCK') {
    const parsed = workerReasonBodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error.issues);
    reason = parsed.data.reason;
  }
  const next = canChangeWorkerStatus(worker.status, action, 'ADMIN');
  if (!next) return fail(409, 'CONFLICT', 'মিস্ত্রীর এখনকার অবস্থায় এটা করা যায় না');
  worker.status = next;
  if (action === 'APPROVE') {
    worker.workerCode ??= nextWorkerCode(accounts);
    worker.approvedAt = new Date().toISOString();
    worker.rejectionReason = null;
  }
  if (action === 'REJECT') worker.rejectionReason = reason;
  if (action === 'SUSPEND' || action === 'BLOCK') worker.availability = 'OFFLINE';
  if (action === 'BLOCK') account.user = { ...account.user, status: 'BLOCKED' };
  if (action === 'UNBLOCK') account.user = { ...account.user, status: 'ACTIVE' };
  return ok(dataResponse(adminWorkerSchema), { data: view(account, adminId) });
}

function portfolio(
  worker: MyWorkerProfile,
  method: string,
  itemId: string | undefined,
  input: unknown,
): MockResult {
  if (method === 'DELETE') {
    worker.portfolio = worker.portfolio.filter((item) => item.id !== itemId);
    return { status: 204, body: null };
  }
  const body = createPortfolioItemBodySchema.safeParse(input);
  if (!body.success) return validationError(body.error.issues);
  const item = portfolioItemSchema.parse({
    id: crypto.randomUUID(),
    url: fileUrl(body.data.mediaKey),
    mediaType: body.data.mediaType,
    caption: body.data.caption,
    sortOrder: worker.portfolio.length,
  });
  worker.portfolio = [...worker.portfolio, item];
  return { ...ok(dataResponse(portfolioItemSchema), { data: item }), status: 201 };
}

/** `path` is what follows /admin/workers. Null when it is not a route. */
export function adminWorkerRoute(
  method: string,
  path: string,
  body: unknown,
  query: Record<string, unknown>,
  adminId: string,
  accounts: readonly WorkerAccount[],
): MockResult | null {
  const [id, tail, itemId] = path.split('/').filter(Boolean);
  if (!id) return method === 'GET' ? list(accounts, query, adminId) : null;
  const account = accounts.find((a) => a.worker?.id === id);
  if (!account?.worker) return notFound();
  if (method === 'GET' && !tail) {
    return ok(dataResponse(adminWorkerSchema), { data: view(account, adminId) });
  }
  if (method === 'GET' && tail === 'nid') {
    return ok(dataResponse(workerNidResponseSchema), {
      data: {
        nidNumber: account.nid ?? '',
        frontUrl: nidPicture('FRONT'),
        backUrl: nidPicture('BACK'),
        expiresAt: new Date(Date.now() + NID_LINK_TTL_MS).toISOString(),
      },
    });
  }
  if (method === 'GET' && tail === 'certificate') {
    if (!account.worker.engineer) {
      return fail(404, 'NOT_FOUND', 'এই মিস্ত্রীর কোনো সার্টিফিকেট নেই');
    }
    return ok(dataResponse(workerCertificateResponseSchema), {
      data: {
        url: fakePicture('FAKE CERTIFICATE'),
        expiresAt: new Date(Date.now() + NID_LINK_TTL_MS).toISOString(),
      },
    });
  }
  if (method === 'PATCH' && !tail) {
    return update(account, account.worker, body, adminId, accounts);
  }
  if (tail === 'portfolio') return portfolio(account.worker, method, itemId, body);
  const action = tail ? ACTIONS[tail] : undefined;
  if (method !== 'POST' || !action) return null;
  return changeStatus(accounts, account, account.worker, action, body, adminId);
}
