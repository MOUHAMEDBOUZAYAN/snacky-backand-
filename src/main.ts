import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { AppModule } from './app.module';
import { Env, parseCorsOrigins } from './config/env.validation';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<Env, true>);

  const corsOrigins = parseCorsOrigins(
    config.get('CORS_ORIGINS', { infer: true }),
  );

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Snacky API')
    .setDescription(
      'Shared REST API for the Snacky React Native app and Next.js admin dashboard.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('health')
    .addTag('auth')
    .addTag('menu')
    .addTag('sauces')
    .addTag('orders')
    .addTag('ratings')
    .addTag('notifications')
    .addTag('reservations')
    .addTag('users')
    .addTag('uploads')
    .build();

  const document = cleanupOpenApiDoc(
    SwaggerModule.createDocument(app, swaggerConfig),
  );
  SwaggerModule.setup('docs', app, document);

  const port = config.get('PORT', { infer: true });
  await app.listen(port);

  console.log(`Snacky API listening on http://localhost:${port}`);
  console.log(`CORS origins: ${corsOrigins.join(', ')}`);
  console.log(`Swagger docs at http://localhost:${port}/docs`);
}

void bootstrap();
