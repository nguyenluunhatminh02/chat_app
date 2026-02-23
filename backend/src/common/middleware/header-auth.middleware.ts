import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

/**
 * Middleware that supports both:
 * 1. JWT Bearer Token (from Authorization header - parsed by Passport)
 * 2. X-User-Id header (backward compat / dev mode)
 *
 * If Authorization Bearer is present, Passport handles it.
 * If X-User-Id is present without Bearer, we set req.user for compatibility.
 */
@Injectable()
export class HeaderUserMiddleware implements NestMiddleware {
  use(req: Request & { user?: any }, _res: Response, next: NextFunction) {
    const authHeader = req.header('Authorization');
    const workspaceId = req.header('X-Workspace-Id') || 'ws_default';

    // If no Bearer token, fall back to X-User-Id header (dev/backwards compat)
    if (!authHeader?.startsWith('Bearer ')) {
      const userId = req.header('X-User-Id');
      if (userId) {
        let cleanId = userId;
        if (cleanId.startsWith('"') && cleanId.endsWith('"')) {
          cleanId = cleanId.slice(1, -1);
        }
        req.user = { id: cleanId, userId: cleanId, workspaceId };
      }
    }

    // Always attach workspaceId
    (req as any).workspaceId = workspaceId;
    next();
  }
}
