import { handleBffRequest } from '@/server/bff';

/** Forwards /api/v1/* to apps/api (see src/server/bff.ts). */
async function handler(request: Request, ctx: RouteContext<'/api/v1/[...path]'>) {
  const { path } = await ctx.params;
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    return Response.json(
      { error: { code: 'INTERNAL_ERROR', message: 'সার্ভারের সেটিং ঠিক নেই' } },
      { status: 500 },
    );
  }
  // Encode each segment again, so a decoded ".." or "/" cannot leave /api/v1 on the API.
  return handleBffRequest(request, path.map(encodeURIComponent).join('/'), {
    apiUrl,
    secureCookies: process.env.NODE_ENV === 'production',
  });
}

export { handler as DELETE, handler as GET, handler as PATCH, handler as POST, handler as PUT };
