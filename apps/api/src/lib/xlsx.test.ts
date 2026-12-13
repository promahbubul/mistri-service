import { PassThrough } from 'node:stream';
import { buffer } from 'node:stream/consumers';

import { REPORT_COLUMNS } from '../contracts/index.ts';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

import { writeReportXlsx } from './xlsx.ts';

describe('writeReportXlsx', () => {
  it('writes Bangla headers, taka, percent and Dhaka times', async () => {
    const stream = new PassThrough();
    const done = buffer(stream);
    await writeReportXlsx(stream, {
      sheetName: 'কমিশন',
      columns: REPORT_COLUMNS.commissions,
      rows: [
        {
          bookingNo: 'B26-000001',
          confirmedAt: new Date('2026-12-01T18:30:00.000Z'),
          workerCode: 'M247-001',
          workerName: 'করিম',
          baseAmount: 150_050,
          rate: 1000,
          amount: 15_005,
          status: 'বকেয়া',
          settlementTrxId: null,
        },
      ],
    });

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Uint8Array.from(await done).buffer);
    const sheet = workbook.getWorksheet('কমিশন');
    expect(sheet?.getRow(1).getCell(1).value).toBe('বুকিং নম্বর');
    expect(sheet?.getRow(1).font?.bold).toBe(true);
    const row = sheet?.getRow(2);
    // 18:30 UTC on 1 Dec is 00:30 on 2 Dec in Dhaka.
    expect(row?.getCell(2).value).toEqual(new Date('2026-12-02T00:30:00.000Z'));
    expect(row?.getCell(5).value).toBe(1500.5);
    expect(row?.getCell(5).numFmt).toContain('৳');
    expect(row?.getCell(6).value).toBe(10);
    expect(row?.getCell(7).value).toBe(150.05);
    expect(row?.getCell(9).value).toBeNull();
    expect(sheet?.rowCount).toBe(2);
  });
});
