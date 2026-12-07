import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { FakeRepository, fakeRepositoryProvider } from '../testing/fake.repository';
import { Room } from '../inventory/rooms/room.entity';
import { RoomType } from '../inventory/room-types/room-type.entity';
import { CatalogService } from './catalog.service';

describe('CatalogService', () => {
  let service: CatalogService;
  let roomsService: RoomsService;
  let roomTypesService: RoomTypesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomTypesService,
        RoomsService,
        CatalogService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
      ],
    }).compile();

    service = module.get<CatalogService>(CatalogService);
    roomsService = module.get<RoomsService>(RoomsService);
    roomTypesService = module.get<RoomTypesService>(RoomTypesService);
  });

  it('debe listar solo habitaciones disponibles con capacidad, tarifa, amenidades e imágenes', async () => {
    const suiteType = await roomTypesService.create({
      name: 'Suite',
      description: 'Vista al mar',
      capacity: 4,
      basePrice: 300,
      amenities: ['WiFi', 'Jacuzzi'],
      images: ['https://img.hotel.com/suite-1.jpg'],
    });

    const standardType = await roomTypesService.create({
      name: 'Estándar',
      capacity: 2,
      basePrice: 120,
    });

    await roomsService.create({ number: '101', floor: 1, typeId: standardType.id });
    await roomsService.create({ number: '201', floor: 2, typeId: suiteType.id });
    await roomsService.create({
      number: '202',
      floor: 2,
      typeId: suiteType.id,
      status: RoomStatus.MAINTENANCE,
    });

    const catalog = await service.findAll();

    expect(catalog).toHaveLength(2);
    const suiteItem = catalog.find((item) => item.number === '201');
    const standardItem = catalog.find((item) => item.number === '101');

    expect(suiteItem).toMatchObject({
      typeName: 'Suite',
      capacity: 4,
      basePrice: 300,
      amenities: ['WiFi', 'Jacuzzi'],
      images: ['https://img.hotel.com/suite-1.jpg'],
    });
    expect(standardItem).toMatchObject({
      typeName: 'Estándar',
      capacity: 2,
      basePrice: 120,
      amenities: [],
      images: [],
    });
  });

  it('debe filtrar por huéspedes, tipo de habitación y rango de precio', async () => {
    const single = await roomTypesService.create({ name: 'Sencilla', capacity: 1, basePrice: 80 });
    const double = await roomTypesService.create({ name: 'Doble', capacity: 2, basePrice: 150 });
    const family = await roomTypesService.create({ name: 'Familiar', capacity: 5, basePrice: 280 });

    await roomsService.create({ number: '101', floor: 1, typeId: single.id });
    await roomsService.create({ number: '102', floor: 1, typeId: double.id });
    await roomsService.create({ number: '301', floor: 3, typeId: family.id });

    expect(await service.findAll({ guests: 2 })).toHaveLength(2);
    expect(await service.findAll({ typeId: double.id })).toHaveLength(1);
    expect(await service.findAll({ minPrice: 100, maxPrice: 200 })).toHaveLength(1);
    expect(await service.findAll({ minPrice: 200 })).toHaveLength(1);
    expect(await service.findAll({ maxPrice: 100 })).toHaveLength(1);
  });

  it('debe filtrar habitaciones ocupadas en el rango de fechas solicitado', async () => {
    const type = await roomTypesService.create({ name: 'Doble', capacity: 2, basePrice: 150 });
    const room1 = await roomsService.create({ number: '101', floor: 1, typeId: type.id });
    const room2 = await roomsService.create({ number: '102', floor: 1, typeId: type.id });

    await service.registerBlockedRange(room1.id, '2026-12-10', '2026-12-15');

    const overlapping = await service.findAll({ checkIn: '2026-12-12', checkOut: '2026-12-14' });
    expect(overlapping).toHaveLength(1);
    expect(overlapping[0].id).toBe(room2.id);

    const nonOverlapping = await service.findAll({ checkIn: '2026-12-15', checkOut: '2026-12-18' });
    expect(nonOverlapping).toHaveLength(2);
  });

  it('debe lanzar BadRequestException ante filtros de fechas o precios inválidos', async () => {
    await expect(service.findAll({ minPrice: 300, maxPrice: 100 })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.findAll({ checkIn: '2026-12-10' })).rejects.toThrow(BadRequestException);
    await expect(service.findAll({ checkOut: '2026-12-15' })).rejects.toThrow(BadRequestException);
    await expect(
      service.findAll({ checkIn: '2026-12-15', checkOut: '2026-12-10' }),
    ).rejects.toThrow(BadRequestException);

    const type = await roomTypesService.create({ name: 'Doble', capacity: 2, basePrice: 150 });
    const room = await roomsService.create({ number: '101', floor: 1, typeId: type.id });
    await expect(
      service.registerBlockedRange(room.id, '2026-12-15', '2026-12-15'),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe obtener el detalle de una habitación por id o lanzar NotFoundException', async () => {
    const type = await roomTypesService.create({ name: 'Deluxe', capacity: 3, basePrice: 220 });
    const room = await roomsService.create({ number: '401', floor: 4, typeId: type.id });

    const detail = await service.findOne(room.id);
    expect(detail.number).toBe('401');
    expect(detail.typeName).toBe('Deluxe');

    await expect(service.findOne('id-inexistente')).rejects.toThrow(NotFoundException);
  });

  it('filtra reservas activas persistidas cuando el repositorio de reservas está disponible', async () => {
    const moduleWithRepo: TestingModule = await Test.createTestingModule({
      providers: [
        RoomTypesService,
        RoomsService,
        CatalogService,
        fakeRepositoryProvider(RoomType),
        fakeRepositoryProvider(Room),
        fakeRepositoryProvider(Reservation),
      ],
    }).compile();

    const catalogWithRepo = moduleWithRepo.get(CatalogService);
    const typesSvc = moduleWithRepo.get(RoomTypesService);
    const roomsSvc = moduleWithRepo.get(RoomsService);
    const resRepo = moduleWithRepo.get<FakeRepository<Reservation>>(
      getRepositoryToken(Reservation),
    );

    const type = await typesSvc.create({ name: 'Doble', capacity: 2, basePrice: 180000 });
    const r1 = await roomsSvc.create({ number: '201', floor: 2, typeId: type.id });
    const r2 = await roomsSvc.create({ number: '202', floor: 2, typeId: type.id });

    await resRepo.save(
      resRepo.create({
        code: 'RES-901',
        roomId: r1.id,
        checkIn: '2026-12-10',
        checkOut: '2026-12-15',
        guests: 2,
        status: ReservationStatus.CONFIRMED,
        totalAmount: 900000,
      }),
    );

    const available = await catalogWithRepo.findAll({
      checkIn: '2026-12-11',
      checkOut: '2026-12-13',
    });
    expect(available.map((r) => r.id)).toEqual([r2.id]);
  });
});