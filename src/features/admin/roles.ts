export type StaffRole = 'admin' | 'moderator';

/** Moderátor rieši bežnú agendu; nevratné a citlivé akcie iba admin. */
export function staffRoleAllows(role: StaffRole, minRole: StaffRole): boolean {
  return minRole === 'moderator' || role === 'admin';
}

export function isStaffRole(value: unknown): value is StaffRole {
  return value === 'admin' || value === 'moderator';
}
