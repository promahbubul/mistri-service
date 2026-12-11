/**
 * Photo uploads (docs/STORAGE.md): pick or take a photo, shrink it on the phone, ask the api to
 * sign the upload (POST /uploads/sign), then send the file straight to Cloudinary. The api never
 * sees the bytes; the returned key is what the form sends (e.g. nidFrontKey).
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
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { rememberMockUpload } from '../mocks/mock-http';

import { API_MOCKING, apiRequest } from './api-client';
import { ApiError } from './api-error';

export type PhotoSource = 'camera' | 'library';

export interface UploadedPhoto {
  key: string;
  /** Local file, for the preview. */
  uri: string;
}

export interface UploadedMedia extends UploadedPhoto {
  mediaType: MediaType;
}

const UPLOAD_FAILED = 'ছবি আপলোড হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।';

const failure = (code: 'VALIDATION_ERROR' | 'NETWORK_ERROR' | 'FORBIDDEN', message: string) =>
  new ApiError({ status: 0, code, message });

/**
 * Opens the camera or the gallery. null when the user cancels. `allowVideo` lets the gallery offer
 * videos too (portfolio); the camera always takes a photo.
 */
export async function pickPhoto(
  source: PhotoSource,
  { allowVideo = false }: { allowVideo?: boolean } = {},
): Promise<ImagePicker.ImagePickerAsset | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw failure('FORBIDDEN', 'ছবি তুলতে ক্যামেরার অনুমতি দিন (ফোনের Settings থেকে)।');
    }
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: allowVideo && source === 'library' ? ['images', 'videos'] : ['images'],
    quality: 1,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? null : (result.assets[0] ?? null);
}

/** Longest side at most CLIENT_IMAGE_MAX_DIMENSION, saved as JPEG: less data on slow networks. */
async function shrink(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const context = ImageManipulator.manipulate(asset.uri);
  const longest = Math.max(asset.width, asset.height);
  if (longest > CLIENT_IMAGE_MAX_DIMENSION) {
    context.resize(
      asset.width >= asset.height
        ? { width: CLIENT_IMAGE_MAX_DIMENSION }
        : { height: CLIENT_IMAGE_MAX_DIMENSION },
    );
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: CLIENT_IMAGE_QUALITY, format: SaveFormat.JPEG });
  return saved.uri;
}

/** Shrinks the photo and uploads it for `purpose`. Throws ApiError with a Bangla message. */
export async function uploadPhoto(
  purpose: UploadPurpose,
  asset: ImagePicker.ImagePickerAsset,
): Promise<UploadedPhoto> {
  const contentType = 'image/jpeg';
  let uri: string;
  let file: Blob;
  try {
    uri = await shrink(asset);
    file = await (await fetch(uri)).blob();
  } catch {
    throw failure('VALIDATION_ERROR', 'এই ছবিটা খোলা যায়নি। অন্য একটা ছবি দিন।');
  }
  const max = maxUploadBytes(purpose, contentType);
  if (max === null || file.size > max) {
    throw failure('VALIDATION_ERROR', 'ছবিটা অনেক বড়। অন্য একটা ছবি দিন।');
  }

  const key = await signAndSend(purpose, contentType, file.size, uri, file);
  return { key, uri };
}

/** A photo (shrunk like uploadPhoto) or an mp4 video, for the portfolio. */
export async function uploadMedia(
  purpose: UploadPurpose,
  asset: ImagePicker.ImagePickerAsset,
): Promise<UploadedMedia> {
  if (asset.type !== 'video') return { ...(await uploadPhoto(purpose, asset)), mediaType: 'IMAGE' };
  const contentType = asset.mimeType ?? 'video/mp4';
  if (contentType !== 'video/mp4') {
    throw failure('VALIDATION_ERROR', 'শুধু mp4 ভিডিও দেওয়া যাবে।');
  }
  let file: Blob;
  try {
    file = await (await fetch(asset.uri)).blob();
  } catch {
    throw failure('VALIDATION_ERROR', 'এই ভিডিওটা খোলা যায়নি। অন্য একটা দিন।');
  }
  const max = maxUploadBytes(purpose, contentType);
  if (max === null || file.size > max) {
    throw failure('VALIDATION_ERROR', 'ভিডিওটা অনেক বড় (৫০ MB-এর বেশি)। ছোট একটা ভিডিও দিন।');
  }
  const key = await signAndSend(purpose, contentType, file.size, asset.uri, file);
  return { key, uri: asset.uri, mediaType: 'VIDEO' };
}

/** POST /uploads/sign, then the file straight to Cloudinary. Returns the key. */
async function signAndSend(
  purpose: UploadPurpose,
  contentType: UploadContentType,
  sizeBytes: number,
  uri: string,
  file: Blob,
): Promise<string> {
  const { data: signed } = await apiRequest(
    { url: '/uploads/sign', method: 'POST', data: { purpose, contentType, sizeBytes } },
    dataResponse(signUploadResponseSchema),
  );
  // While mocking there is no Cloudinary account; the fake api shows the local file instead.
  if (API_MOCKING) {
    rememberMockUpload(signed.key, uri);
    return signed.key;
  }
  const name = contentType === 'video/mp4' ? 'video.mp4' : 'photo.jpg';

  const form = new FormData();
  for (const [name, value] of Object.entries(signed.fields)) {
    if (value !== undefined) form.append(name, value);
  }
  if (Platform.OS === 'web') {
    form.append('file', file, name);
  } else {
    // React Native's FormData sends a local file from its uri.
    form.append('file', { uri, name, type: contentType } as unknown as Blob);
  }
  let response: Response;
  try {
    response = await fetch(signed.uploadUrl, { method: signed.method, body: form });
  } catch {
    throw failure('NETWORK_ERROR', UPLOAD_FAILED);
  }
  if (!response.ok) throw failure('NETWORK_ERROR', UPLOAD_FAILED);
  return signed.key;
}
