import { createContactMessageBodySchema } from '@/contracts';
import { z } from 'zod';

/** The form checks what the API checks; the topic starts empty so nobody sends the wrong one. */
export const contactFormSchema = createContactMessageBodySchema.extend({
  topic: z.string().min(1, 'যোগাযোগের বিষয় বাছুন').pipe(createContactMessageBodySchema.shape.topic),
});
export type ContactFormValues = z.input<typeof contactFormSchema>;
export type ContactFormOutput = z.output<typeof contactFormSchema>;

export const EMPTY_CONTACT_FORM: ContactFormValues = {
  name: '',
  phone: '',
  area: '',
  topic: '',
  message: '',
};

export const CONTACT_FORM_FIELDS = ['name', 'phone', 'area', 'topic', 'message'] as const;
