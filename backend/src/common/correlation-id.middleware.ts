import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

export function correlationIdMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const supplied = request.header('x-correlation-id');
  const correlationId = supplied?.trim() || randomUUID();
  response.locals.correlationId = correlationId;
  response.setHeader('x-correlation-id', correlationId);
  next();
}
