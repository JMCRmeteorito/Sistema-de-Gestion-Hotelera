import { Test, TestingModule } from '@nestjs/testing';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { fakeRepositoryProvider } from '../testing/fake.repository';
import { Room } from '../inventory/rooms/room.entity';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';

describe('CatalogController', () => {
  let controller: CatalogController;
  let roomsService: RoomsService;
  let roomTypesService: RoomTypesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CatalogController],
      providers: [
        RoomTypesService,
        RoomsService,
        CatalogService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
      ],
    }).compile();

    controller = module.get<CatalogController>(CatalogController);
    roomsService = module.get<RoomsService>(RoomsService);
    roomTypesService = module.get<RoomTypesService>(RoomTypesService);
  });

  it('debe retornar el catálogo filtrado y el detalle de una habitación', async () => {
    const type = await roomTypesService.create({ name: 'Suite', capacity: 2, basePrice: 200 });
    const room = await roomsService.create({ number: '501', floor: 5, typeId: type.id });

    const list = await controller.findAll({ guests: 2 });
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(room.id);

    const detail = await controller.findOne(room.id);
    expect(detail.number).toBe('501');
  });
});