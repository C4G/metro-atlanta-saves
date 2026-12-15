import type { AuthenticatedRequest } from './authenticated-request';

export const isUserParterStaff = (req: AuthenticatedRequest) => req.user.role === 'Partner_Staff';
