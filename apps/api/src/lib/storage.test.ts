import { v2 as cloudinary } from 'cloudinary';
import { describe, expect, it, vi } from 'vitest';

import { AppError } from '../shared/app-error.ts';

import { createStorage, type CloudinaryAdmin, type StoredFile } from './storage.ts';

// Fake credentials: nothing here talks to Cloudinary.
const config = {
  cloudName: 'demo-cloud',
  apiKey: '123456789',
  apiSecret: 'test-secret',
  folder: 'mistri-test',
};
const USER = '0193b3c4-0000-7000-8000-000000000001';
const OTHER = '0193b3c4-0000-7000-8000-000000000002';

function fakeAdmin(files: Record<string, StoredFile> = {}) {
  const admin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async (publicId, { resourceType }) => {
      return files[`${resourceType}:${publicId}`] ?? null;
    }),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };
  return admin;
}

async function rejectionOf(promise: Promise<unknown>): Promise<AppError> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  if (!(err instanceof AppError)) throw new Error('expected an AppError');
  return err;
}

describe('storage.signUpload', () => {
  const now = new Date('2026-12-11T10:00:00Z');

  it('signs a private image upload with the folder, format list and strip transformation', () => {
    const res = createStorage(config).signUpload(USER, 'NID', 'image/jpeg', now);

    expect(res.key).toMatch(new RegExp(`^nid/${USER}/[0-9a-f-]{36}$`));
    expect(res.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(res.method).toBe('POST');
    expect(res.expiresAt).toBe('2026-12-11T10:05:00.000Z');
    expect(res.fields).toMatchObject({
      api_key: '123456789',
      timestamp: String(now.getTime() / 1000),
      public_id: `mistri-test/${res.key}`,
      type: 'authenticated',
      allowed_formats: 'jpg,png,webp',
      overwrite: 'false',
      transformation: 'c_limit,w_1600,h_1600/fl_force_strip',
    });

    const { signature, ...fields } = res.fields;
    const signed: Record<string, string> = { ...fields };
    delete signed.api_key;
    expect(signature).toBe(cloudinary.utils.api_sign_request(signed, config.apiSecret));
    // The secret itself never leaves the server.
    expect(JSON.stringify(res)).not.toContain(config.apiSecret);
  });

  it('signs a public portfolio video without the image transformation', () => {
    const res = createStorage(config).signUpload(USER, 'PORTFOLIO', 'video/mp4', now);
    expect(res.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/video/upload');
    expect(res.fields.type).toBe('upload');
    expect(res.fields.allowed_formats).toBe('mp4');
    expect(res.fields.transformation).toBeUndefined();
  });

  it('answers 503 when Cloudinary is not configured', () => {
    let error: unknown;
    try {
      createStorage(null).signUpload(USER, 'AVATAR', 'image/png');
    } catch (err) {
      error = err;
    }
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(503);
  });
});

describe('storage.verifyUpload', () => {
  const key = `avatars/${USER}/0194a1b2-0000-7000-8000-000000000003`;
  const publicId = `mistri-test/${key}`;

  it('accepts an uploaded file within the limits', async () => {
    const admin = fakeAdmin({ [`image:${publicId}`]: { bytes: 200_000, format: 'webp' } });
    const file = await createStorage(config, admin).verifyUpload(
      key,
      'AVATAR',
      USER,
      'body.avatarKey',
    );
    expect(file).toEqual({ key, resourceType: 'image', contentType: 'image/webp', bytes: 200_000 });
    expect(admin.resource).toHaveBeenCalledWith(publicId, {
      resourceType: 'image',
      type: 'upload',
    });
  });

  it("refuses another user's key and a key for another purpose without calling Cloudinary", async () => {
    const admin = fakeAdmin();
    const storage = createStorage(config, admin);
    expect((await rejectionOf(storage.verifyUpload(key, 'AVATAR', OTHER, 'body.k'))).status).toBe(
      400,
    );
    expect((await rejectionOf(storage.verifyUpload(key, 'NID', USER, 'body.k'))).status).toBe(400);
    expect(admin.resource).not.toHaveBeenCalled();
  });

  it('refuses a key that was never uploaded', async () => {
    const err = await rejectionOf(
      createStorage(config, fakeAdmin()).verifyUpload(key, 'AVATAR', USER, 'body.avatarKey'),
    );
    expect(err.details).toEqual([{ path: 'body.avatarKey', message: expect.any(String) }]);
  });

  it('deletes and refuses a file over the size limit', async () => {
    const admin = fakeAdmin({ [`image:${publicId}`]: { bytes: 6 * 1024 * 1024, format: 'jpg' } });
    const err = await rejectionOf(
      createStorage(config, admin).verifyUpload(key, 'AVATAR', USER, 'body.avatarKey'),
    );
    expect(err.status).toBe(400);
    expect(admin.destroy).toHaveBeenCalledWith(publicId, { resourceType: 'image', type: 'upload' });
  });

  it('finds a portfolio video under the video resource type', async () => {
    const videoKey = `portfolio/${USER}/0194a1b2-0000-7000-8000-000000000004`;
    const admin = fakeAdmin({
      [`video:mistri-test/${videoKey}`]: { bytes: 10 * 1024 * 1024, format: 'mp4' },
    });
    const file = await createStorage(config, admin).verifyUpload(
      videoKey,
      'PORTFOLIO',
      USER,
      'body.mediaKey',
    );
    expect(file.resourceType).toBe('video');
    expect(file.contentType).toBe('video/mp4');
  });
});

describe('storage URLs', () => {
  it('builds a public CDN URL and a short-lived private one', () => {
    const storage = createStorage(config);
    expect(storage.publicUrl(`avatars/${USER}/x`)).toBe(
      `https://res.cloudinary.com/demo-cloud/image/upload/mistri-test/avatars/${USER}/x`,
    );

    const now = new Date('2026-12-11T10:00:00Z');
    const { url, expiresAt } = storage.privateUrl(`nid/${USER}/x`, 'NID', now);
    expect(expiresAt).toBe('2026-12-11T10:05:00.000Z');
    const query = new URL(url).searchParams;
    expect(query.get('type')).toBe('authenticated');
    expect(query.get('expires_at')).toBe(String(now.getTime() / 1000 + 300));
    expect(query.get('signature')).toEqual(expect.any(String));
  });
});
