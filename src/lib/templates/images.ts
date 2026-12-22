import type { TemplateId } from '@/lib/model/schema';

/** Pre-rendered samples (see `npm run thumbnails`), so choosing a template costs little data. */
export const templateImage = (id: TemplateId) => `${import.meta.env.BASE_URL}templates/${id}.webp`;
