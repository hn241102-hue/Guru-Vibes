import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/[[route]].js';
const env = { SUPABASE_URL: 'https://example.invalid', SUPABASE_PUBLISHABLE_KEY: 'test' };
function call(route, { origin = 'https://station.test', method = 'POST', cookie = '', body = {} } = {}) { return onRequest({ params: { route: route.split('/') }, env, request: new Request('https://station.test/api/' + route, { method, headers: { Origin: origin, Cookie: cookie }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) }) }); }
test('API kiểm tra origin và phiên', async () => { assert.equal((await call('station_view', { origin: 'https://other.test' })).status, 403); assert.equal((await call('station_view')).status, 401); });
test('Đăng nhập giữ refresh token trong cookie HttpOnly', async () => { const original = globalThis.fetch; try {
    globalThis.fetch = async () => Response.json({ access_token: 'a', refresh_token: 'b', expires_in: 3600 });
    const r = await call('login', { body: { email: 'test@example.test', password: 'test' } });
    assert.equal(await r.json(), true);
    assert(r.headers.getSetCookie().every(c => c.includes('HttpOnly') && c.includes('Secure') && c.includes('SameSite=Strict')));
}
finally {
    globalThis.fetch = original;
} });
test('Cấu hình thiếu hiển thị hướng dẫn', async () => { const r = await onRequest({ request: new Request('https://station.test/api/start', { method: 'POST', headers: { Origin: 'https://station.test' } }), env: {}, params: { route: ['start'] } }); assert.equal(r.status, 503); });
