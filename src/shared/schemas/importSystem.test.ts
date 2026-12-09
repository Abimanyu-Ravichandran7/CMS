import { describe, expect, it } from 'vitest';
import { IMPORT_ENTITIES, importCommitSchema, JOB_ROLE_PERMISSIONS } from '../index';

describe('import system contracts', () => {
  it('supports leads, students, courses, admissions, and expenses', () => {
    expect(IMPORT_ENTITIES).toEqual(['leads', 'students', 'courses', 'admissions', 'expenses']);
  });

  it('validates commit payloads cleanly', () => {
    const parsed = importCommitSchema.parse({
      token: 'preview_token_12345',
      rows: [1, 2, 5, 6206],
      allowDuplicates: true,
    });
    expect(parsed.rows).toEqual([1, 2, 5, 6206]);
    expect(parsed.allowDuplicates).toBe(true);
  });

  it('keeps administrator permissions wired for data:import', () => {
    expect(JOB_ROLE_PERMISSIONS.administrator).toContain('data:import');
  });
});
