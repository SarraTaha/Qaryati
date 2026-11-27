import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

export function createOpenApiDocument(
  app: INestApplication,
  apiVersion: string,
): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Qaryati API')
    .setDescription('Structured knowledge platform for Palestinian villages')
    .setVersion(apiVersion)
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config);
}
