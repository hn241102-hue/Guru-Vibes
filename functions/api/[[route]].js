// Same-origin facade. The long-lived refresh token stays in an HttpOnly cookie.
export async function onRequest({ request, env, params }) {
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    if (request.method !== 'POST' || request.headers.get('Origin') !== new URL(request.url).origin)
        return reply({ message: 'Yêu cầu không hợp lệ.' }, 403);
    if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY)
        return reply({ message: 'Chưa kết nối Supabase. Xem bước cấu hình trong README.' }, 503);
    const path = [params.route].flat().join('/');
    const cookie = Object.fromEntries((request.headers.get('Cookie') || '').split(/; */).filter(x => x.includes('=')).map(x => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
    const set = (k, v, age) => headers.append('Set-Cookie', k + '=' + v + '; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age);
    const key = env.SUPABASE_PUBLISHABLE_KEY;
    async function upstream(path, body, token) {
        const res = await fetch(env.SUPABASE_URL.replace(/\/$/, '') + path, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
        const raw = await res.text();
        const data = raw ? JSON.parse(raw) : null;
        if (!res.ok)
            throw Object.assign(new Error(data?.message || data?.msg || 'Đăng nhập không thành công.'), { status: res.status });
        return data;
    }
    try {
        const raw = await request.text();
        if (raw.length > 30000)
            return reply({ message: 'Dữ liệu quá dài.' }, 413);
        const body = JSON.parse(raw || '{}');
        let token = cookie.gv_access;
        const session = s => { token = s.access_token; set('gv_access', token, Math.max(1, s.expires_in - 90)); set('gv_refresh', s.refresh_token, 2592000); };
        if (path === 'logout') {
            try {
                if (token)
                    await upstream('/auth/v1/logout', {}, token);
            }
            finally {
                set('gv_access', '', 0);
                set('gv_refresh', '', 0);
            }
            return reply(true);
        }
        if (path === 'login') {
            session(await upstream('/auth/v1/token?grant_type=password', { email: body.email, password: body.password }));
            return reply(true);
        }
        if (!token && cookie.gv_refresh) {
            try {
                session(await upstream('/auth/v1/token?grant_type=refresh_token', { refresh_token: cookie.gv_refresh }));
            }
            catch (e) {
                if (e.status >= 500)
                    throw e;
                set('gv_refresh', '', 0);
                return reply({ message: 'Phiên đã hết hạn. Vui lòng thử lại.' }, 401);
            }
        }
        if (path === 'start') {
            if (!token)
                session(await upstream('/auth/v1/signup', {}));
            return reply(true);
        }
        if (!token)
            return reply({ message: 'Vui lòng tải lại để mở phiên.' }, 401);
        if (path === 'live')
            return reply({ url: env.SUPABASE_URL, key, token });
        if (!['join_station', 'station_view', 'station_action', 'studio_action'].includes(path))
            return reply({}, 404);
        return reply(await upstream('/rest/v1/rpc/' + path, body, token));
    }
    catch (e) {
        return reply({ message: e.status ? e.message : 'Không kết nối được dịch vụ. Hãy thử lại.' }, e.status || 503);
    }
}
