import health from './health.js';
import chat from './ai/chat.js';

export default function handler(request, response) {
  const path = request.url?.split('?')[0] || '';
  if (path === '/api/health') return health(request, response);
  if (path === '/api/ai/chat') return chat(request, response);
  return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } });
}
