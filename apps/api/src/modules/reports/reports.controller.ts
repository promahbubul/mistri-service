import { REPORT_CONTENT_TYPES, type ReportQuery, type ReportType } from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { writeReportXlsx } from '../../lib/xlsx.ts';

import type { ReportsService } from './reports.service.ts';

export function createReportsController(service: ReportsService) {
  const download: RequestHandler = async (req, res) => {
    const { type } = req.params as { type: ReportType };
    const query = req.query as unknown as ReportQuery;
    // Rows are read (and the size checked) before any header is sent, so errors stay JSON.
    const report = await service.build(type, query);
    res.setHeader('Content-Type', REPORT_CONTENT_TYPES[query.format]);
    res.setHeader('Content-Disposition', `attachment; filename="${report.fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    await writeReportXlsx(res, report);
  };
  return { download };
}

export type ReportsController = ReturnType<typeof createReportsController>;
