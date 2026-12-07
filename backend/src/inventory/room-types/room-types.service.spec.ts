import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { fakeRepositoryProvider } from '../../testing/fake.repository';
import { RoomType } from './room-type.entity';
import { RoomTypesService } from './room-types.service';

describe('RoomTypesService', () => {
  let service: RoomTypesService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [RoomTypesService, fakeRepositoryProvider(RoomType)],
    }).compile();
    service = module.get(RoomTypesService);
  });

  it('crea con amenidades e imágenes vacías por defecto y lista', async () => {
    const type = await service.create({ name: 'Sencilla', capacity: 1, basePrice: 100 });
    expect(type.id).toBeDefined();
    expect(type.amenities).toEqual([]);
    expect(type.images).toEqual([]);
    expect(await service.findAll()).toHaveLength(1);
  });

  it('guarda amenidades e imágenes cuando se envían', async () => {
    const type = await service.create({
      name: 'Suite',
      capacity: 4,
      basePrice: 300,
      amenities: ['WiFi'],
      images: ['/img/suite.jpg'],
    });
    expect(type.amenities).toEqual(['WiFi']);
    expect(type.images).toEqual(['/img/suite.jpg']);
  });

  it('rechaza nombres duplicados al crear y al renombrar', async () => {
    await service.create({ name: 'Doble', capacity: 2, basePrice: 180 });
    const other = await service.create({ name: 'Triple', capacity: 3, basePrice: 220 });
    await expect(
      service.create({ name: 'Doble', capacity: 2, basePrice: 1 }),
    ).rejects.toThrow(ConflictException);
    await expect(service.update(other.id, { name: 'Doble' })).rejects.toThrow(ConflictException);
  });

  it('busca un tipo por id o lanza NotFoundException', async () => {
    const type = await service.create({ name: 'Doble', capacity: 2, basePrice: 180 });
    expect(await service.findOne(type.id)).toMatchObject({ name: 'Doble' });
    await expect(service.findOne('no-existe')).rejects.toThrow(NotFoundException);
  });

  it('actualiza un tipo (con y sin cambiar el nombre)', async () => {
    const type = await service.create({ name: 'Doble', capacity: 2, basePrice: 180 });
    expect((await service.update(type.id, { basePrice: 200 })).basePrice).toBe(200);
    expect((await service.update(type.id, { name: 'Doble' })).name).toBe('Doble');
    expect((await service.update(type.id, { name: 'Doble Plus' })).name).toBe('Doble Plus');
  });

  it('elimina un tipo y luego no lo encuentra', async () => {
    const type = await service.create({ name: 'Suite', capacity: 4, basePrice: 400 });
    await service.remove(type.id);
    await expect(service.findOne(type.id)).rejects.toThrow(NotFoundException);
  });
});
