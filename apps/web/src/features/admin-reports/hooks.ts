'use client';

import { useMutation } from '@tanstack/react-query';

import { downloadReport, type ReportRequest } from './api';

/** Hands a file to the browser's own download. */
function saveFile(file: Blob, fileName: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers start reading the file only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function useDownloadReport() {
  return useMutation({
    mutationFn: async (request: ReportRequest) => {
      const { file, fileName } = await downloadReport(request);
      saveFile(file, fileName);
    },
  });
}
