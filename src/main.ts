import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import helmet from 'helmet';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { AppModule } from './app.module';
import { Env, parseCorsOrigins } from './config/env.validation';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService<Env, true>);

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(compression());

  const corsOrigins = parseCorsOrigins(
    config.get('CORS_ORIGINS', { infer: true }),
  );

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  const enableSwagger = config.get('ENABLE_SWAGGER', { infer: true });
  if (enableSwagger) {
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
      .addTag('delivery-places')
      .addTag('settings')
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
  }

  const port = config.get('PORT', { infer: true });
  await app.listen(port);

  console.log(`Snacky API listening on http://localhost:${port}`);
  console.log(`CORS origins: ${corsOrigins.join(', ')}`);
  if (enableSwagger) {
    console.log(`Swagger docs at http://localhost:${port}/docs`);
  }
}

void bootstrap();
