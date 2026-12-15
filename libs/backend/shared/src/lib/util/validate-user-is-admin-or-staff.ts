import type { AuthenticatedRequest } from './authenticated-request';

export const validateUserIsAdminOrStaff = (req: AuthenticatedRequest) =>
  req.user.role === 'Administrator' || req.user.role === 'Partner_Staff';
