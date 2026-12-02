import { describe, expect, it } from 'vitest';
import {
  batchFormRequiredSchema,
  courseFormRequiredSchema,
  expenseFormRequiredSchema,
  leadFormRequiredSchema,
  studentBasicRequiredSchema,
  studentFullRequiredSchema,
  trainerFormRequiredSchema,
} from './requiredForms';

const UUID = '00000000-0000-4000-8000-000000000001';

describe('CRM form required field validation', () => {
  it('requires main enquiry fields and notes while leaving course, follow-up date, batch timing and tracking optional', () => {
    const invalid = leadFormRequiredSchema.safeParse({
      name: 'Priya Nair',
      phone: '9876543210',
      enquiryDate: '2026-11-30',
      leadSourceId: UUID,
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      const paths = invalid.error.issues.map((i) => i.path[0]);
      expect(paths).toEqual(
        expect.arrayContaining(['email', 'counsellorId', 'yearOfPassing', 'notes']),
      );
      expect(paths).not.toContain('interestedCourseId');
      expect(paths).not.toContain('followUpDate');
      expect(paths).not.toContain('batchTiming');
      expect(paths).not.toContain('campaignName');
    }

    const valid = leadFormRequiredSchema.safeParse({
      name: 'Priya Nair',
      phone: '9876543210',
      email: 'priya@example.com',
      enquiryDate: '2026-11-30',
      leadSourceId: UUID,
      counsellorId: UUID,
      yearOfPassing: 2024,
      priority: 'medium',
      notes: 'Interested in upcoming batch',
    });
    expect(valid.success).toBe(true);
  });

  it('requires main student, batch, trainer, course and expense fields', () => {
    expect(studentBasicRequiredSchema.safeParse({ fullName: 'Rohan', phone: '9876543210' }).success).toBe(false);
    expect(
      studentFullRequiredSchema.safeParse({
        fullName: 'Rohan',
        phone: '9876543210',
        email: 'rohan@example.com',
        dateOfBirth: '2001-04-12',
        city: 'Kochi',
        address: 'MG Road',
        emergencyContactName: 'Meera',
        emergencyContactPhone: '9876500001',
        gender: 'male',
        qualification: 'B.Tech',
        yearOfPassing: 2023,
        state: 'Kerala',
        pincode: '682001',
        guardianName: 'Suresh',
        guardianPhone: '9876500002',
      }).success,
    ).toBe(true);

    expect(
      batchFormRequiredSchema.safeParse({
        batchCode: 'FS-01',
        name: 'Full Stack',
        courseId: UUID,
        startDate: '2026-12-01',
        capacity: 25,
      }).success,
    ).toBe(false);
    expect(
      trainerFormRequiredSchema.safeParse({ name: 'Arun' }).success,
    ).toBe(false);
    expect(
      courseFormRequiredSchema.safeParse({ code: 'FS', name: 'Full Stack', standardFeeMinor: '50000' }).success,
    ).toBe(false);
    expect(
      expenseFormRequiredSchema.safeParse({
        expenseDate: '2026-11-30',
        categoryId: UUID,
        amountMinor: '500',
        paymentMethod: 'cash',
        description: 'Marker pens',
      }).success,
    ).toBe(false);
  });
});
