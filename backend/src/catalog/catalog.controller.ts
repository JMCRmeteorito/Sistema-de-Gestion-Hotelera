import { Controller, Get, Param, ParseUUIDPipe, Query, ValidationPipe } from '@nestjs/common';
import { Public } from '../auth/decorators';
import { type CatalogRoom, CatalogService } from './catalog.service';
import { FilterCatalogDto } from './dto/filter-catalog.dto';

// El catálogo es público: cualquier visitante puede consultar habitaciones.
@Public()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  findAll(
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    filter: FilterCatalogDto,
  ): Promise<CatalogRoom[]> {
    return this.catalogService.findAll(filter);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<CatalogRoom> {
    return this.catalogService.findOne(id);
  }
}
