import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CatalogModule } from './catalog/catalog.module';
import { InventoryModule } from './inventory/inventory.module';
import { ObservabilityModule } from './observability/observability.module';

@Module({
  imports: [InventoryModule, CatalogModule, ObservabilityModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}