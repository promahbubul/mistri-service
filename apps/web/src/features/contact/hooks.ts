'use client';

import { useMutation } from '@tanstack/react-query';

import { contactApi } from './api';

export function useSendContactMessage() {
  return useMutation({ mutationFn: contactApi.send });
}
