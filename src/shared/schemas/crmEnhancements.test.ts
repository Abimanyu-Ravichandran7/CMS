import { describe, expect, it } from 'vitest';
import {
  BATCH_TIMINGS,
  getPassingYearOptions,
  INTERVIEW_ATTENDANCE_LABELS,
  INTERVIEW_ATTENDANCE_STATUSES,
} from '../constants/domain';
import { leadListQuerySchema, leadSchema } from './academics';
import { batchListQuerySchema, batchSchema } from './operations';
import { reportQuerySchema } from './reports';

describe('CRM enhancements shared contracts', () => {
  it('defines the 11 hourly batch timing slots from 9 AM to 8 PM', () => {
    expect(BATCH_TIMINGS).toEqual([
      '9 AM – 10 AM',
      '10 AM – 11 AM',
      '11 AM – 12 PM',
      '12 PM – 1 PM',
      '1 PM – 2 PM',
      '2 PM – 3 PM',
      '3 PM – 4 PM',
      '4 PM – 5 PM',
      '5 PM – 6 PM',
      '6 PM – 7 PM',
      '7 PM – 8 PM',
    ]);
    expect(BATCH_TIMINGS).toHaveLength(11);
  });

  it('validates yearOfPassing and batchTiming on leads and batches', () => {
    const srcId = '00000000-0000-4000-8000-000000000001';
    const courseId = '00000000-0000-4000-8000-000000000002';
    const lead = leadSchema.parse({
      name: 'Aditi Sharma',
      phone: '9876543210',
      enquiryDate: '2026-11-30',
      leadSourceId: srcId,
      yearOfPassing: '2024',
      batchTiming: '10 AM – 11 AM',
    });
    expect(lead.yearOfPassing).toBe(2024);
    expect(lead.batchTiming).toBe('10 AM – 11 AM');

    const batch = batchSchema.parse({
      batchCode: 'FS-101',
      name: 'Morning Full Stack',
      courseId,
      startDate: '2026-12-01',
      capacity: 30,
      batchTiming: '7 PM – 8 PM',
    });
    expect(batch.batchTiming).toBe('7 PM – 8 PM');

    expect(() =>
      batchSchema.parse({
        batchCode: 'FS-102',
        name: 'Bad Timing',
        courseId,
        startDate: '2026-12-01',
        capacity: 20,
        batchTiming: '8 PM – 9 PM',
      }),
    ).toThrow();

    expect(leadListQuerySchema.parse({ yearOfPassing: '2023', batchTiming: '9 AM – 10 AM' })).toMatchObject({
      yearOfPassing: 2023,
      batchTiming: '9 AM – 10 AM',
    });
    expect(batchListQuerySchema.parse({ batchTiming: '2 PM – 3 PM' })).toMatchObject({
      batchTiming: '2 PM – 3 PM',
    });
  });

  it('exposes passing year dropdown options and 5 interview attendance statuses', () => {
    const years = getPassingYearOptions(1985);
    expect(years).toContain(2025);
    expect(years).toContain(1990);
    expect(years).toContain(1985);
    expect(years[0]).toBeGreaterThan(years[1]!);

    expect(INTERVIEW_ATTENDANCE_STATUSES).toEqual([
      'interview_scheduled',
      'interview_attended',
      'interview_not_attended',
      'interview_rescheduled',
      'interview_cancelled',
    ]);
    expect(Object.values(INTERVIEW_ATTENDANCE_LABELS)).toEqual([
      'Interview Scheduled',
      'Interview Attended',
      'Interview Not Attended',
      'Interview Rescheduled',
      'Interview Cancelled',
    ]);

    expect(
      reportQuerySchema.parse({
        period: 'this_month',
        batchTiming: '1 PM – 2 PM',
        yearOfPassing: '2022',
        interviewStatus: 'interview_rescheduled',
      }),
    ).toMatchObject({
      period: 'this_month',
      batchTiming: '1 PM – 2 PM',
      yearOfPassing: 2022,
      interviewStatus: 'interview_rescheduled',
    });
  });
});
