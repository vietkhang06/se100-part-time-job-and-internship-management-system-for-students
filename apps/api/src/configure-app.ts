import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { GlobalExceptionFilter } from './shared/filters/http-exception.filter';

/** Shared HTTP boundary used by production bootstrap and production E2E. */
export function configureApplication(app: INestApplication): string[] {
  const config = app.get(ConfigService);
  const webUrl = config.get<string>('WEB_URL', 'http://localhost:13000');
  const allowedOrigins = webUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  // In development, also permit the fallback frontend ports.
  if (config.get<string>('NODE_ENV', 'development') === 'development') {
    if (!allowedOrigins.includes('http://localhost:3000')) allowedOrigins.push('http://localhost:3000');
    if (!allowedOrigins.includes('http://localhost:3001')) allowedOrigins.push('http://localhost:3001');
  }

  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id', 'x-correlation-id'],
    exposedHeaders: ['Content-Disposition'],
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());

  return allowedOrigins;
}
