import { LegalPage, legalMetadata } from '@/features/legal/components/legal-page';
import { TERMS } from '@/features/legal/terms';

export const metadata = legalMetadata(TERMS);

export default function TermsPage() {
  return <LegalPage text={TERMS} />;
}
