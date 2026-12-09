import { z } from 'zod';

export const Href = z
  .string()
  .regex(/^(\/(?![\/\\])|https:\/\/)/, { message: 'Посилання має починатися з "/" або "https://"' })
  .describe('Посилання: лише відносне, що починається з одного "/" (не "//" і не "/\\"), або абсолютне з "https://"');
