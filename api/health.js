export default function handler(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('allow', 'GET');
    return response.status(405).json({ error: 'Use GET.' });
  }
  const configured = typeof process.env.OPENAI_API_KEY === 'string' && process.env.OPENAI_API_KEY.trim().length > 0;
  return response.status(200).json({ status: 'ok', aiConfigured: configured, provider: configured ? 'openai' : 'not-configured' });
}
