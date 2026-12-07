import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { fakeRepositoryProvider } from '../../testing/fake.repository';
import { Room } from '../rooms/room.entity';
import { RoomsService } from '../rooms/rooms.service';
import { RoomType } from './room-type.entity';
import { RoomTypesController } from './room-types.controller';
import { RoomTypesService } from './room-types.service';

describe('RoomTypesController', () => {
  let controller: RoomTypesController;
  let rooms: RoomsService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [RoomTypesController],
      providers: [
        RoomTypesService,
        RoomsService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
      ],
    }).compile();
    controller = module.get(RoomTypesController);
    rooms = module.get(RoomsService);
  });

  it('crea, lista, consulta y actualiza tipos', async () => {
    const t = await controller.create({ name: 'Sencilla', capacity: 1, basePrice: 100 });
    expect(await controller.findAll()).toHaveLength(1);
    expect(await controller.findOne(t.id)).toMatchObject({ name: 'Sencilla' });
    expect((await controller.update(t.id, { capacity: 2 })).capacity).toBe(2);
  });

  it('elimina un tipo sin habitaciones', async () => {
    const t = await controller.create({ name: 'Suite', capacity: 4, basePrice: 400 });
    await controller.remove(t.id);
    expect(await controller.findAll()).toEqual([]);
  });

  it('no elimina un tipo con habitaciones asociadas', async () => {
    const t = await controller.create({ name: 'Doble', capacity: 2, basePrice: 180 });
    await rooms.create({ number: '101', floor: 1, typeId: t.id });
    await expect(controller.remove(t.id)).rejects.toThrow(ConflictException);
  });
});
