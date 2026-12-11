import { ROLES_KEY } from '../auth/decorators';
import { Role } from '../auth/role.enum';
import { AdminController } from './admin.controller';

describe('AdminController', () => {
  it('restringe todas las métricas al rol ADMINISTRADOR', () => {
    const roles = (method: keyof AdminController) =>
      Reflect.getMetadata(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(AdminController.prototype, method)?.value as object,
      ) as Role[] | undefined;

    expect(roles('dailyOccupancy')).toEqual([Role.ADMIN]);
    expect(roles('monthlyIncome')).toEqual([Role.ADMIN]);
    expect(roles('reservationsByStatus')).toEqual([Role.ADMIN]);
  });
});
