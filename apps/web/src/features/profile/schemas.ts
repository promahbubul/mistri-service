import { updateMeBodySchema } from '@mistri/shared';
import { z } from 'zod';

/** The api's own rule for a name, but here it must be filled in. */
export const nameFormSchema = z.object({ name: updateMeBodySchema.shape.name.unwrap() });
export type NameFormValues = z.infer<typeof nameFormSchema>;
