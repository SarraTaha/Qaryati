import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';

interface HealthResponse {
  status: 'ok';
  service: 'qaryati-api';
  database: 'up';
  timestamp: string;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  @ApiOperation({ summary: 'Check API and database availability' })
  @ApiOkResponse({
    description: 'The API and database are available.',
    schema: {
      type: 'object',
      required: ['status', 'service', 'database', 'timestamp'],
      properties: {
        status: { type: 'string', enum: ['ok'] },
        service: { type: 'string', enum: ['qaryati-api'] },
        database: { type: 'string', enum: ['up'] },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  })
  async getHealth(): Promise<HealthResponse> {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException('Database is unavailable');
    }

    return {
      status: 'ok',
      service: 'qaryati-api',
      database: 'up',
      timestamp: new Date().toISOString(),
    };
  }
}
