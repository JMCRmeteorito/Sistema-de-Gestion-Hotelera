import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('responde estado ok con uptime y timestamp ISO', () => {
    const result = new HealthController().check();
    expect(result.status).toBe('ok');
    expect(result.uptime).toBeGreaterThanOrEqual(0);
    expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
  });
});