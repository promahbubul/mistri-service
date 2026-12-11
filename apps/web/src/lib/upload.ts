/**
 * Photo uploads (docs/STORAGE.md): shrink the photo in the browser, ask the api to sign the upload
 * (POST /uploads/sign, through the BFF), then send the file straight to Cloudinary. Neither the
 * BFF nor the api sees the bytes; the returned key is what the form sends (e.g. nidFrontKey).
 */
import {
  CLIENT_IMAGE_MAX_DIMENSION,
  CLIENT_IMAGE_QUALITY,
  dataResponse,
  maxUploadBytes,
  signUploadResponseSchema,
  type MediaType,
  type UploadContentType,
  type UploadPurpose,
} from '@mistri/shared';

import { rememberMockUpload } from '@/mocks/uploads';

import { apiRequest } from './api-client';
import { ApiError } from './api-error';

const MOCKING = process.env.NEXT_PUBLIC_API_MOCKING === 'enabled';
const UPLOAD_FAILED = 'ছবি আপলোড হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।';

export interface UploadedPhoto {
  key: string;
  /** blob: URL of the shrunk photo, for the preview. */
  previewUrl: string;
}

export interface UploadedMedia extends UploadedPhoto {
  mediaType: MediaType;
}

const failure = (code: 'VALIDATION_ERROR' | 'NETWORK_ERROR', message: string) =>
  new ApiError({ status: 0, code, message });

/** Longest side at most CLIENT_IMAGE_MAX_DIMENSION, as JPEG: less data on slow networks. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, CLIENT_IMAGE_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', CLIENT_IMAGE_QUALITY),
  );
  if (!blob) throw new Error('no blob');
  return blob;
}

/** Shrinks the photo and uploads it for `purpose`. Throws ApiError with a Bangla message. */
export async function uploadPhoto(purpose: UploadPurpose, file: File): Promise<UploadedPhoto> {
  const contentType = 'image/jpeg';
  if (!file.type.startsWith('image/')) {
    throw failure('VALIDATION_ERROR', 'শুধু ছবি দেওয়া যাবে (JPG, PNG বা WebP)।');
  }
  let photo: Blob;
  try {
    photo = await shrink(file);
  } catch {
    throw failure('VALIDATION_ERROR', 'এই ছবিটা খোলা যায়নি। অন্য একটা ছবি দিন।');
  }
  const max = maxUploadBytes(purpose, contentType);
  if (max === null || photo.size > max) {
    throw failure('VALIDATION_ERROR', 'ছবিটা অনেক বড়। অন্য একটা ছবি দিন।');
  }

  const previewUrl = URL.createObjectURL(photo);
  try {
    return { key: await signAndSend(purpose, contentType, photo, previewUrl), previewUrl };
  } catch (error) {
    URL.revokeObjectURL(previewUrl);
    throw error;
  }
}

/** A photo (shrunk like uploadPhoto) or an mp4 video, for the portfolio. */
export async function uploadMedia(purpose: UploadPurpose, file: File): Promise<UploadedMedia> {
  if (!file.type.startsWith('video/')) {
    return { ...(await uploadPhoto(purpose, file)), mediaType: 'IMAGE' };
  }
  if (file.type !== 'video/mp4') throw failure('VALIDATION_ERROR', 'শুধু mp4 ভিডিও দেওয়া যাবে।');
  const max = maxUploadBytes(purpose, file.type);
  if (max === null || file.size > max) {
    throw failure('VALIDATION_ERROR', 'ভিডিওটা অনেক বড় (৫০ MB-এর বেশি)। ছোট একটা ভিডিও দিন।');
  }
  const previewUrl = URL.createObjectURL(file);
  try {
    return {
      key: await signAndSend(purpose, file.type, file, previewUrl),
      previewUrl,
      mediaType: 'VIDEO',
    };
  } catch (error) {
    URL.revokeObjectURL(previewUrl);
    throw error;
  }
}

/** POST /uploads/sign, then the file straight to Cloudinary. Returns the key. */
async function signAndSend(
  purpose: UploadPurpose,
  contentType: UploadContentType,
  file: Blob,
  previewUrl: string,
): Promise<string> {
  const { data: signed } = await apiRequest(
    { url: '/uploads/sign', method: 'POST', data: { purpose, contentType, sizeBytes: file.size } },
    dataResponse(signUploadResponseSchema),
  );
  // While mocking there is no Cloudinary account; the fake api shows the local file instead.
  if (MOCKING) {
    rememberMockUpload(signed.key, previewUrl);
    return signed.key;
  }
  const form = new FormData();
  for (const [name, value] of Object.entries(signed.fields)) {
    if (value !== undefined) form.append(name, value);
  }
  form.append('file', file, contentType === 'video/mp4' ? 'video.mp4' : 'photo.jpg');
  let response: Response;
  try {
    response = await fetch(signed.uploadUrl, { method: signed.method, body: form });
  } catch {
    throw failure('NETWORK_ERROR', UPLOAD_FAILED);
  }
  if (!response.ok) throw failure('NETWORK_ERROR', UPLOAD_FAILED);
  return signed.key;
}
