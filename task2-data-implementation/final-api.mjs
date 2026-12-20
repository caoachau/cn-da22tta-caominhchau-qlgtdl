import assert from 'node:assert/strict';
import { atomicJson, origin, readJson, runtimeFile, stateDir } from './runtime.mjs';

export const output = name => new URL(name, import.meta.url);
export const checkpointUrl = new URL('checkpoint.json', stateDir);

export function httpApi(base) {
  return async (route, token, body, method = body === undefined ? 'GET' : 'POST') => {
    const response = await fetch(base + '/api/v1' + route, {
      method, redirect: 'error', signal: AbortSignal.timeout(18000),
      headers: { ...(token && { authorization: 'Bearer ' + token }),
        ...(body !== undefined && { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.ok && response.headers.get('content-type')?.includes('text/csv')) return response.text();
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(`${method} ${route} ${response.status} ${payload?.error?.code ?? ''}`.trim());
      error.status = response.status;
      error.code = payload?.error?.code;
      throw error;
    }
    assert.ok(payload && 'data' in payload, route);
    return payload.data;
  };
}

export async function standardDemo() {
  const runtime = await readJson(runtimeFile);
  const checkpoint = await readJson(checkpointUrl);
  const response = await fetch(origin + '/__task2/identity', {
    redirect: 'error', headers: { 'x-nep-task2-key': runtime.localKey }, signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  const identity = await response.json();
  assert.deepEqual(identity, checkpoint.identity);
  for (const field of ['day', 'schema', 'markerHash', 'migrationHash', 'commit']) assert.equal(identity[field], runtime[field]);
  assert.equal(identity.driver, 'MOCK');
  assert.equal(identity.finance, 'DEMO');
  const api = httpApi(origin);
  const sessionsFile = new URL('sessions.json', stateDir);
  const sessions = await readJson(sessionsFile);
  const data = await readJson(output('data-prepared.json'));
  const getUser = async email => {
    const cached = sessions[email];
    if (cached) {
      try {
        const { user } = await api('/auth/me', cached.accessToken);
        if (user.email === email) return cached.accessToken;
      } catch (error) { if (![401, 403].includes(error.status)) throw error; }
    }
    const session = await api('/auth/login', null, { email, password: runtime.password });
    sessions[email] = { user: session.user, accessToken: session.accessToken };
    await atomicJson(sessionsFile, sessions);
    return session.accessToken;
  };
  const tokenFor = code => getUser(data.accounts.find(row => row.code === code).loginAlias);
  const admin = await getUser('task2-admin@example.invalid');
  assert.equal((await api('/admin/finance/receipts', admin)).source, 'DEMO');
  return { data, checkpoint, identity, api, admin, tokenFor };
}

export function localDay(day, offset) {
  return new Date(Date.parse(day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
}
