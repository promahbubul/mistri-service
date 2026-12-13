/**
 * OpenAPI generation for apps/api (`src/contracts/openapi.ts`).
 * Kept out of the main entry so web/mobile bundles never include it.
 *
 * Usage in apps/api:
 *   const registry = createApiRegistry();
 *   registry.registerPath({ method: 'get', path: '/health', responses: { 200: { description: 'OK' } } });
 *   const doc = generateOpenApiDocument(registry);   // serve at /api/v1/docs
 */
import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';

export { OpenAPIRegistry };

/**
 * A registry with the bearer auth scheme. Schemas become reusable components through
 * zod's native `.meta({ id: 'Name' })` (no `extendZodWithOpenApi`, so zod is never mutated).
 */
export function createApiRegistry(): OpenAPIRegistry {
  const registry = new OpenAPIRegistry();
  registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });
  return registry;
}

export interface OpenApiInfo {
  version?: string;
  serverUrl?: string;
}

/** The generated OpenAPI 3.1 document (serve as JSON, feed to Swagger UI / openapi-typescript). */
export type OpenApiDocument = ReturnType<OpenApiGeneratorV31['generateDocument']>;

/** Build the OpenAPI 3.1 document for everything registered. */
export function generateOpenApiDocument(
  registry: OpenAPIRegistry,
  { version = '1.0.0', serverUrl = '/api/v1' }: OpenApiInfo = {},
): OpenApiDocument {
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Mistri 24/7 API',
      version,
      description: 'REST API for the Mistri 24/7 customer, worker and admin apps.',
    },
    servers: [{ url: serverUrl }],
  });
}
