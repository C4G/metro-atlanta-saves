import type { AuthenticatedRequest } from './authenticated-request';

export const validateUserAnyRole = (req: AuthenticatedRequest, id: string) =>
  req.user.role !== 'Administrator' && req.user.partnerId !== id;
