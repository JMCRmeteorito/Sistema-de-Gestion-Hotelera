import { VersionController } from './version.controller';

describe('VersionController', () => {
  const originalVersion = process.env.APP_VERSION;
  const originalCommit = process.env.GIT_COMMIT;

  afterEach(() => {
    if (originalVersion === undefined) {
      delete process.env.APP_VERSION;
    } else {
      process.env.APP_VERSION = originalVersion;
    }
    if (originalCommit === undefined) {
      delete process.env.GIT_COMMIT;
    } else {
      process.env.GIT_COMMIT = originalCommit;
    }
  });

  it('devuelve la versión y el commit desde las variables de entorno', () => {
    process.env.APP_VERSION = '0.2.0';
    process.env.GIT_COMMIT = 'abc1234';

    expect(new VersionController().getVersion()).toEqual({
      version: '0.2.0',
      commit: 'abc1234',
    });
  });

  it('usa valores por defecto cuando no hay variables de entorno', () => {
    delete process.env.APP_VERSION;
    delete process.env.GIT_COMMIT;

    expect(new VersionController().getVersion()).toEqual({
      version: 'dev',
      commit: 'unknown',
    });
  });
});
