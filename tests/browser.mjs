// Chạy sau npm run build. Cần Chromium, Playwright và PGlite (xem README).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/[[route]].js';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const { pgcrypto } = await import(process.env.PGLITE_MODULE ? new URL('./contrib/pgcrypto.js', 'file://' + process.env.PGLITE_MODULE) : '@electric-sql/pglite/contrib/pgcrypto');
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec("create role anon;create role authenticated;create schema auth;create schema extensions;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;create publication supabase_realtime;");
for (const f of ['01-schema', '02-security'])
    await db.exec(await readFile('sql/' + f + '.sql', 'utf8'));
const admin = randomUUID();
await db.query('insert into gv.members(uid,admin) values($1,true)', [admin]);
await db.exec("update gv.config set code=extensions.crypt('van-phong',extensions.gen_salt('bf'));");
const sessions = new Map();
const args = { join_station: ['code'], station_view: ['f', 'pg', 'nick'], station_action: ['op', 'd'], studio_action: ['op', 'd'] };
globalThis.fetch = async (url, options) => {
    const data = JSON.parse(options.body), path = new URL(url).pathname;
    if (path.startsWith('/auth/')) {
        const uid = path.endsWith('/signup') ? randomUUID() : admin;
        const token = randomUUID();
        sessions.set(token, uid);
        return Response.json({ access_token: token, refresh_token: token, expires_in: 3600 });
    }
    const rpc = path.split('/').pop(), uid = sessions.get(options.headers.Authorization.slice(7));
    try {
        const v = await db.transaction(async (tx) => { await tx.query("select set_config('app.uid',$1,true)", [uid]); const a = args[rpc].map(k => typeof data[k] === 'object' ? JSON.stringify(data[k]) : data[k]); return (await tx.query('select public.' + rpc + '(' + a.map((_, i) => '$' + (i + 1)).join(',') + ') v', a)).rows[0].v; });
        return Response.json(v ?? null);
    }
    catch (e) {
        return Response.json({ message: e.message }, { status: 400 });
    }
};
let server = createServer(async (req, res) => {
    const base = 'http://' + req.headers.host, path = new URL(req.url, base).pathname;
    try {
        if (path.startsWith('/api/')) {
            let body = '';
            for await (const chunk of req)
                body += chunk;
            const out = await onRequest({ request: new Request(base + path, { method: 'POST', headers: req.headers, body }), env: { SUPABASE_URL: 'https://test.invalid', SUPABASE_PUBLISHABLE_KEY: 'test' }, params: { route: [path.slice(5)] } });
            res.writeHead(out.status, { ...Object.fromEntries(out.headers), 'set-cookie': out.headers.getSetCookie() });
            res.end(await out.text());
        }
        else {
            const file = resolve('dist', '.' + (path === '/' ? '/index.html' : path));
            const types = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html' };
            res.writeHead(200, { 'content-type': types[extname(file)] || 'text/plain' });
            res.end(await readFile(file));
        }
    }
    catch {
        res.end('');
    }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
try {
    const employee = await browser.newContext({ viewport: { width: 390, height: 844 } }), dj = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const mobile = await employee.newPage(), desk = await dj.newPage();
    const errors = [];
    for (const tab of [mobile, desk]) {
        tab.on('pageerror', e => errors.push(e.message));
        tab.setDefaultTimeout(6500);
        await tab.route('https://www.youtube.com/oembed*', r => r.fulfill({ json: { title: 'Ca khúc thử nghiệm', author_name: 'Ban nhạc' } }));
        await tab.route('https://i.ytimg.com/**', r => r.abort());
    }
    await mobile.goto(url);
    await mobile.locator('#notice').filter({ hasText: 'Nhập mã' }).waitFor();
    await mobile.getByLabel('Mã truy cập văn phòng').fill('van-phong');
    await mobile.getByRole('button', { name: 'Vào trạm', exact: true }).click();
    await mobile.getByRole('heading', { name: 'Cảm xúc hôm nay' }).waitFor();
    await mobile.locator('#quick').click();
    await mobile.getByLabel('Tên hoặc biệt danh').fill('Hà');
    await mobile.getByLabel('Đường dẫn YouTube').fill('https://youtu.be/dQw4w9WgXcQ');
    await mobile.locator('#orderform summary').click();
    await mobile.getByLabel('Lời nhắn', { exact: true }).fill('Gửi cả nhóm!');
    await mobile.getByRole('button', { name: 'Gửi order', exact: true }).click();
    await mobile.waitForSelector('dialog', { state: 'hidden' });
    await mobile.getByText('Ca khúc thử nghiệm', { exact: true }).first().waitFor();
    await desk.goto(url);
    await desk.getByRole('button', { name: 'Đăng nhập quản trị' }).click();
    await desk.getByLabel('Email quản trị').fill('dj@example.test');
    await desk.getByLabel('Mật khẩu', { exact: true }).fill('test');
    await desk.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await desk.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await desk.getByText('Sắp phát', { exact: false }).first().waitFor();
    await mobile.reload();
    await mobile.getByRole('heading', { name: 'Sắp lên sóng' }).waitFor();
    await mobile.getByRole('button', { name: '❤️ 0', exact: true }).click();
    await mobile.getByRole('button', { name: '❤️ 1', exact: true }).waitFor();
    await mobile.getByRole('link', { name: 'Cá nhân' }).click();
    await mobile.getByRole('button', { name: 'Đã thích', exact: true }).click();
    await mobile.getByText('Ca khúc thử nghiệm', { exact: true }).waitFor();
    await desk.getByRole('button', { name: 'Mã QR vào trạm' }).click();
    const qr = await desk.locator('#modal img').getAttribute('src');
    assert(qr.startsWith('data:image/png;'));
    await desk.getByRole('button', { name: 'Đóng', exact: true }).click();
    await desk.getByRole('button', { name: 'Cài đặt trạm' }).click();
    await desk.getByRole('button', { name: 'Lưu cấu hình' }).click();
    await desk.waitForSelector('dialog', { state: 'hidden' });
    for (const tab of [mobile, desk])
        assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Tràn ngang');
    await mobile.getByRole('button', { name: 'Sáng / tối', exact: true }).click();
    await mobile.reload();
    assert(await mobile.locator('html').getAttribute('data-dark') !== null);
    assert.deepEqual(errors, []);
    console.log('Đạt Chromium: hai phiên riêng, vào trạm, gửi order + oEmbed giả lập, duyệt, hiển thị sau tải lại, tim, bộ lọc cá nhân, QR, lưu cấu hình, dark mode, không tràn ngang ở 390 và 1366 px.');
}
finally {
    await browser.close();
    await new Promise(r => server.close(r));
    await db.close();
}
