import { useMutation } from '@tanstack/react-query';

import { downloadReport, type ReportRequest } from './api';
import { saveFile } from './save-file';

export function useDownloadReport() {
  return useMutation({
    mutationFn: async (request: ReportRequest) => {
      const { bytes, contentType, fileName } = await downloadReport(request);
      await saveFile(bytes, fileName, contentType);
    },
  });
}
