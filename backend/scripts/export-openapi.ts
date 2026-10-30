import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { createOpenApiDocument } from '../src/swagger';

async function exportOpenApi(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  const config = app.get(ConfigService);
  const apiPrefix = config.getOrThrow<string>('API_PREFIX');
  const apiVersion = config.getOrThrow<string>('API_VERSION');
  app.setGlobalPrefix(`${apiPrefix}/v${apiVersion}`);
  await app.init();
  const document = createOpenApiDocument(app, apiVersion);
  const output = resolve(process.cwd(), '..', 'docs', 'api', 'openapi.json');
  await writeFile(output, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  await app.close();
  process.stdout.write(`OpenAPI document written to ${output}\n`);
}

void exportOpenApi();
