import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

interface HealthResponse {
  status: 'ok';
  service: 'qaryati-api';
  timestamp: string;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Check API availability' })
  @ApiOkResponse({ description: 'The API is available.' })
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      service: 'qaryati-api',
      timestamp: new Date().toISOString(),
    };
  }
}
