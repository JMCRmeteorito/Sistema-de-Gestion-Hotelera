import { CallHandler, ExecutionContext, Logger } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { HttpObservabilityInterceptor } from './http-observability.interceptor';
import { MetricsService } from './metrics.service';

function contextFor(req: object, res: object): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ExecutionContext;
}

describe('HttpObservabilityInterceptor', () => {
  let metrics: MetricsService;
  let interceptor: HttpObservabilityInterceptor;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    metrics = new MetricsService();
    interceptor = new HttpObservabilityInterceptor(metrics);
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('registra métrica y log JSON de una petición exitosa', async () => {
    const req = { method: 'GET', path: '/rooms/1', route: { path: '/rooms/:id' } };
    const next: CallHandler = { handle: () => of('ok') };

    await lastValueFrom(interceptor.intercept(contextFor(req, { statusCode: 200 }), next));

    expect(await metrics.render()).toContain(
      'http_requests_total{method="GET",route="/rooms/:id",status="200"} 1',
    );
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'http_request', method: 'GET', route: '/rooms/:id', status: 200 }),
    );
  });

  it('usa el status del error cuando la petición falla', async () => {
    const req = { method: 'POST', path: '/rooms', route: { path: '/rooms' } };
    const next: CallHandler = { handle: () => throwError(() => ({ status: 409 })) };

    await expect(
      lastValueFrom(interceptor.intercept(contextFor(req, { statusCode: 200 }), next)),
    ).rejects.toBeDefined();

    expect(await metrics.render()).toContain('route="/rooms",status="409"');
  });

  it('asume 500 si el error no trae status y usa req.path sin ruta', async () => {
    const req = { method: 'GET', path: '/desconocida' };
    const next: CallHandler = { handle: () => throwError(() => new Error('boom')) };

    await expect(
      lastValueFrom(interceptor.intercept(contextFor(req, { statusCode: 200 }), next)),
    ).rejects.toThrow('boom');

    expect(await metrics.render()).toContain('route="/desconocida",status="500"');
  });
});