import { HealthController } from './health.controller';
import type { DataSource } from 'typeorm';

describe('HealthController', () => {
  it('reports that the API and database are available', async () => {
    const query = jest.fn().mockResolvedValue([{ '?column?': 1 }]);
    const dataSource = {
      query,
    } as unknown as DataSource;
    const controller = new HealthController(dataSource);

    await expect(controller.getHealth()).resolves.toEqual({
      status: 'ok',
      service: 'qaryati-api',
      database: 'up',
      timestamp: expect.any(String) as string,
    });
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('reports an unavailable database', async () => {
    const dataSource = {
      query: jest.fn().mockRejectedValue(new Error('connection failed')),
    } as unknown as DataSource;
    const controller = new HealthController(dataSource);

    await expect(controller.getHealth()).rejects.toMatchObject({
      status: 503,
      message: 'Database is unavailable',
    });
  });
});
