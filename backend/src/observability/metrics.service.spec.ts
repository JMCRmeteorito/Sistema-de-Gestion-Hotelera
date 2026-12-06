import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  let service: MetricsService;

  beforeEach(() => {
    service = new MetricsService();
  });

  it('registra peticiones en contador e histograma', async () => {
    service.recordRequest('GET', '/rooms', 200, 0.02);
    service.recordRequest('GET', '/rooms', 200, 0.03);
    const output = await service.render();
    expect(output).toContain('http_requests_total{method="GET",route="/rooms",status="200"} 2');
    expect(output).toContain('http_request_duration_seconds_count{method="GET",route="/rooms",status="200"} 2');
  });

  it('incluye métricas por defecto del proceso', async () => {
    expect(await service.render()).toContain('process_cpu_user_seconds_total');
  });

  it('expone el content type de Prometheus', () => {
    expect(service.contentType).toContain('text/plain');
  });
});