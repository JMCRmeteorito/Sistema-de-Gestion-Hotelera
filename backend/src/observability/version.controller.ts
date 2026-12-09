import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators';

export interface VersionInfo {
  version: string;
  commit: string;
}

@Public()
@Controller('version')
export class VersionController {
  @Get()
  getVersion(): VersionInfo {
    return {
      version: process.env.APP_VERSION ?? 'dev',
      commit: process.env.GIT_COMMIT ?? 'unknown',
    };
  }
}
