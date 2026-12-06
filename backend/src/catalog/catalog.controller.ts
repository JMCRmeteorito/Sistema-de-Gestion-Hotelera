import { Controller, Get, Param, Query, ValidationPipe } from '@nestjs/common';
import { type CatalogRoom, CatalogService } from './catalog.service';
import { FilterCatalogDto } from './dto/filter-catalog.dto';
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  findAll(
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    filter: FilterCatalogDto,
  ): CatalogRoom[] {
    return this.catalogService.findAll(filter);
  }

  @Get(':id')
  findOne(@Param('id') id: string): CatalogRoom {
    return this.catalogService.findOne(id);
  }
}