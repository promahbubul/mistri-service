import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { ApiError } from '@/lib/api-error';

/**
 * Writes the file to the app's cache and opens the phone's share sheet: from there the admin
 * saves it to Files or Drive, or sends it on. An older copy with the same name is replaced.
 */
export async function saveFile(bytes: ArrayBuffer, fileName: string, contentType: string) {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  if (!(await Sharing.isAvailableAsync())) {
    throw new ApiError({
      status: 0,
      code: 'SHARE_UNAVAILABLE',
      message: 'এই ফোনে ফাইল শেয়ার বা সেভ করা যাচ্ছে না।',
    });
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: contentType,
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
    dialogTitle: fileName,
  });
}
