import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { fakeRepositoryProvider } from '../../testing/fake.repository';
import { RoomType } from '../room-types/room-type.entity';
import { RoomTypesService } from '../room-types/room-types.service';
import { Room } from './room.entity';
import { RoomStatus } from './room-status.enum';
import { RoomsService } from './rooms.service';

describe('RoomsService', () => {
  let types: RoomTypesService;
  let rooms: RoomsService;
  let typeId: string;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        RoomTypesService,
        RoomsService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
      ],
    }).compile();
    types = module.get(RoomTypesService);
    rooms = module.get(RoomsService);
    typeId = (await types.create({ name: 'Sencilla', capacity: 1, basePrice: 100 })).id;
  });

  it('crea la habitación como DISPONIBLE por defecto', async () => {
    const r = await rooms.create({ number: '101', floor: 1, typeId });
    expect(r.status).toBe(RoomStatus.AVAILABLE);
  });

  it('respeta el estado enviado al crear', async () => {
    const r = await rooms.create({
      number: '102',
      floor: 1,
      typeId,
      status: RoomStatus.MAINTENANCE,
    });
    expect(r.status).toBe(RoomStatus.MAINTENANCE);
  });

  it('rechaza números duplicados', async () => {
    await rooms.create({ number: '101', floor: 1, typeId });
    await expect(rooms.create({ number: '101', floor: 1, typeId })).rejects.toThrow(
      ConflictException,
    );
  });

  it('rechaza tipos inexistentes', async () => {
    await expect(
      rooms.create({ number: '103', floor: 1, typeId: '00000000-0000-4000-8000-000000000000' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('cambia el estado operativo', async () => {
    const r = await rooms.create({ number: '101', floor: 1, typeId });
    expect((await rooms.updateStatus(r.id, RoomStatus.CLEANING)).status).toBe(RoomStatus.CLEANING);
  });

  it('filtra por estado y por tipo', async () => {
    await rooms.create({ number: '101', floor: 1, typeId });
    await rooms.create({ number: '102', floor: 1, typeId, status: RoomStatus.OCCUPIED });
    expect(await rooms.findAll({ status: RoomStatus.AVAILABLE })).toHaveLength(1);
    expect(await rooms.findAll({ typeId })).toHaveLength(2);
    expect(await rooms.findAll()).toHaveLength(2);
    expect(await rooms.countByType(typeId)).toBe(2);
  });

  it('actualiza número y tipo validando duplicados', async () => {
    await rooms.create({ number: '101', floor: 1, typeId });
    const b = await rooms.create({ number: '102', floor: 1, typeId });
    await expect(rooms.update(b.id, { number: '101' })).rejects.toThrow(ConflictException);
    expect((await rooms.update(b.id, { number: '102', floor: 2, typeId })).floor).toBe(2);
    expect((await rooms.update(b.id, { number: '103' })).number).toBe('103');
  });

  it('elimina y luego lanza 404', async () => {
    const r = await rooms.create({ number: '101', floor: 1, typeId });
    await rooms.remove(r.id);
    await expect(rooms.findOne(r.id)).rejects.toThrow(NotFoundException);
  });
});
