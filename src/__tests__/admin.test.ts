import { describe, expect, it } from 'vitest';

import { isStaffRole, staffRoleAllows } from '@/features/admin/roles';
import {
  DeletePhotoSchema,
  GrantPremiumSchema,
  parsePage,
  ReasonSchema,
  ReportDecisionSchema,
  SearchQuerySchema,
  UserActionSchema,
} from '@/features/admin/schemas';

const UUID = '00000000-0000-4000-8000-000000000001';

describe('roly', () => {
  it('moderátor nemá admin-only akcie', () => {
    expect(staffRoleAllows('moderator', 'moderator')).toBe(true);
    expect(staffRoleAllows('moderator', 'admin')).toBe(false);
    expect(staffRoleAllows('admin', 'admin')).toBe(true);
    expect(staffRoleAllows('admin', 'moderator')).toBe(true);
  });

  it('rola musí byť presne admin alebo moderator', () => {
    expect(isStaffRole('admin')).toBe(true);
    expect(isStaffRole('moderator')).toBe(true);
    expect(isStaffRole('Admin')).toBe(false);
    expect(isStaffRole(null)).toBe(false);
  });
});

describe('vstupy admin akcií', () => {
  it('dôvod je povinný (3–500 znakov, bez okrajových medzier)', () => {
    expect(ReasonSchema.safeParse('  ok ').success).toBe(false);
    expect(ReasonSchema.safeParse('spam').success).toBe(true);
    expect(ReasonSchema.safeParse('x'.repeat(501)).success).toBe(false);
  });

  it('rozhodnutie o nahlásení pripúšťa iba vyriešené/zamietnuté', () => {
    expect(
      ReportDecisionSchema.safeParse({ reportId: UUID, status: 'dismissed', note: 'nie je spam' })
        .success,
    ).toBe(true);
    expect(
      ReportDecisionSchema.safeParse({ reportId: UUID, status: 'open', note: 'znova' }).success,
    ).toBe(false);
  });

  it('akcie vyžadujú platné UUID', () => {
    expect(UserActionSchema.safeParse({ userId: 'abc', reason: 'spam' }).success).toBe(false);
    expect(DeletePhotoSchema.safeParse({ photoId: UUID, reason: 'nahota' }).success).toBe(true);
  });

  it('ručné prémium 1–365 dní', () => {
    expect(GrantPremiumSchema.safeParse({ userId: UUID, reason: 'test', days: '30' }).success).toBe(
      true,
    );
    expect(GrantPremiumSchema.safeParse({ userId: UUID, reason: 'test', days: 0 }).success).toBe(
      false,
    );
    expect(GrantPremiumSchema.safeParse({ userId: UUID, reason: 'test', days: 400 }).success).toBe(
      false,
    );
  });

  it('hľadanie má aspoň 2 znaky', () => {
    expect(SearchQuerySchema.safeParse(' a ').success).toBe(false);
    expect(SearchQuerySchema.safeParse('ma').success).toBe(true);
  });

  it('stránkovanie zahodí nezmysly', () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage('3')).toBe(3);
    expect(parsePage('-1')).toBe(1);
    expect(parsePage('1e9')).toBe(1);
    expect(parsePage(['2', '5'])).toBe(2);
  });
});
