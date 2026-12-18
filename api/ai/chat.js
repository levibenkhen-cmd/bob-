const instructions = 'You are the encouraging student and mentor study coach for The Business of You. Help the student and mentor think clearly, preserve the student’s voice and choices, ask no more than one short follow-up question, and never claim to access private records or make decisions for them.';

async function verifyAccount(request, body) {
  const supabaseUrl = process.env.SUPABASE_URL || 'https://viflfsqmgjlhiwytaysh.supabase.co';
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_-NhooSp76PoIDn8ke_a5kA_jvEj9lla';
  const authorization = request.headers.authorization;
  const token = typeof authorization === 'string' && authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!supabaseUrl || !publishableKey || !token) {
    const error = new Error('Sign in to use the AI coach.'); error.status = 401; throw error;
  }
  const headers = { apikey: publishableKey, authorization: `Bearer ${token}` };
  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers });
  if (!userResponse.ok) { const error = new Error('Your account session could not be verified.'); error.status = 401; throw error; }
  const user = await userResponse.json();
  const profileResponse = await fetch(`${supabaseUrl}/rest/v1/mentorize_profiles?id=eq.${encodeURIComponent(user.id)}&select=id,role,status`, { headers });
  if (!profileResponse.ok) { const error = new Error('Your account profile could not be verified.'); error.status = 403; throw error; }
  const profiles = await profileResponse.json();
  const profile = Array.isArray(profiles) ? profiles[0] : null;
  if (!profile || profile.status !== 'active' || !['student', 'mentor'].includes(profile.role)) {
    const error = new Error('Account access is not active.'); error.status = 403; throw error;
  }
  let studentId = typeof body?.studentId === 'string' ? body.studentId : '';
  if (profile.role === 'student') studentId = user.id;
  if (profile.role === 'mentor' && studentId) {
    const assignmentResponse = await fetch(`${supabaseUrl}/rest/v1/mentorize_assignments?student_id=eq.${encodeURIComponent(studentId)}&mentor_id=eq.${encodeURIComponent(user.id)}&active=eq.true&select=student_id`, { headers });
    if (!assignmentResponse.ok) { const error = new Error('Student access could not be verified.'); error.status = 403; throw error; }
    const assignments = await assignmentResponse.json();
    if (!Array.isArray(assignments) || !assignments.length) { const error = new Error('This student is not assigned to your mentor account.'); error.status = 403; throw error; }
  }
  return { role: profile.role, studentId };
}

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('allow', 'POST');
    return response.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST.' } });
  }
  let body = {};
  try {
    if (typeof request.body === 'string') body = JSON.parse(request.body);
    else if (request.body && typeof request.body === 'object') body = request.body;
  } catch {
    return response.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Send a valid JSON request.' } });
  }
  try {
    await verifyAccount(request, body);
  } catch (error) {
    return response.status(error.status || 401).json({ error: { code: 'AI_AUTH_FAILED', message: error.message } });
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return response.status(503).json({ error: { code: 'AI_NOT_CONFIGURED', message: 'AI is not configured on this deployment.' } });
  const messages = Array.isArray(body.messages) ? body.messages
    .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')
    .slice(-12)
    .map(item => ({ role: item.role, content: item.content.slice(0, 1400) })) : [];
  if (!messages.length) return response.status(422).json({ error: { code: 'INVALID_MESSAGES', message: 'Add a question for the AI coach.' } });
  const speaker = body.speaker === 'mentor' ? 'mentor' : 'student';
  const upstream = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-5-mini',
      instructions: `${instructions} The latest speaker is the ${speaker}.`,
      input: messages,
      max_output_tokens: 900,
      store: false
    })
  });
  const result = await upstream.json().catch(() => null);
  if (!upstream.ok) return response.status(upstream.status === 429 ? 429 : 502).json({ error: { code: 'AI_PROVIDER_ERROR', message: 'The AI coach could not answer right now. Please try again.' } });
  const text = (result?.output || []).flatMap(item => Array.isArray(item.content) ? item.content : [])
    .map(item => item.type === 'output_text' ? item.text : item.type === 'refusal' ? item.refusal : '')
    .filter(Boolean).join('\n').trim();
  if (!text) return response.status(502).json({ error: { code: 'EMPTY_AI_RESPONSE', message: 'The AI coach returned an empty answer.' } });
  return response.status(200).json({ text });
}
