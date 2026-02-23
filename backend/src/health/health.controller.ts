import { Controller, Get } from '@nestjs/common';
import { Public } from '../modules/auth/public.decorator';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  get() {
    return {
      status: 'ok',
      env: process.env.NODE_ENV || 'development',
      time: new Date().toISOString(),
    };
  }
}
