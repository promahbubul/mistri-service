import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  COMPLAINT_DESCRIPTION_MAX_LENGTH,
  COMPLAINT_ERROR_MESSAGES,
  COMPLAINT_STATUSES,
  COMPLAINT_STATUS_LABELS,
  COMPLAINT_TRANSITIONS,
  adminComplaintSchema,
  adminListComplaintsQuerySchema,
  canChangeComplaintStatus,
  canCloseComplaint,
  canRaiseComplaint,
  complaintAgainstRole,
  complaintSchema,
  createComplaintBodySchema,
  listComplaintsQuerySchema,
  updateComplaintBodySchema,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const ID = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

describe('who may complain and against whom', () => {
  it('customers and workers may, admins may not', () => {
    expect(canRaiseComplaint('CUSTOMER')).toBe(true);
    expect(canRaiseComplaint('WORKER')).toBe(true);
    expect(canRaiseComplaint('ADMIN')).toBe(false);
  });

  it('a booking complaint is against the other party', () => {
    expect(complaintAgainstRole('CUSTOMER')).toBe('WORKER');
    expect(complaintAgainstRole('WORKER')).toBe('CUSTOMER');
    expect(complaintAgainstRole('ADMIN')).toBeNull();
  });
});

describe('status transitions', () => {
  it('covers every status with a Bangla label', () => {
    for (const status of COMPLAINT_STATUSES) {
      expect(COMPLAINT_TRANSITIONS[status]).toBeDefined();
      expect(COMPLAINT_STATUS_LABELS[status]).toBeTruthy();
    }
  });

  it('allows exactly these changes', () => {
    const allowed: string[] = [];
    for (const from of COMPLAINT_STATUSES) {
      for (const to of COMPLAINT_STATUSES) {
        if (canChangeComplaintStatus(from, to)) allowed.push(`${from}>${to}`);
      }
    }
    expect(allowed.sort()).toEqual(
      [
        'OPEN>IN_REVIEW',
        'OPEN>RESOLVED',
        'OPEN>REJECTED',
        'IN_REVIEW>RESOLVED',
        'IN_REVIEW>REJECTED',
      ].sort(),
    );
  });

  it('keeps a disputed booking complaint open until the booking is resolved or cancelled', () => {
    expect(canCloseComplaint('DISPUTED')).toBe(false);
    expect(canCloseComplaint('CONFIRMED')).toBe(true);
    expect(canCloseComplaint('COMPLETED')).toBe(true);
    expect(canCloseComplaint(null)).toBe(true);
  });
});

describe('createComplaintBodySchema', () => {
  it('accepts a general or a booking complaint and trims the text', () => {
    expect(createComplaintBodySchema.parse({ description: '  মিস্ত্রী দেরি করে এসেছেন  ' })).toEqual({
      description: 'মিস্ত্রী দেরি করে এসেছেন',
    });
    expect(
      createComplaintBodySchema.safeParse({
        bookingId: ID,
        description: 'কাজ ঠিকমতো হয়নি, আবার আসতে হবে',
      }).success,
    ).toBe(true);
  });

  it('rejects short, long or blank text and a bad booking id', () => {
    expect(createComplaintBodySchema.safeParse({ description: 'খারাপ' }).success).toBe(false);
    expect(createComplaintBodySchema.safeParse({ description: ' '.repeat(20) }).success).toBe(
      false,
    );
    const long = 'ক'.repeat(COMPLAINT_DESCRIPTION_MAX_LENGTH + 1);
    expect(createComplaintBodySchema.safeParse({ description: long }).success).toBe(false);
    expect(
      createComplaintBodySchema.safeParse({
        bookingId: 'B26-000123',
        description: 'কাজ ঠিকমতো হয়নি',
      }).success,
    ).toBe(false);
  });
});

describe('updateComplaintBodySchema', () => {
  it('moves to review without a resolution', () => {
    expect(updateComplaintBodySchema.safeParse({ status: 'IN_REVIEW' }).success).toBe(true);
  });

  it('needs a resolution to close', () => {
    for (const status of ['RESOLVED', 'REJECTED']) {
      expect(updateComplaintBodySchema.safeParse({ status }).success).toBe(false);
      expect(updateComplaintBodySchema.safeParse({ status, resolution: '   ' }).success).toBe(
        false,
      );
      expect(
        updateComplaintBodySchema.safeParse({ status, resolution: 'মিস্ত্রীর সাথে কথা হয়েছে' })
          .success,
      ).toBe(true);
    }
  });

  it('never sets OPEN again', () => {
    expect(updateComplaintBodySchema.safeParse({ status: 'OPEN' }).success).toBe(false);
  });
});

describe('list queries', () => {
  it('filter own complaints by status', () => {
    expect(listComplaintsQuerySchema.parse({ status: 'OPEN' })).toEqual({
      status: 'OPEN',
      limit: 20,
    });
    expect(listComplaintsQuerySchema.safeParse({ status: 'CLOSED' }).success).toBe(false);
  });

  it('need from before to in the admin list', () => {
    const from = '2026-12-01T00:00:00.000Z';
    const to = '2026-12-31T00:00:00.000Z';
    expect(adminListComplaintsQuerySchema.safeParse({ from, to, userId: ID }).success).toBe(true);
    expect(adminListComplaintsQuerySchema.safeParse({ from: to, to: from }).success).toBe(false);
  });
});

describe('responses', () => {
  const complaint = {
    id: ID,
    booking: { id: ID, bookingNo: 'B26-000123' },
    raisedBy: { id: ID, name: 'রহিমা', role: 'CUSTOMER' },
    against: { id: ID, name: 'করিম', role: 'WORKER' },
    description: 'কাজ ঠিকমতো হয়নি',
    status: 'OPEN',
    resolution: null,
    resolvedAt: null,
    createdAt: '2026-12-12T10:00:00.000Z',
    updatedAt: '2026-12-12T10:00:00.000Z',
  };

  it('parse the user view without phone numbers', () => {
    expect(complaintSchema.safeParse(complaint).success).toBe(true);
    expect(complaintSchema.safeParse({ ...complaint, booking: null, against: null }).success).toBe(
      true,
    );
    expect(Object.keys(complaintSchema.shape.raisedBy.shape)).not.toContain('phone');
  });

  it('parse the admin view with phone numbers', () => {
    const admin = {
      ...complaint,
      raisedBy: { ...complaint.raisedBy, phone: '+8801700000000' },
      against: { ...complaint.against, phone: '+8801800000000' },
      resolvedBy: null,
    };
    expect(adminComplaintSchema.safeParse(admin).success).toBe(true);
    expect(adminComplaintSchema.safeParse({ ...admin, raisedBy: complaint.raisedBy }).success).toBe(
      false,
    );
  });
});

describe('error codes', () => {
  it('are registered and have Bangla messages', () => {
    for (const code of Object.keys(COMPLAINT_ERROR_MESSAGES)) {
      expect(API_ERROR_CODES).toContain(code);
    }
  });
});

describe('OpenAPI', () => {
  it('exposes the complaint schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'post',
      path: '/complaints',
      request: {
        body: { content: { 'application/json': { schema: createComplaintBodySchema } } },
      },
      responses: {
        201: {
          description: 'Created',
          content: { 'application/json': { schema: complaintSchema } },
        },
      },
    });
    registry.registerPath({
      method: 'patch',
      path: '/admin/complaints/{id}',
      request: {
        body: { content: { 'application/json': { schema: updateComplaintBodySchema } } },
      },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: adminComplaintSchema } },
        },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'CreateComplaintBody',
        'Complaint',
        'UpdateComplaintBody',
        'AdminComplaint',
      ]),
    );
  });
});
