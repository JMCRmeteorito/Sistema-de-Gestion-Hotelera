import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { RoomStatus } from '../inventory/rooms/room-status.enum';
import { RoomsService } from '../inventory/rooms/rooms.service';
import { RoomTypesService } from '../inventory/room-types/room-types.service';
import { CatalogService } from './catalog.service';

describe('CatalogService', () => {
  let service: CatalogService;
  let roomsService: RoomsService;
  let roomTypesService: RoomTypesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RoomTypesService, RoomsService, CatalogService],
    }).compile();

    service = module.get<CatalogService>(CatalogService);
    roomsService = module.get<RoomsService>(RoomsService);
    roomTypesService = module.get<RoomTypesService>(RoomTypesService);
  });

  it('debe listar solo habitaciones disponibles con capacidad, tarifa, amenidades e imágenes', () => {
    const suiteType = roomTypesService.create({
      name: 'Suite',
      description: 'Vista al mar',
      capacity: 4,
      basePrice: 300,
    });
    suiteType.amenities = ['WiFi', 'Jacuzzi'];
    suiteType.images = ['https://img.hotel.com/suite-1.jpg'];

    const standardType = roomTypesService.create({
      name: 'Estándar',
      capacity: 2,
      basePrice: 120,
    });

    roomsService.create({ number: '101', floor: 1, typeId: standardType.id });
    roomsService.create({ number: '201', floor: 2, typeId: suiteType.id });
    roomsService.create({
      number: '202',
      floor: 2,
      typeId: suiteType.id,
      status: RoomStatus.MAINTENANCE,
    });

    const catalog = service.findAll();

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

  it('debe filtrar por huéspedes, tipo de habitación y rango de precio', () => {
    const single = roomTypesService.create({ name: 'Sencilla', capacity: 1, basePrice: 80 });
    const double = roomTypesService.create({ name: 'Doble', capacity: 2, basePrice: 150 });
    const family = roomTypesService.create({ name: 'Familiar', capacity: 5, basePrice: 280 });

    roomsService.create({ number: '101', floor: 1, typeId: single.id });
    roomsService.create({ number: '102', floor: 1, typeId: double.id });
    roomsService.create({ number: '301', floor: 3, typeId: family.id });

    expect(service.findAll({ guests: 2 })).toHaveLength(2);
    expect(service.findAll({ typeId: double.id })).toHaveLength(1);
    expect(service.findAll({ minPrice: 100, maxPrice: 200 })).toHaveLength(1);
    expect(service.findAll({ minPrice: 200 })).toHaveLength(1);
    expect(service.findAll({ maxPrice: 100 })).toHaveLength(1);
  });

  it('debe filtrar habitaciones ocupadas en el rango de fechas solicitado', () => {
    const type = roomTypesService.create({ name: 'Doble', capacity: 2, basePrice: 150 });
    const room1 = roomsService.create({ number: '101', floor: 1, typeId: type.id });
    const room2 = roomsService.create({ number: '102', floor: 1, typeId: type.id });

    service.registerBlockedRange(room1.id, '2026-12-10', '2026-12-15');

    const overlapping = service.findAll({ checkIn: '2026-12-12', checkOut: '2026-12-14' });
    expect(overlapping).toHaveLength(1);
    expect(overlapping[0].id).toBe(room2.id);

    const nonOverlapping = service.findAll({ checkIn: '2026-12-15', checkOut: '2026-12-18' });
    expect(nonOverlapping).toHaveLength(2);
  });

  it('debe lanzar BadRequestException ante filtros de fechas o precios inválidos', () => {
    expect(() => service.findAll({ minPrice: 300, maxPrice: 100 })).toThrow(BadRequestException);
    expect(() => service.findAll({ checkIn: '2026-12-10' })).toThrow(BadRequestException);
    expect(() => service.findAll({ checkOut: '2026-12-15' })).toThrow(BadRequestException);
    expect(() =>
      service.findAll({ checkIn: '2026-12-15', checkOut: '2026-12-10' }),
    ).toThrow(BadRequestException);

    const type = roomTypesService.create({ name: 'Doble', capacity: 2, basePrice: 150 });
    const room = roomsService.create({ number: '101', floor: 1, typeId: type.id });
    expect(() =>
      service.registerBlockedRange(room.id, '2026-12-15', '2026-12-15'),
    ).toThrow(BadRequestException);
  });

  it('debe obtener el detalle de una habitación por id o lanzar NotFoundException', () => {
    const type = roomTypesService.create({ name: 'Deluxe', capacity: 3, basePrice: 220 });
    const room = roomsService.create({ number: '401', floor: 4, typeId: type.id });

    const detail = service.findOne(room.id);
    expect(detail.number).toBe('401');
    expect(detail.typeName).toBe('Deluxe');

    expect(() => service.findOne('id-inexistente')).toThrow(NotFoundException);
  });
});