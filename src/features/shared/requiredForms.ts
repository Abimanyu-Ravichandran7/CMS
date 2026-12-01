import {
  batchSchema,
  courseFormSchema,
  expenseFormSchema,
  leadSchema,
  studentSchema,
  trainerSchema,
} from '@ims/shared';
import { z } from 'zod';

function requireValue(ctx: z.RefinementCtx, value: unknown, path: string, message: string) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    ctx.addIssue({ code: 'custom', path: [path], message });
  }
}

export const leadFormRequiredSchema = leadSchema.superRefine((v, ctx) => {
  requireValue(ctx, v.email, 'email', 'Email is required');
  requireValue(ctx, v.interestedCourseId, 'interestedCourseId', 'Choose a course');
  requireValue(ctx, v.counsellorId, 'counsellorId', 'Assign a counsellor');
  requireValue(ctx, v.followUpDate, 'followUpDate', 'Follow-up date is required');
  requireValue(ctx, v.yearOfPassing, 'yearOfPassing', 'Select year of passing');
  requireValue(ctx, v.batchTiming, 'batchTiming', 'Select batch timing');
});

export const studentBasicRequiredSchema = studentSchema.superRefine((v, ctx) => {
  requireValue(ctx, v.email, 'email', 'Email is required');
  requireValue(ctx, v.dateOfBirth, 'dateOfBirth', 'Date of birth is required');
  requireValue(ctx, v.city, 'city', 'City is required');
  requireValue(ctx, v.address, 'address', 'Address is required');
  requireValue(ctx, v.emergencyContactName, 'emergencyContactName', 'Emergency contact is required');
  requireValue(ctx, v.emergencyContactPhone, 'emergencyContactPhone', 'Emergency phone is required');
});

export const studentFullRequiredSchema = studentBasicRequiredSchema.superRefine((v, ctx) => {
  requireValue(ctx, v.gender, 'gender', 'Select gender');
  requireValue(ctx, v.qualification, 'qualification', 'Qualification is required');
  requireValue(ctx, v.yearOfPassing, 'yearOfPassing', 'Select year of passing');
  requireValue(ctx, v.state, 'state', 'State is required');
  requireValue(ctx, v.pincode, 'pincode', 'PIN code is required');
  requireValue(ctx, v.guardianName, 'guardianName', 'Guardian name is required');
  requireValue(ctx, v.guardianPhone, 'guardianPhone', 'Guardian phone is required');
});

export const batchFormRequiredSchema = batchSchema.superRefine((v, ctx) => {
  requireValue(ctx, v.trainerId, 'trainerId', 'Select a trainer');
  requireValue(ctx, v.batchTiming, 'batchTiming', 'Select batch timing');
  requireValue(ctx, v.schedule, 'schedule', 'Schedule details are required');
});

export const trainerFormRequiredSchema = trainerSchema.superRefine((v, ctx) => {
  requireValue(ctx, v.email, 'email', 'Email is required');
  requireValue(ctx, v.phone, 'phone', 'Phone is required');
  requireValue(ctx, v.expertise, 'expertise', 'Expertise is required');
});

export const courseFormRequiredSchema = courseFormSchema.superRefine((v, ctx) => {
  requireValue(ctx, v.description, 'description', 'Description is required');
  requireValue(ctx, v.durationWeeks, 'durationWeeks', 'Duration is required');
  requireValue(ctx, v.placementTrack, 'placementTrack', 'Select placement support');
  requireValue(ctx, v.defaultAdmissionFeeMinor, 'defaultAdmissionFeeMinor', 'Default admission fee is required');
  requireValue(ctx, v.defaultInstalmentCount, 'defaultInstalmentCount', 'Default instalments is required');
});

export const expenseFormRequiredSchema = expenseFormSchema.superRefine((v, ctx) => {
  requireValue(ctx, v.payee, 'payee', 'Payee / vendor is required');
});
