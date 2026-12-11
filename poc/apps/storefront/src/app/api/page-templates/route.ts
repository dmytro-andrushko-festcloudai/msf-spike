import { PAGE_TEMPLATE_CATEGORIES, PAGE_TEMPLATES } from '@msf/data';
import { requireClaims } from '../../../lib/auth';
import { handle, json } from '../../../lib/http';

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    await requireClaims(req);
    return json({ categories: PAGE_TEMPLATE_CATEGORIES, templates: PAGE_TEMPLATES });
  });
}
