import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const objectPayload =
      typeof payload === 'object' && payload !== null
        ? (payload as Record<string, unknown>)
        : undefined;

    response.status(status).json({
      statusCode: status,
      message:
        objectPayload?.message ??
        (typeof payload === 'string' ? payload : 'Internal server error'),
      error: objectPayload?.error ?? HttpStatus[status],
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
      correlationId:
        typeof response.locals.correlationId === 'string'
          ? response.locals.correlationId
          : 'unknown',
    });
  }
}
