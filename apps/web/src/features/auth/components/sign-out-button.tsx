'use client';

import { LogOut } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api-error';

import { useLogout } from '../hooks';

export function SignOutButton({ className }: { className?: string }) {
  const logout = useLogout();
  return (
    <Button
      type="button"
      variant="ghost"
      className={className}
      disabled={logout.busy}
      onClick={() =>
        logout.mutate(undefined, {
          onError: (error) => toast.error(toApiError(error).message),
        })
      }
    >
      <LogOut aria-hidden />
      {logout.busy ? 'লগআউট হচ্ছে…' : 'লগআউট'}
    </Button>
  );
}
