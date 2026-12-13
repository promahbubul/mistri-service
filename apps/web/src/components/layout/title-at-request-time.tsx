import { connection } from 'next/server';

/**
 * Tells Next.js that the title arriving after the static page is intended, because it depends on
 * the id in the URL. Put it inside <Suspense> on a page whose generateMetadata reads `params`.
 */
export async function TitleAtRequestTime() {
  await connection();
  return null;
}
