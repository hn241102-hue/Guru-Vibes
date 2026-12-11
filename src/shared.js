export function videoId(value = '') {
    if (!value.trim())
        return '';
    let u;
    try {
        u = new URL(value);
    }
    catch {
        return '';
    }
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || u.port)
        return '';
    let id = '';
    if (u.hostname === 'youtu.be')
        id = u.pathname.slice(1);
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(u.hostname)) {
        if (u.pathname === '/watch')
            id = u.searchParams.get('v');
        else
            id = u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)\/?$/)?.[1];
    }
    return /^[\w-]{11}$/.test(id || '') ? id : '';
}
export const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const moods = ['🔥 Tràn đầy năng lượng', '☕ Chill cùng công việc', '💜 Một chút tâm trạng', '🎉 Vui vẻ, yêu đời', '🎯 Quyết tâm chốt deal', '🌿 Thư giãn, nhẹ nhàng', '🔋 Cần nạp năng lượng', '💸 Mong hôm nay có doanh số', '😴 Cần một chút tỉnh táo'];
export function csv(rows) { if (!rows.length)
    return ''; const keys = Object.keys(rows[0]); const q = v => '"' + String(v ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"'; return '\ufeff' + [keys, ...rows.map(r => keys.map(k => r[k]))].map(r => r.map(q).join(',')).join('\r\n'); }
export const vnDate = d => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
