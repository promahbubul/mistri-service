import { authUserSchema, changePasswordBodySchema, dataResponse } from '@mistri/shared';
import { z } from 'zod';

/**
 * What the BFF returns for login, register and a password change: the user, never the tokens
 * (they stay in httpOnly cookies). See src/server/bff.ts.
 */
export const webSessionResponseSchema = dataResponse(
  z.object({ user: authUserSchema, accessTokenExpiresAt: z.iso.datetime() }),
);
export type WebSession = z.output<typeof webSessionResponseSchema>['data'];

/**
 * The change-password form: the shared API body rules, plus the new password typed twice.
 * Only `currentPassword` and `newPassword` are sent.
 */
export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string(),
    newPassword: z.string(),
    confirmPassword: z.string(),
  })
  .superRefine((form, ctx) => {
    const body = changePasswordBodySchema.safeParse(form);
    if (!body.success) {
      for (const issue of body.error.issues) {
        ctx.addIssue({ code: 'custom', message: issue.message, path: issue.path });
      }
    }
    if (form.confirmPassword !== form.newPassword) {
      ctx.addIssue({ code: 'custom', message: 'দুটি পাসওয়ার্ড মিলছে না', path: ['confirmPassword'] });
    }
  });
export type ChangePasswordForm = z.infer<typeof changePasswordFormSchema>;
