import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class HttpObservabilityInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const started = process.hrtime.bigint();

    return next.handle().pipe(
      tap({
        next: () => this.record(req, res.statusCode, started),
        error: (err: { status?: number }) => this.record(req, err.status ?? 500, started),
      }),
    );
  }

  private record(req: Request, status: number, started: bigint): void {
    const seconds = Number(process.hrtime.bigint() - started) / 1e9;
    const route = (req.route as { path?: string } | undefined)?.path ?? req.path;
    this.metrics.recordRequest(req.method, route, status, seconds);
    this.logger.log({
      event: 'http_request',
      method: req.method,
      route,
      status,
      durationMs: Math.round(seconds * 1000),
    });
  }
}