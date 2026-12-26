import { Screen } from '@/components/ui/screen';
import { BrandHeader } from '@/features/auth/components/brand-header';
import { WelcomeChoice } from '@/features/auth/components/welcome-choice';

export default function WelcomeScreen() {
  return (
    <Screen plain edges={['top', 'bottom']}>
      <BrandHeader />
      <WelcomeChoice />
    </Screen>
  );
}
