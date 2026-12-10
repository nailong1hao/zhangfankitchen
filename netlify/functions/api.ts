import { handleNetlifyRequest } from '../../backend/src/netlifyHandler.js';

export const config = {
  path: '/api/*',
};

export default async function handler(req: Request, context: Record<string, unknown>) {
  return handleNetlifyRequest(req, context);
}
