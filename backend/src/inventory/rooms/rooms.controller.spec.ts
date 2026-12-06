import { Test } from '@nestjs/testing';
import { fakeRepositoryProvider } from '../../testing/fake.repository';
import { RoomType } from '../room-types/room-type.entity';
import { RoomTypesService } from '../room-types/room-types.service';
import { Room } from './room.entity';
import { RoomStatus } from './room-status.enum';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

describe('RoomsController', () => {
  let controller: RoomsController;
  let typeId: string;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [RoomsController],
      providers: [
        RoomTypesService,
        RoomsService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
      ],
    }).compile();
    controller = module.get(RoomsController);
    typeId = (
      await module
        .get(RoomTypesService)
        .create({ name: 'Sencilla', capacity: 1, basePrice: 100 })
    ).id;
  });

  it('crea, consulta, actualiza y elimina habitaciones', async () => {
    const r = await controller.create({ number: '101', floor: 1, typeId });
    expect(await controller.findOne(r.id)).toMatchObject({ number: '101' });
    expect((await controller.update(r.id, { floor: 2 })).floor).toBe(2);
    await controller.remove(r.id);
    expect(await controller.findAll()).toEqual([]);
  });

  it('cambia el estado y filtra por estado y tipo', async () => {
    const r = await controller.create({ number: '101', floor: 1, typeId });
    await controller.updateStatus(r.id, { status: RoomStatus.CLEANING });
    expect(await controller.findAll(RoomStatus.CLEANING, typeId)).toHaveLength(1);
    expect(await controller.findAll(RoomStatus.AVAILABLE)).toHaveLength(0);
  });
});
