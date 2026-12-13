import { LegalPage, legalMetadata } from '@/features/legal/components/legal-page';
import { PRIVACY } from '@/features/legal/privacy';

export const metadata = legalMetadata(PRIVACY);

export default function PrivacyPage() {
  return <LegalPage text={PRIVACY} />;
}
