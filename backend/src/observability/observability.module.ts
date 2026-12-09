import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { HealthController } from './health.controller';
import { HttpObservabilityInterceptor } from './http-observability.interceptor';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { VersionController } from './version.controller';

@Module({
  controllers: [HealthController, MetricsController, VersionController],
  providers: [
    MetricsService,
    { provide: APP_INTERCEPTOR, useClass: HttpObservabilityInterceptor },
  ],
  exports: [MetricsService],
})
export class ObservabilityModule {}