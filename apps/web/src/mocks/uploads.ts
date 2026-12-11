/**
 * While mocking there is no Cloudinary: lib/upload records each signed key with the local blob:
 * URL it came from, and the fake portfolio route shows that picture. Kept apart from handlers.ts
 * so the app bundle never pulls in MSW through lib/upload.
 */
const files = new Map<string, string>();

export function rememberMockUpload(key: string, url: string): void {
  files.set(key, url);
}

export function mockUploadUrl(key: string): string | undefined {
  return files.get(key);
}
