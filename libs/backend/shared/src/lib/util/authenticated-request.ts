import type { UserFull } from '@mas/models';
import type { Request } from 'express';

export type AuthenticatedRequest = Request & { user: UserFull };
export type RequestWithOptionalUser = Request & { user?: UserFull };
