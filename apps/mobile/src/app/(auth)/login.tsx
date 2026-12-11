import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { BrandHeader } from '@/features/auth/components/brand-header';
import { LoginForm } from '@/features/auth/components/login-form';

export default function LoginScreen() {
  return (
    <Screen edges={['top', 'bottom']}>
      <BrandHeader />
      <Card>
        <Text variant="heading">লগইন</Text>
        <LoginForm />
        <Button
          title="পাসওয়ার্ড ভুলে গেছেন?"
          variant="ghost"
          fullWidth
          onPress={() => router.push('/forgot-password')}
        />
      </Card>
      <Text color="textMuted" style={styles.center}>
        অ্যাকাউন্ট নেই?
      </Text>
      <Button
        title="নতুন অ্যাকাউন্ট খুলুন"
        variant="outline"
        fullWidth
        onPress={() => router.push('/register')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
