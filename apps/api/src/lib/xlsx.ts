import type { Writable } from 'node:stream';

import { bpsToPercent, poishaToTaka, type ReportColumn } from '../contracts/index.ts';
import ExcelJS from 'exceljs';

/**
 * A report cell before formatting. Money is poisha, rates are basis points and times are UTC
 * `Date`s: `writeReportXlsx` turns them into taka, percent and Asia/Dhaka for the sheet.
 */
export type ReportCell = string | number | Date | null;
export type ReportRow = Record<string, ReportCell>;

export interface ReportSheet {
  sheetName: string;
  columns: readonly ReportColumn[];
  rows: readonly ReportRow[];
}

/** Asia/Dhaka is UTC+6 all year (no daylight saving). */
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

const NUMBER_FORMATS: Partial<Record<ReportColumn['kind'], string>> = {
  taka: '"৳"#,##0.00',
  percent: '0.##"%"',
  datetime: 'yyyy-mm-dd hh:mm',
  date: 'yyyy-mm-dd',
};

const WIDTHS: Record<ReportColumn['kind'], number> = {
  text: 20,
  number: 12,
  taka: 14,
  percent: 8,
  datetime: 18,
  date: 12,
};

function toCell(kind: ReportColumn['kind'], value: ReportCell): ExcelJS.CellValue {
  if (value === null) return null;
  if (value instanceof Date) {
    // Excel has no time zones: write the Dhaka wall-clock time (exceljs reads a Date as UTC).
    return new Date(value.getTime() + DHAKA_OFFSET_MS);
  }
  if (typeof value === 'number') {
    if (kind === 'taka') return poishaToTaka(value);
    if (kind === 'percent') return bpsToPercent(value);
  }
  return value;
}

/** Stream one sheet as xlsx into `stream` (the HTTP response): bold, frozen Bangla header row. */
export async function writeReportXlsx(stream: Writable, sheet: ReportSheet): Promise<void> {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream, useStyles: true });
  const worksheet = workbook.addWorksheet(sheet.sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  worksheet.columns = sheet.columns.map((column) => ({
    key: column.key,
    header: column.header,
    width: WIDTHS[column.kind],
    style: NUMBER_FORMATS[column.kind] ? { numFmt: NUMBER_FORMATS[column.kind] } : {},
  }));
  worksheet.getRow(1).font = { bold: true };
  worksheet.getRow(1).commit();

  for (const row of sheet.rows) {
    const values: Record<string, ExcelJS.CellValue> = {};
    for (const column of sheet.columns) {
      values[column.key] = toCell(column.kind, row[column.key] ?? null);
    }
    worksheet.addRow(values).commit();
  }
  worksheet.commit();
  await workbook.commit();
}
