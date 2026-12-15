import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { RequestWithOptionalUser } from '../authenticated-request';

export const GetUser = createParamDecorator((data: string | undefined, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest<RequestWithOptionalUser>();
  return request.user;
});
