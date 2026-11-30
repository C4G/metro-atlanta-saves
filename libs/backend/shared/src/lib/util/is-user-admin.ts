import type { AuthenticatedRequest } from './authenticated-request';

export const isUserAdmin = (req: AuthenticatedRequest) => req.user.role === 'Administrator';
