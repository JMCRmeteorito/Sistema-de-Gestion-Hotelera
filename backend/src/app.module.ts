import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CatalogModule } from './catalog/catalog.module';
import { InventoryModule } from './inventory/inventory.module';

@Module({
  imports: [InventoryModule, CatalogModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}