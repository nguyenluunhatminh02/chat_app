import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const UserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest();

    // JWT auth - user is set by Passport
    if (req.user?.id) return req.user.id;

    // Backward compat: X-User-Id header
    let userId = (req.headers['x-user-id'] as string) || '';
    if (userId.startsWith('"') && userId.endsWith('"')) {
      userId = userId.slice(1, -1);
    }
    return userId || req.user?.userId || '';
  },
);
