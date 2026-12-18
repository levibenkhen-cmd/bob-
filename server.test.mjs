import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, loadLocalEnvironment } from "./server.mjs";

let server;
let unconfiguredServer;
let baseUrl;
let unconfiguredUrl;
let receivedRequest;

before(async () => {
  server = createServer({
    apiKey: "test-key",
    supabaseLiveEnabled: false,
    fetchImpl: async (url, options) => {
      receivedRequest = { url, options };
      return new Response(JSON.stringify({
        output: [{ type: "message", content: [{ type: "output_text", text: "Let's think through the first step together." }] }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  unconfiguredServer = createServer({ apiKey: "", supabaseLiveEnabled: false });
  await new Promise(resolve => unconfiguredServer.listen(0, "127.0.0.1", resolve));
  unconfiguredUrl = `http://127.0.0.1:${unconfiguredServer.address().port}`;
});

after(async () => {
  await Promise.all([server, unconfiguredServer]
    .filter(item => item?.listening)
    .map(item => new Promise((resolve, reject) => item.close(error => error ? reject(error) : resolve()))));
});

test("health reports whether the server has an API key without exposing it", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok", aiConfigured: true, provider: "openai" });
});

test("live configuration is disabled by default and never exposes a secret key", async () => {
  const disabled = await fetch(`${unconfiguredUrl}/api/live-config`);
  assert.deepEqual(await disabled.json(), { enabled: false });
  const instances = [
    createServer({ supabaseUrl: 'https://test-project.supabase.co', supabasePublishableKey: 'sb_publishable_test', supabaseLiveEnabled: true }),
    createServer({ supabaseUrl: 'https://test-project.supabase.co', supabasePublishableKey: 'sb_secret_do-not-expose', supabaseLiveEnabled: true }),
    createServer({ supabaseUrl: 'https://test-project.supabase.co.evil.example', supabasePublishableKey: 'sb_publishable_test', supabaseLiveEnabled: true })
  ];
  try {
    for (const instance of instances) await new Promise(resolve => instance.listen(0, '127.0.0.1', resolve));
    const configs = await Promise.all(instances.map(async instance => (await fetch(`http://127.0.0.1:${instance.address().port}/api/live-config`)).json()));
    assert.deepEqual(configs[0], { enabled: true, url: 'https://test-project.supabase.co', publishableKey: 'sb_publishable_test' });
    assert.deepEqual(configs[1], { enabled: false });
    assert.deepEqual(configs[2], { enabled: false });
  } finally {
    await Promise.all(instances.filter(instance => instance.listening).map(instance => new Promise(resolve => instance.close(resolve))));
  }
});

test("local environment loads public Supabase settings without exposing secrets", async () => {
  const directory = await mkdtemp(join(tmpdir(), "mentorize-env-"));
  const path = join(directory, ".env");
  const env = { SUPABASE_URL: 'https://existing.supabase.co' };
  try {
    await writeFile(path, 'SUPABASE_URL=https://test.supabase.co\nSUPABASE_PUBLISHABLE_KEY=sb_publishable_test\nSUPABASE_LIVE_ENABLED=true\nSUPABASE_SECRET_KEY=never-load\n');
    await loadLocalEnvironment({ path, env });
    assert.deepEqual(env, { SUPABASE_URL: 'https://existing.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', SUPABASE_LIVE_ENABLED: 'true' });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("chat reports missing server configuration without calling OpenAI", async () => {
  const response = await fetch(`${unconfiguredUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Question" }] })
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, "AI_NOT_CONFIGURED");
  assert.equal(receivedRequest, undefined);
});

test("chat sends conversation messages to OpenAI with storage disabled", async () => {
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ messages: [{ role: "user", content: "Can you explain gravity?" }] })
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: "Let's think through the first step together." });
  assert.equal(receivedRequest.url, "https://api.openai.com/v1/responses");
  assert.equal(receivedRequest.options.headers.authorization, "Bearer test-key");
  const body = JSON.parse(receivedRequest.options.body);
  assert.equal(body.store, false);
  assert.equal(body.input.length, 1);
  assert.equal(body.input[0].content, "Can you explain gravity?");
  assert.equal(body.instructions.includes("school counselor"), true);
  assert.equal(body.instructions.includes("third voice in a conversation"), true);
  assert.equal(body.instructions.includes("latest user turn is from the student"), true);
  assert.equal(body.instructions.includes("Think in layers before replying"), true);
  assert.equal(body.instructions.includes("Reference details and decisions"), true);
  assert.equal(body.instructions.includes("A mentor does not have to be present"), true);
  assert.equal(body.instructions.includes("Ask at most one relevant follow-up question"), true);
  assert.equal(body.instructions.includes("answer it before asking for more information"), true);
  assert.equal(body.instructions.includes("give the answer and explain the reasoning"), true);
  assert.equal(body.instructions.includes("If the student says it is graded work"), true);
  assert.equal(body.instructions.includes("Interpret misspellings and informal wording generously"), true);
  assert.equal(body.instructions.includes("Reply with a short structure"), false);
  assert.equal(body.max_output_tokens, 900);
});

test("chat gives mentors role-specific coaching ideas", async () => {
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({
      speaker: "mentor",
      messages: [{ role: "user", content: "How can I support a student interested in design?" }]
    })
  });
  assert.equal(response.status, 200);
  const body = JSON.parse(receivedRequest.options.body);
  assert.equal(body.instructions.includes("latest user turn is from the mentor"), true);
  assert.equal(body.instructions.includes("protecting the student's voice and choice"), true);
});

test("chat keeps recent student and coach turns for follow-up answers", async () => {
  const messages = [
    { role: "user", content: "I like building things." },
    { role: "assistant", content: "Would you like to build with paper or wood?" },
    { role: "user", content: "Paper. What could I try?" }
  ];
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ speaker: "student", messages })
  });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(receivedRequest.options.body).input, messages);
});

test("chat rejects unsupported speaker roles", async () => {
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({
      speaker: "admin",
      messages: [{ role: "user", content: "Question" }]
    })
  });
  assert.equal(response.status, 422);
});

test("mini-class adds interactive teaching instructions without changing chat mode", async () => {
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({
      mode: "lesson",
      speaker: "student",
      messages: [{ role: "user", content: "Teach me about gravity. I am a beginner." }]
    })
  });
  assert.equal(response.status, 200);
  const instructions = JSON.parse(receivedRequest.options.body).instructions;
  assert.ok(instructions.includes("interactive mini-class"));
  assert.ok(instructions.includes("Wait for the student's answer"));
  assert.ok(instructions.includes("give specific, accurate feedback"));
  assert.ok(instructions.includes("Never claim to enroll a student"));

  const chat = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ mode: "chat", messages: [{ role: "user", content: "Hello" }] })
  });
  assert.equal(chat.status, 200);
  assert.equal(JSON.parse(receivedRequest.options.body).instructions.includes("interactive mini-class"), false);

  const invalid = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ mode: "exam", messages: [{ role: "user", content: "Question" }] })
  });
  assert.equal(invalid.status, 422);
});

test("chat ignores profile fields and rejects oversized messages", async () => {
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Alex", messages: [{ role: "user", content: "A question" }] })
  });
  assert.equal(response.status, 200);
  const body = JSON.parse(receivedRequest.options.body);
  assert.equal(JSON.stringify(body.input).includes("Alex"), false);

  const tooLong = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "x".repeat(1_401) }] })
  });
  assert.equal(tooLong.status, 422);
});

test("check-in asks about the mentor call and other classes without receiving private records", async () => {
  const messages = [{ role: "user", content: "Start a check-in about my mentor call." }];
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ mode: "checkin", speaker: "student", messages, booking: { topic: "private-note" } })
  });
  assert.equal(response.status, 200);
  const body = JSON.parse(receivedRequest.options.body);
  assert.ok(body.instructions.includes("first ask how the mentor call went"));
  assert.ok(body.instructions.includes("then ask how another class is going"));
  assert.ok(body.instructions.includes("Do not assume a call happened"));
  assert.ok(body.instructions.includes("Respect requests to skip"));
  assert.ok(!body.instructions.includes("You are running an interactive mini-class"));
  assert.deepEqual(body.input, messages);
  assert.ok(!JSON.stringify(body).includes("private-note"));
});

test("chat rejects cross-origin requests", async () => {
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://example.com" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Question" }] })
  });
  assert.equal(response.status, 403);
});

test("assignment drafting sends only mentor work and requires a single mentor turn", async () => {
  let draftRequest;
  let draftResponse = { output: [{ content: [{ type: "output_text", text: "Your task: compare the budgets." }] }] };
  let draftStatus = 200;
  const draftServer = createServer({
    apiKey: "test-key",
    supabaseLiveEnabled: false,
    fetchImpl: async (url, options) => {
      draftRequest = options;
      return new Response(JSON.stringify(draftResponse), { status: draftStatus });
    }
  });
  await new Promise(resolve => draftServer.listen(0, "127.0.0.1", resolve));
  const draftUrl = `http://127.0.0.1:${draftServer.address().port}`;
  try {
    const source = "Compare two sample budgets. Show three differences. Hand in a short paragraph.";
    const response = await fetch(`${draftUrl}/api/ai/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: draftUrl },
      body: JSON.stringify({
        mode: "assignment", speaker: "mentor",
        messages: [{ role: "user", content: source }],
        studentName: "Not sent upstream"
      })
    });
    assert.equal(response.status, 200);
    const body = JSON.parse(draftRequest.body);
    assert.deepEqual(body.input, [{ role: "user", content: source }]);
    assert.ok(body.instructions.includes("Preserve all requirements"));
    assert.ok(body.instructions.includes("must check accuracy and approve"));
    assert.ok(body.instructions.includes("Do not solve the assignment"));
    assert.ok(body.instructions.includes("not a delivered assignment"));
    assert.equal(body.store, false);
    assert.ok(!JSON.stringify(body).includes("Not sent upstream"));
    for (const payload of [
      { mode: "assignment", speaker: "student", messages: [{ role: "user", content: source }] },
      { mode: "assignment", speaker: "mentor", messages: [
        { role: "assistant", content: "Earlier chat" }, { role: "user", content: source }
      ] }
    ]) {
      const invalid = await fetch(`${draftUrl}/api/ai/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: draftUrl },
        body: JSON.stringify(payload)
      });
      assert.equal(invalid.status, 422);
    }
    for (const failure of [
      { body: {}, upstreamStatus: 200, status: 502, code: "EMPTY_AI_RESPONSE" },
      { body: {}, upstreamStatus: 500, status: 503, code: "AI_PROVIDER_ERROR" }
    ]) {
      draftResponse = failure.body;
      draftStatus = failure.upstreamStatus;
      const failed = await fetch(`${draftUrl}/api/ai/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: draftUrl },
        body: JSON.stringify({
          mode: "assignment", speaker: "mentor", messages: [{ role: "user", content: source }]
        })
      });
      assert.equal(failed.status, failure.status);
      assert.equal((await failed.json()).error.code, failure.code);
    }
  } finally {
    await new Promise((resolve, reject) => draftServer.close(error => error ? reject(error) : resolve()));
  }
});

test("static server routes the old demo URL home and keeps environment files private", async () => {
  const page = await fetch(`${baseUrl}/mentorize.html`, { redirect: "manual" });
  assert.equal(page.status, 302);
  assert.equal(page.headers.get("location"), "./");
  const homepage = await fetch(`${baseUrl}/`);
  assert.equal(homepage.status, 200);
  assert.match(await homepage.text(), /Turn a question into forward motion/);
  const secret = await fetch(`${baseUrl}/.env`);
  assert.equal(secret.status, 404);
});

test("local AI verifies its model and supports every activity without a key or cloud requests", async () => {
  const calls = [];
  let models = [{ name: "qwen2.5:3b" }];
  let reply = { message: { role: "assistant", content: "Gravity pulls things toward Earth." } };
  let replyStatus = 200;
  let offline = false;
  const localServer = createServer({
    provider: "ollama", apiKey: "", localModel: "qwen2.5:3b", supabaseLiveEnabled: false,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      assert.ok(url.startsWith("http://127.0.0.1:11434/"));
      if (offline) throw new Error("Connection refused");
      if (url.endsWith("/api/tags")) return Response.json({ models });
      return Response.json(reply, { status: replyStatus });
    }
  });
  await new Promise(resolve => localServer.listen(0, "127.0.0.1", resolve));
  const localBase = `http://127.0.0.1:${localServer.address().port}`;
  const ask = payload => fetch(`${localBase}/api/ai/chat`, {
    method: "POST", headers: { "content-type": "application/json", origin: localBase },
    body: JSON.stringify(payload)
  });
  try {
    const health = await fetch(`${localBase}/api/health`);
    assert.deepEqual(await health.json(), { status: "ok", aiConfigured: true, provider: "ollama" });
    for (const [mode, expected] of [
      ["chat", "latest user turn is from the student"],
      ["lesson", "interactive mini-class"],
      ["checkin", "first ask how the mentor call went"],
      ["assignment", "Preserve all requirements"]
    ]) {
      const messages = [{ role: "user", content: "Explain gravity." }];
      const response = await ask({
        mode, speaker: mode === "assignment" ? "mentor" : "student",
        messages, studentName: "Must not be forwarded"
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { text: "Gravity pulls things toward Earth." });
      const { options } = calls.at(-1);
      assert.equal(options.headers.authorization, undefined);
      const body = JSON.parse(options.body);
      assert.equal(body.model, "qwen2.5:3b");
      assert.equal(body.stream, false);
      assert.equal(body.options.num_predict, 900);
      assert.ok(body.messages[0].content.includes(expected));
      assert.deepEqual(body.messages.slice(1), messages);
      assert.ok(!options.body.includes("Must not be forwarded"));
    }
    const conversation = [
      { role: "user", content: "I enjoy making paper models." },
      { role: "assistant", content: "What would you like to build?" },
      { role: "user", content: "A bridge." }
    ];
    assert.equal((await ask({ messages: conversation })).status, 200);
    assert.deepEqual(JSON.parse(calls.at(-1).options.body).messages.slice(1), conversation);
    const invalid = await ask({ mode: "assignment", speaker: "student", messages: [conversation[0]] });
    assert.equal(invalid.status, 422);
    models = [];
    const missing = await (await fetch(`${localBase}/api/health`)).json();
    assert.equal(missing.aiConfigured, false);
    assert.ok(missing.message.includes("ollama pull qwen2.5:3b"));
    reply = { message: { content: "" } };
    const empty = await ask({ messages: [conversation[0]] });
    assert.equal(empty.status, 502);
    assert.equal((await empty.json()).error.code, "EMPTY_AI_RESPONSE");
    replyStatus = 404;
    const missingModel = await ask({ messages: [conversation[0]] });
    assert.equal(missingModel.status, 502);
    assert.ok((await missingModel.json()).error.message.includes("ollama pull"));
    offline = true;
    const unavailable = await ask({ messages: [conversation[0]] });
    assert.equal(unavailable.status, 502);
    assert.equal((await unavailable.json()).error.code, "AI_UNAVAILABLE");
    const unavailableHealth = await (await fetch(`${localBase}/api/health`)).json();
    assert.equal(unavailableHealth.aiConfigured, false);
    assert.ok(unavailableHealth.message.includes("offline"));
  } finally {
    await new Promise((resolve, reject) => localServer.close(error => error ? reject(error) : resolve()));
  }
});

test("AI configuration rejects unsupported providers and cloud-tagged local models", () => {
  assert.throws(() => createServer({ provider: "invalid" }), /AI_PROVIDER/);
  assert.throws(() => createServer({ provider: "ollama", localModel: "qwen3:cloud" }), /local model/);
});

test("custom voice endpoint validates requests and returns local audio", async () => {
  const calls = [];
  const voiceServer = createServer({
    apiKey: "",
    voiceService: {
      async available() { return true; },
      async synthesize(text, signal) {
        calls.push({ text, signal });
        return Buffer.from("RIFF-test-audio");
      }
    }
  });
  await new Promise(resolve => voiceServer.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${voiceServer.address().port}`;
  const request = (body, origin = url) => fetch(`${url}/api/voice/speech`, {
    method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify(body)
  });
  try {
    assert.deepEqual(await (await fetch(`${url}/api/voice/status`)).json(), { available: true });
    assert.equal((await request({ text: "Hello" }, "https://example.com")).status, 403);
    assert.equal((await request({ text: "" })).status, 422);
    assert.equal((await request({ text: "a".repeat(4001) })).status, 422);
    assert.equal(calls.length, 0);
    const response = await request({ text: "  Hello there  " });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "audio/wav");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(Buffer.from(await response.arrayBuffer()).toString(), "RIFF-test-audio");
    assert.equal(calls[0].text, "Hello there");
    assert.equal(calls[0].signal.aborted, false);
  } finally {
    await new Promise((resolve, reject) => voiceServer.close(error => error ? reject(error) : resolve()));
  }
});

test("custom voice endpoint reports failures and cancels disconnected requests", async () => {
  let markStarted;
  let markCancelled;
  const started = new Promise(resolve => { markStarted = resolve; });
  const cancelled = new Promise(resolve => { markCancelled = resolve; });
  const voiceServer = createServer({
    apiKey: "",
    voiceService: {
      async available() { return false; },
      async synthesize(text, signal) {
        if (text === "busy") {
          const error = new Error("The custom voice is busy.");
          error.status = 429;
          throw error;
        }
        markStarted();
        await new Promise(resolve => signal.addEventListener("abort", resolve, { once: true }));
        markCancelled();
        throw new Error("Cancelled");
      }
    }
  });
  await new Promise(resolve => voiceServer.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${voiceServer.address().port}`;
  const request = (text, signal) => fetch(`${url}/api/voice/speech`, {
    method: "POST", headers: { "content-type": "application/json", origin: url },
    body: JSON.stringify({ text }), signal
  });
  try {
    assert.deepEqual(await (await fetch(`${url}/api/voice/status`)).json(), { available: false });
    const busy = await request("busy");
    assert.equal(busy.status, 429);
    assert.match((await busy.json()).error.message, /busy/);
    const controller = new AbortController();
    const pending = request("cancel", controller.signal);
    await started;
    controller.abort();
    await assert.rejects(pending, { name: "AbortError" });
    await cancelled;
  } finally {
    await new Promise((resolve, reject) => voiceServer.close(error => error ? reject(error) : resolve()));
  }
});

test("Cohere evaluation requires test acknowledgement and limits modes", async () => {
  const calls = [];
  let upstreamStatus = 200;
  let result = { finish_reason: "COMPLETE", message: { content: [{ type: "text", text: "A test answer." }] } };
  const cohereServer = createServer({
    provider: "cohere", cohereKey: "test-cohere-key", cohereModel: "test-model", supabaseLiveEnabled: false,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return Response.json(result, { status: upstreamStatus });
    }
  });
  await new Promise(resolve => cohereServer.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${cohereServer.address().port}`;
  const ask = payload => fetch(`${url}/api/ai/chat`, {
    method: "POST", headers: { "content-type": "application/json", origin: url },
    body: JSON.stringify(payload)
  });
  try {
    assert.deepEqual(await (await fetch(`${url}/api/health`)).json(), { status: "ok", aiConfigured: true, provider: "cohere" });
    const messages = [{ role: "user", content: "What is gravity?" }];
    assert.equal((await ask({ messages, mode: "chat" })).status, 403);
    assert.equal((await ask({ messages, mode: "checkin", testOnlyAcknowledged: true })).status, 403);
    assert.equal((await ask({ messages, mode: "assignment", speaker: "mentor", testOnlyAcknowledged: true })).status, 403);
    const changed = await ask({ messages, mode: "chat", expectedProvider: "ollama", testOnlyAcknowledged: true });
    assert.equal(changed.status, 409);
    assert.equal((await changed.json()).error.code, "AI_PROVIDER_CHANGED");
    assert.equal(calls.length, 0);
    const response = await ask({ messages, mode: "lesson", speaker: "student", testOnlyAcknowledged: true });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { text: "A test answer." });
    assert.equal(calls[0].url, "https://api.cohere.com/v2/chat");
    assert.equal(calls[0].options.headers.authorization, "Bearer test-cohere-key");
    const body = JSON.parse(calls[0].options.body);
    assert.equal(body.model, "test-model");
    assert.equal(body.safety_mode, "STRICT");
    assert.ok(body.messages[0].content.includes("interactive mini-class"));
    assert.deepEqual(body.messages.slice(1), messages);
    assert.ok(!JSON.stringify(await (await fetch(`${url}/api/health`)).json()).includes("test-cohere-key"));
    result = { finish_reason: "MAX_TOKENS", message: { content: [{ type: "text", text: "partial" }] } };
    const partial = await ask({ messages, testOnlyAcknowledged: true });
    assert.equal(partial.status, 502);
    assert.equal((await partial.json()).error.code, "INCOMPLETE_AI_RESPONSE");
    upstreamStatus = 429;
    const limited = await ask({ messages, testOnlyAcknowledged: true });
    assert.equal(limited.status, 429);
    assert.match((await limited.json()).error.message, /test limit/);
  } finally {
    await new Promise((resolve, reject) => cohereServer.close(error => error ? reject(error) : resolve()));
  }
});
