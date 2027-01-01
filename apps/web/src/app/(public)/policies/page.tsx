import { LegalPage, legalMetadata } from '@/features/legal/components/legal-page';
import { POLICIES } from '@/features/legal/policies';

export const metadata = legalMetadata(POLICIES);

export default function PoliciesPage() {
  return <LegalPage text={POLICIES} />;
}
