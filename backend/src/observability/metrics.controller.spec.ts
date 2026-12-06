import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

describe('MetricsController', () => {
  it('devuelve las métricas en formato Prometheus', async () => {
    const metrics = new MetricsService();
    metrics.recordRequest('GET', '/health', 200, 0.001);
    const output = await new MetricsController(metrics).render();
    expect(output).toContain('# TYPE http_requests_total counter');
    expect(output).toContain('route="/health"');
  });
});