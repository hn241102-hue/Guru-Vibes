import { videoId, esc as h, moods, csv, vnDate } from './shared.js';
import { listen } from './live.js';
import { qr } from './qr.js';
import { makePlayer } from './player.js';
const $ = s => document.querySelector(s), page = $('#page'), modal = $('#modal'), dialog = $('dialog');
const statuses = { pending: 'Chờ duyệt', ready: 'Đã duyệt', playing: 'Đang phát', played: 'Đã phát', rejected: 'Từ chối', failed: 'Lỗi video', published: 'Đã đăng' };
const filters = { latest: 'Mới nhất', popular: 'Nhiều tương tác', ready: 'Đang chờ phát', played: 'Đã phát hôm nay', mine: 'Bài của tôi', gift: 'Được tặng', liked: 'Đã thích' };
const features = { friday: 'Music Friday', lucky: 'Lucky Song', birthday: 'Mừng sinh nhật', deal: 'Ăn mừng chốt deal', confession: 'Tâm sự ẩn danh', top: 'Top Music', dj: 'DJ trong ngày', question: 'Câu hỏi hôm nay' };
const emojis = ['❤️', '🔥', '😂', '🎉', '🥰', '👏'];
let state, pg = 0, filter = 'latest', sort = 'time', timer, refreshTimer, req = 0, liveStop, nick = localStorage.gvNick || '', chartDays = 7;
const route = () => location.hash.slice(1) || 'home';
const has = k => state?.settings.features.includes(k);
const opt = (value, label, selected) => '<option value="' + h(value) + '" ' + (selected ? 'selected' : '') + '>' + h(label) + '</option>';
const field = (name, label, value = '', extra = '') => '<label>' + h(label) + '<input name="' + name + '" value="' + h(value) + '" ' + extra + '></label>';
const btn = (a, label, id = '', cls = '') => '<button type="button" data-a="' + a + '" data-id="' + h(id) + '" class="' + cls + '">' + h(label) + '</button>';
const flag = (a, label, on) => '<label class="check"><input type="checkbox" name="' + a + '" ' + (on ? 'checked' : '') + '>' + h(label) + '</label>';
const box = (title, body) => '<section class="box"><h2>' + h(title) + '</h2>' + body + '</section>';
const empty = msg => '<p class="empty">' + h(msg) + '</p>';
function toast(msg) { $('#toast').textContent = msg; clearTimeout(timer); timer = setTimeout(() => $('#toast').textContent = '', 5500); }
function open(html) { modal.innerHTML = html; if (!dialog.open)
    dialog.showModal(); }
function theme(dark) { document.documentElement.toggleAttribute('data-dark', dark); localStorage.gvDark = dark ? '1' : '0'; }
theme(localStorage.gvDark === '1');
$('#mode').onclick = () => theme(!document.documentElement.hasAttribute('data-dark'));
async function api(name, data = {}) { let r; try {
    r = await fetch('/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
}
catch {
    throw Error('Mất kết nối. Hãy kiểm tra mạng rồi thử lại.');
} const j = await r.json().catch(() => ({ message: 'Chưa kết nối được API của trạm. Hãy kiểm tra bản triển khai Cloudflare.' })); if (!r.ok || j?.message) {
    const known = { 'Invalid login credentials': 'Email hoặc mật khẩu chưa đúng.', 'Anonymous sign-ins are disabled': 'Quản trị viên cần bật đăng nhập ẩn danh trong Supabase.', 'over_email_send_rate_limit': 'Đã vượt số lượt gửi email. Vui lòng thử lại sau.' };
    throw Error(r.status === 429 ? 'Đang có quá nhiều lượt truy cập. Hãy thử lại sau.' : known[j?.message] || j?.message || 'Yêu cầu chưa thành công.');
} return j; }
const action = (op, d) => api('station_action', { op, d });
const studio = (op, d) => api('studio_action', { op, d });
const art = p => p?.video ? '<img class="art" loading="lazy" alt="" src="https://i.ytimg.com/vi/' + h(p.video) + '/mqdefault.jpg">' : '<span class="art">♫</span>';
const remaining = () => state.settings.limit ? Math.max(0, state.settings.limit - state.used) + ' lượt còn lại hôm nay' : 'Không giới hạn lượt';
function nav() { const items = [['home', '⌂', 'Trang chủ'], ['order', '＋', 'Order nhạc'], ['queue', '≋', 'Hàng chờ'], ...(has('top') ? [['top', '♬', 'Top Music']] : []), ['me', '◎', 'Cá nhân']]; $('nav').innerHTML = items.map(([r, i, l]) => '<a href="#' + r + '" class="' + (route() === r ? 'active' : '') + '"><i>' + i + '</i>' + l + '</a>').join(''); }
function clock() { const now = new Date(); $('#date').textContent = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: 'numeric', month: 'long' }).format(now); const hr = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(now)); $('#hello').textContent = 'Chào buổi ' + (hr < 11 ? 'sáng' : hr < 14 ? 'trưa' : hr < 18 ? 'chiều' : 'tối') + (nick ? ', ' + nick : '') + '!'; }
clock();
nav();
function gate(msg = '') { state = null; page.innerHTML = '<div class="hero"><div class="vinyl"></div><small>GURU VIBES</small><h1>Trạm âm nhạc<br>nội bộ</h1><p>Bật nhạc lên, kết nối cùng nhau.</p></div>' + box('Vào trạm âm nhạc', '<form id="join">' + field('code', 'Mã truy cập văn phòng', '', 'required type="password" maxlength="128" autocomplete="off"') + '<button class="primary">Vào trạm</button></form><div class="actions">' + btn('login', 'Đăng nhập quản trị') + btn('retry', 'Thử kết nối lại') + '</div>'); $('#notice').textContent = msg; }
async function start(code = '') { try {
    await api('start');
    if (!await api('join_station', { code })) {
        gate(code ? 'Mã chưa đúng hoặc phiên đang bị giới hạn.' : 'Nhập mã do quản trị viên cung cấp.');
        return;
    }
    await refresh();
    liveStop?.();
    liveStop = listen(() => api('live'), later);
}
catch (e) {
    gate(e.message);
} }
function later() { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => refresh().catch(e => {
    if (e.message === 'Cần mã truy cập văn phòng.') {
        liveStop?.();
        dialog.close();
        gate(e.message);
    } else $('#notice').textContent = e.message;
}), 350); }
async function refresh() { const seq = ++req; const r = route(); const f = r === 'top' ? 'top' : r === 'me' ? (['liked', 'messages'].includes(filter) ? filter : 'mine') : r === 'studio' ? (['history', 'all'].includes(filter) ? filter : 'review') : filter; const s = await api('station_view', { f, pg, nick }); if (seq !== req)
    return; state = s; render(); player.observe(s); }
const player = makePlayer({ studio, refresh, later, toast, get: () => state });
function status(p) { return state.queue[0]?.id === p.id ? 'Sắp phát' : statuses[p.status]; }
function card(p, compact = false) {
    const approved = !['pending', 'rejected'].includes(p.status);
    return '<article data-post="' + p.id + '"><div class="between"><span><span class="avatar">' + h((p.sender || '?').slice(0, 1)) + '</span> ' + h(p.sender) + '</span><small>' + h(new Date(p.created).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</small></div><div class="song">' + art(p) + '<div><h3>' + h(p.title) + '</h3><small>' + h(p.artist || '') + ' · ' + h(status(p)) + '</small></div></div>' + (p.recipient ? '<p>Gửi <b>' + h(p.recipient) + '</b></p>' : '') + (p.note ? '<p>' + h(p.note) + '</p>' : '') + (p.mood ? '<span class="chip">' + h(p.mood) + '</span>' : '') + (compact ? '' : '<div class="actions">' + (approved ? emojis.map(e => btn('react', e + ' ' + (p.reactions[e] || 0), p.id + '|' + e, p.myReactions.includes(e) ? 'chosen' : '')).join('') + btn('react', '▲ ' + (p.reactions.vote || 0), p.id + '|vote', p.myReactions.includes('vote') ? 'chosen' : '') + btn('comment', 'Bình luận', p.id) : '') + (p.mine && p.status === 'pending' ? btn('edit', 'Sửa', p.id) + btn('cancel', 'Hủy', p.id) : '') + '</div>' + p.comments.map(c => '<div class="line ' + (c.parent ? 'reply' : '') + '"><b>' + h(c.sender) + '</b> ' + (c.parent ? '↳ #' + c.parent + ' ' : '') + h(c.body) + ' <small>#' + c.id + ' ' + (c.approved ? '' : 'Chờ duyệt') + '</small> ' + (c.approved ? btn('comment', 'Trả lời', p.id + '|' + c.id) : '') + '</div>').join('')) + '</article>';
}
const pager = () => '<div class="actions">' + (pg ? btn('prev', '← Trước') : '') + ((filter === 'messages' ? state.messages?.length : state.feed.length) === 12 ? btn('more', 'Tiếp →') : '') + '</div>';
function feed() { return '<div class="between"><h2>Bảng tin âm nhạc</h2><select id="filter" aria-label="Lọc bảng tin" style="width:auto">' + Object.entries(filters).map(([k, v]) => opt(k, v, k === filter)).join('') + '</select></div>' + state.feed.map(p => card(p)).join('') + (state.feed.length ? '' : empty('Chưa có bài đăng trong mục này.')) + pager(); }
function queue(full) { let rows = state.queue.slice(); if (full && sort === 'votes')
    rows.sort((a, b) => (b.reactions.vote || 0) - (a.reactions.vote || 0)); return (full ? '<label>Sắp xếp<select id="sort">' + opt('time', 'Thứ tự DJ', sort === 'time') + opt('votes', 'Lượt bình chọn', sort === 'votes') + opt('new', 'Thời gian order', sort === 'new') + '</select></label>' : '') + (full && sort === 'new' ? rows.sort((a, b) => a.id - b.id) : rows).slice(0, full ? 200 : 4).map((p, i) => '<div class="line song" draggable="' + (state.admin || state.dj) + '" data-drag="' + p.id + '"><b>' + String(i + 1).padStart(2, '0') + '</b>' + art(p) + '<div><b>' + h(p.title) + '</b><br><small>' + h(p.artist || p.sender) + ' · ' + h(status(p)) + '</small></div>' + btn('react', '▲ ' + (p.reactions.vote || 0), p.id + '|vote', p.myReactions.includes('vote') ? 'chosen' : '') + ((state.admin || state.dj) && full ? btn('first', 'Lên đầu', p.id) : '') + (state.admin && full ? btn('modify', 'Sửa', p.id) : '') + '</div>').join('') + (rows.length ? '' : empty('Hàng chờ đang trống. Bạn muốn nghe bài gì?')); }
function home() { const s = state, p = s.current, n = s.queue[0]; return '<section class="hero ' + (s.playing ? 'live' : '') + '"><div class="vinyl"></div>' + (p?.video ? '<img class="cover" alt="Ảnh đại diện bài hát" src="https://i.ytimg.com/vi/' + h(p.video) + '/hqdefault.jpg">' : '') + '<small><span class="wave">▂▅▃▇▂</span>　' + (s.playing ? 'RADIO ĐANG PHÁT' : 'RADIO TẠM DỪNG') + '</small><h1>' + h(p?.title || s.settings.name) + '</h1><p>' + h(p ? [p.artist, p.sender ? 'Order bởi ' + p.sender : '', p.recipient ? 'Tặng ' + p.recipient : ''].filter(Boolean).join(' · ') : s.settings.slogan) + '</p>' + (p ? '<p>' + h(p.note) + '</p><progress id="progress" value="0" max="100"></progress><div>' + btn('react', '❤️ ' + (p.reactions['❤️'] || 0), p.id + '|❤️') + '</div>' : '') + '<small>' + (n ? 'Tiếp theo · ' + h(n.title) : 'Chưa có bài tiếp theo') + '</small></section><div class="row" style="margin-top:14px"><span class="chip">' + (s.settings.open ? 'Đang nhận order' : 'Đã đóng order') + '</span><span class="chip">' + s.queueCount + ' bài chờ</span></div><div class="grid"><div>' + box('Cảm xúc hôm nay', '<div class="chips">' + moods.map(x => btn('mood', x + ' · ' + (s.moods[x] || 0), x, s.myMood === x ? 'chosen' : '')).join('') + '</div>') + feed() + '</div><div>' + box('Sắp lên sóng', queue(false)) + ((has('friday') && new Date(s.day + 'T12:00:00Z').getUTCDay() === 5) ? box('Music Friday', h(s.settings.theme)) : '') + box('Gửi đến đồng nghiệp', '<div class="actions">' + ['birthday', 'deal', 'confession'].filter(has).map(k => btn('special', features[k], k)).join('') + '</div>') + (has('question') ? box('Câu hỏi hôm nay', '<p>' + h(s.settings.question) + '</p>' + btn('answer', s.myAnswer ? 'Sửa câu trả lời' : 'Trả lời') + (s.myAnswer ? '<p>' + h(s.myAnswer) + '</p>' : '')) : '') + '</div></div>'; }
function profile() { return box('Cá nhân', '<p>' + h(nick || 'Bạn chưa đặt biệt danh') + ' · ' + remaining() + '</p><small>Mã thành viên để nhận quyền DJ</small><p>' + h(state.uid) + '</p><div class="actions">' + btn('nickname', 'Đổi biệt danh') + btn('mode', 'Sáng / tối') + ((state.admin || state.dj) ? btn('studio', 'Vào DJ Studio') : btn('login', 'Đăng nhập quản trị')) + (state.admin ? btn('logout', 'Đăng xuất') : '') + '</div>') + '<div class="between"><h2>Nhạc của bạn</h2><div>' + btn('personal', 'Đã order và lời nhắn', 'mine') + btn('personal', 'Đã thích', 'liked') + btn('personal', 'Bình luận đã gửi', 'messages') + '</div></div>' + (filter === 'messages' ? (state.messages || []).map(m => box(m.title, '<p>' + h(m.body) + '</p><small>' + (m.approved ? 'Đã đăng' : 'Chờ duyệt') + '</small>')).join('') : state.feed.map(p => card(p)).join('')) + pager(); }
function ranking() { const names = { today: 'Yêu thích hôm nay', week: 'Yêu thích 7 ngày', orders: 'Bài được order nhiều', member: 'Thành viên chia sẻ tích cực', social: 'Thành viên được tương tác nhiều' }; return '<h1>Top Music</h1>' + Object.entries(names).map(([k, label]) => box(label, (state.top?.[k] || []).map((r, i) => '<div class="between line"><b>' + String(i + 1).padStart(2, '0') + '　' + h(r.label) + '</b><span>' + r.n + '</span></div>').join('') || empty('Chưa có dữ liệu xếp hạng.'))).join(''); }
function render() { clock(); nav(); const s = state; $('#brand').textContent = s.settings.name; document.title = s.settings.name + ' · Trạm âm nhạc'; const logo = $('.brand b'); if (s.settings.logo && /^https:\/\//.test(s.settings.logo))
    logo.innerHTML = '<img alt="" src="' + h(s.settings.logo) + '">';
else
    logo.textContent = '♫'; $('#notice').textContent = s.settings.announcement || ''; const r = route(); page.innerHTML = r === 'home' ? home() : r === 'queue' ? box('Hàng chờ phát nhạc', queue(true)) : r === 'top' && has('top') ? ranking() : r === 'me' ? profile() : r === 'studio' && (s.admin || s.dj) ? studioPage() : r === 'order' ? box('Order nhạc', '<p>' + remaining() + ' · ' + (s.settings.open ? 'Trạm đang nhận order.' : 'Đã đóng order.') + '</p>' + btn('order', '＋ Gửi yêu cầu bài hát', '', 'primary')) : home(); $('#deck').hidden = !(s.admin && (r === 'studio' || player.active())); progress(); }
function progress() { const el = $('#progress'); if (el && state.duration) {
    el.max = state.duration;
    el.value = Math.min(state.duration, state.pos + (state.playing ? Math.max(0, (Date.now() - Date.parse(state.synced)) / 1000) : 0));
} }
setInterval(progress, 1000);
function order(p = {}, kind = 'song', adminOp = '') {
    if (!state)
        return toast('Vui lòng vào trạm trước.');
    if (!adminOp && !state.settings.open)
        return toast('Trạm đang đóng order.');
    const conf = kind === 'confession';
    open('<h2>' + h(adminOp ? 'Biên tập bài hát' : features[kind] || 'Order nhạc') + '</h2><form id="orderform" data-kind="' + kind + '" data-id="' + (p.id || '') + '" data-admin="' + adminOp + '">' + (!adminOp && !conf ? field('sender', 'Tên hoặc biệt danh', p.sender === 'Ẩn danh' ? nick : p.sender || nick, 'maxlength="60"') + flag('anonymous', 'Gửi ẩn danh', p.sender === 'Ẩn danh') : '') + (!conf ? field('link', 'Đường dẫn YouTube', p.video ? 'https://youtu.be/' + p.video : '', 'type="url" placeholder="Dán link YouTube"') : '') + field('title', conf ? 'Tiêu đề lời nhắn' : 'Tên bài hát', p.title, 'required maxlength="160"') + (!conf ? '<div class="row"><a class="btn" id="searchyt" href="https://www.youtube.com/results?search_query=nhac" target="_blank" rel="noopener">Tìm trên YouTube ↗</a></div><div id="preview"></div>' + field('artist', 'Ca sĩ (tùy chọn)', p.artist, 'maxlength="100"') : '') + (!conf ? '<details ' + (p.id || ['deal', 'birthday'].includes(kind) ? 'open' : '') + '><summary>Gửi tặng, lời nhắn và cảm xúc</summary>' : '') + field('recipient', 'Gửi tặng ai?', p.recipient, 'maxlength="80"') + '<label>Lời nhắn<textarea name="note" maxlength="600" ' + (conf ? 'required' : '') + '>' + h(p.note) + '</textarea></label>' + (!adminOp ? '<label>Cảm xúc<select name="mood">' + opt('', 'Chọn cảm xúc') + moods.map(v => opt(v, v, v === (p.mood || state.myMood))).join('') + '</select></label><small>' + remaining() + '</small>' : '') + (!conf ? '</details>' : '') + '<p id="duplicate"></p><button class="primary">' + (p.id ? 'Lưu thay đổi' : conf ? 'Gửi lời nhắn' : 'Gửi order') + '</button></form>');
    const f = $('#orderform');
    if (conf)
        return;
    let seq = 0;
    function preview() { const id = videoId(f.link.value), title = f.title.value.trim(); $('#searchyt').href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(title || 'nhạc'); $('#preview').innerHTML = id ? art({ video: id }) + ' ' + h(title || 'Đang lấy thông tin…') : h(title); $('#duplicate').textContent = state.queue.some(x => x.id !== p.id && (id && x.video === id || title && x.title.toLowerCase() === title.toLowerCase())) ? 'Bài này đã có trong hàng chờ.' : ''; }
    f.title.oninput = preview;
    f.link.oninput = async () => { const n = ++seq; preview(); const id = videoId(f.link.value); if (!id)
        return; try {
        const res = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://youtu.be/' + id));
        const data = await res.json();
        if (n !== seq)
            return;
        if (!f.title.value)
            f.title.value = data.title || '';
        if (!f.artist.value)
            f.artist.value = data.author_name || '';
    }
    catch { } if (n === seq)
        preview(); };
    preview();
}
function studioPage() {
    const s = state;
    const tools = '<div class="actions">' + btn('votes', 'Ưu tiên lượt bình chọn') + (has('lucky') ? btn('shuffle', '✦ Quay Lucky Song') : '') + '</div>';
    if (!s.admin)
        return box('DJ trong ngày', tools + queue(true));
    const a = s.activity || [], cut = Date.parse(s.day) - 86400000 * (chartDays - 1), days = a.filter(r => Date.parse(r.day) >= cut), max = Math.max(1, ...days.map(r => r.n));
    return '<h1>DJ Studio</h1><div class="stats">' + Object.entries({ orders: 'Order hôm nay', pending: 'Chờ duyệt', played: 'Đã phát hôm nay', reactions: 'Tương tác hôm nay' }).concat([['queue', 'Đang chờ']]).map(([k, l]) => '<div><strong>' + (k === 'queue' ? s.queueCount : s.stats[k]) + '</strong>' + l + '</div>').join('') + '</div><div class="actions">' + btn('settings', 'Cài đặt trạm') + btn('add', '＋ Thêm bài') + btn('export', 'Tải lịch sử CSV') + btn('qr', 'Mã QR vào trạm') + btn('deck', 'Đi tới trình phát') + '</div>' + box('Hoạt động của trạm', '<div class="actions">' + [1, 7, 30].map(n => btn('chart', n + ' ngày', n, n === chartDays ? 'chosen' : '')).join('') + '</div>' + days.map(r => '<div>' + h(r.day) + '　<span class="meter" style="width:' + Math.round(r.n / max * 45) + '%"></span>　' + r.n + '</div>').join('') + '<p>' + Object.entries(s.moods).map(([k, n]) => h(k) + ' (' + n + ')').join(' · ') + '</p>') + box('Quản lý hàng chờ', tools + queue(true)) + box('Quản lý bài hát', '<div class="actions">' + btn('list', 'Chờ duyệt', 'review') + btn('list', 'Lịch sử phát', 'history') + btn('list', 'Tất cả bài', 'all') + (!['all', 'history'].includes(filter) && s.feed.length ? btn('approvepage', 'Duyệt các bài trên trang') : '') + '</div>' + s.feed.map(p => card(p, true) + '<div class="actions">' + (p.status === 'pending' ? btn('approve', 'Duyệt', p.id) + btn('reject', 'Từ chối', p.id) : '') + (p.status === 'ready' ? btn('reject', 'Từ chối', p.id) : '') + btn('modify', 'Sửa', p.id) + btn('delete', 'Xóa', p.id) + btn('block', 'Chặn phiên gửi', p.id) + '</div>').join('') + pager()) + box('Kiểm duyệt bình luận', (s.pendingComments || []).map(c => '<p>' + h(c.sender) + ' · ' + h(c.body) + '</p>' + btn('moderate', 'Duyệt', c.id + '|1') + btn('moderate', 'Bỏ', c.id + '|0')).join('') || empty('Đã xử lý hết bình luận.')) + (has('question') ? box('Trả lời câu hỏi hôm nay', (s.answers || []).map(x => '<p>' + h(x) + '</p>').join('') || empty('Chưa có phản hồi.')) : '');
}
function settings() {
    const s = state.settings;
    const area = (k, label, v) => '<label>' + label + '<textarea name="' + k + '">' + h(v) + '</textarea></label>';
    open('<h2>Cài đặt trạm</h2><form id="config">' + field('name', 'Tên website', s.name, 'required maxlength="48"') + field('slogan', 'Slogan', s.slogan, 'required maxlength="120"') + field('logo', 'Đường dẫn logo HTTPS', s.logo, 'type="url"') + area('announcement', 'Thông báo trang chủ', s.announcement) + field('limit', 'Số lượt mỗi ngày (0 = tắt giới hạn)', s.limit, 'required type="number" min="0" max="999"') + flag('requireOfficeCode', 'Yêu cầu mã truy cập văn phòng', s.requireOfficeCode !== false) + '<small>Khi tắt, bất kỳ ai có link hoặc mã QR đều có thể vào trạm và gửi order.</small>' + Object.entries({ open: 'Nhận order', autoapprove: 'Tự duyệt bài hát và bình luận', autodj: 'Auto DJ', repeat: 'Lặp lại bài hiện tại', schedule: 'Dùng lịch phát tự động' }).map(([k, l]) => flag(k, l, s[k])).join('') + area('playlist', 'Playlist mặc định · mỗi dòng một link YouTube', s.playlist.map(v => 'https://youtu.be/' + v).join('\n')) + field('days', 'Ngày phát (thứ Hai = 1, Chủ nhật = 7)', s.days.join(',')) + area('slots', 'Khung giờ chung · mỗi dòng: 08:00 09:00 Tên chương trình', s.slots.map(v => v.join(' ')).join('\n')) + area('weekly', 'Lịch riêng · mỗi dòng: 1 08:00 09:00 Tên chương trình', Object.entries(s.weekly || {}).flatMap(([d, slots]) => slots.map(v => [d, ...v].join(' '))).join('\n')) + area('holidays', 'Ngày nghỉ · mỗi dòng YYYY-MM-DD', s.holidays.join('\n')) + field('theme', 'Chủ đề thứ Sáu', s.theme) + field('question', 'Câu hỏi hôm nay', s.question) + Object.entries(features).map(([k, l]) => flag(k, l, has(k))).join('') + '<button class="primary">Lưu cấu hình</button></form>' + (has('dj') ? '<hr><form id="delegate">' + field('uid', 'Mã thành viên nhận quyền DJ hôm nay', '', 'required') + '<button>Trao quyền</button></form>' : ''));
}
function modalForm(id, title, body, label) { open('<h2>' + h(title) + '</h2><form id="' + id + '">' + body + '<button class="primary">' + h(label) + '</button><p data-error role="alert"></p></form>'); }
function find(id) { return [state.current, ...state.feed, ...state.queue].find(p => p?.id === Number(id)); }
function download(name, type, content) { const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
async function click(a, id) {
    if (a === 'retry')
        return start();
    if (a === 'login')
        return modalForm('login', 'Đăng nhập DJ Studio', field('email', 'Email quản trị', '', 'type="email" autocomplete="username" required') + field('password', 'Mật khẩu', '', 'type="password" autocomplete="current-password" required'), 'Đăng nhập');
    if (!state)
        return;
    const [key, extra] = id.split('|');
    const p = find(key);
    if (['order', 'edit', 'special', 'modify', 'add'].includes(a))
        return order(['edit', 'modify'].includes(a) ? p : {}, a === 'special' ? id : p?.kind || 'song', ['modify', 'add'].includes(a) ? a : '');
    if (a === 'mode')
        return $('#mode').click();
    if (a === 'studio') {
        location.hash = 'studio';
        return;
    }
    if (a === 'deck') {
        return $('#deck').scrollIntoView({ behavior: 'smooth' });
    }
    if (a === 'logout') {
        if (player.active())
            await player.stop();
        await api('logout');
        liveStop?.();
        location.hash = 'home';
        return start();
    }
    if (a === 'chart') {
        chartDays = +id;
        return render();
    }
    if (a === 'settings')
        return settings();
    if (a === 'qr') {
        const url = location.origin + '/';
        const data = qr(url);
        return open('<h2>Mã QR vào trạm</h2><img alt="QR vào Guru Vibes" style="width:min(100%,260px)" src="' + data + '"><p>' + h(url) + '</p><a class="btn" download="guru-vibes-qr.png" href="' + data + '">Tải mã QR</a>');
    }
    if (a === 'export') {
        const rows = [];
        let after = 0;
        for (;;) {
            const part = await studio('export', { after });
            rows.push(...part);
            if (part.length < 300)
                break;
            after = part.at(-1).id;
        }
        download('guru-vibes-orders.csv', 'text/csv;charset=utf-8', csv(rows));
        return toast('Đã xuất ' + rows.length + ' order.');
    }
    if (['personal', 'list'].includes(a)) {
        filter = id;
        pg = 0;
        return refresh();
    }
    if (a === 'more' || a === 'prev') {
        pg = Math.max(0, pg + (a === 'more' ? 1 : -1));
        return refresh();
    }
    if (a === 'nickname')
        return modalForm('nickname', 'Biệt danh của bạn', field('nick', 'Tên hiển thị', nick, 'required maxlength="60"'), 'Lưu biệt danh');
    if (a === 'answer' || a === 'comment')
        return modalForm(a, a === 'answer' ? state.settings.question : 'Gửi bình luận', '<input type="hidden" name="id" value="' + h(id) + '">' + (a === 'comment' ? field('sender', 'Tên hiển thị', nick, 'maxlength="60"') : '') + '<label>Nội dung<textarea name="body" maxlength="600" required>' + h(a === 'answer' ? state.myAnswer : '') + '</textarea></label>', 'Gửi');
    if (a === 'react')
        await action(a, { id: +key, emoji: extra, on: !p.myReactions.includes(extra) });
    else if (a === 'mood')
        await action(a, { mood: id });
    else if (a === 'cancel') {
        if (!confirm('Hủy yêu cầu bài hát này?'))
            return;
        await action(a, { id: +id });
    }
    else if (['first', 'votes', 'shuffle', 'reject', 'delete', 'block', 'approve', 'approvepage', 'moderate'].includes(a)) {
        if (['delete', 'block', 'approvepage'].includes(a) && !confirm('Xác nhận ' + ({ delete: 'xóa bài hát?', block: 'chặn phiên gửi này?', approvepage: 'duyệt tất cả bài trên trang?' })[a]))
            return;
        await studio(a === 'approvepage' ? 'approve' : a, a === 'approvepage' ? { ids: state.feed.filter(p => p.status === 'pending').map(p => p.id) } : a === 'approve' ? { ids: [+id] } : a === 'moderate' ? { id: +key, approve: extra === '1' } : { ...(key ? { id: +key } : {}) });
        if (a === 'shuffle')
            celebrate('♫');
    }
    await refresh();
}
function celebrate(symbol = '🎉') { if (matchMedia('(prefers-reduced-motion: reduce)').matches)
    return; for (let n = 0; n < 18; n++) {
    const el = document.createElement('span');
    el.className = 'spark';
    el.textContent = symbol;
    el.style.left = Math.random() * 100 + 'vw';
    el.style.animationDelay = Math.random() * .35 + 's';
    document.body.append(el);
    setTimeout(() => el.remove(), 2200);
} }
function configData(f) {
    const data = Object.fromEntries(new FormData(f));
    const lines = k => data[k].split('\n').map(x => x.trim()).filter(Boolean);
    const times = s => { const m = s.match(/^([01]\d:[0-5]\d|2[0-3]:[0-5]\d)\s+([01]\d:[0-5]\d|2[0-3]:[0-5]\d)\s+(.+)$/); if (!m || m[1] >= m[2])
        throw Error('Kiểm tra giờ bắt đầu, giờ kết thúc và tên chương trình.'); return m.slice(1); };
    const result = {};
    for (const k of ['name', 'slogan', 'logo', 'announcement', 'theme', 'question'])
        result[k] = data[k].trim();
    if (result.logo && !result.logo.startsWith('https://'))
        throw Error('Logo cần dùng HTTPS.');
    result.limit = Number(data.limit);
    for (const k of ['requireOfficeCode', 'open', 'autoapprove', 'autodj', 'repeat', 'schedule'])
        result[k] = f.elements[k].checked;
    result.playlist = lines('playlist').map(s => { const v = videoId(s); if (!v)
        throw Error('Playlist có đường dẫn YouTube chưa hợp lệ.'); return v; });
    result.days = data.days.split(',').filter(x => x.trim()).map(Number);
    if (result.days.some(n => !Number.isInteger(n) || n < 1 || n > 7))
        throw Error('Ngày trong tuần từ 1 đến 7.');
    result.slots = lines('slots').map(times);
    result.weekly = {};
    for (const l of lines('weekly')) {
        const m = l.match(/^([1-7])\s+(.+)$/);
        if (!m)
            throw Error('Kiểm tra lịch riêng theo ngày.');
        (result.weekly[m[1]] ??= []).push(times(m[2]));
    }
    result.holidays = lines('holidays');
    if (result.holidays.some(x => !/^\d{4}-\d{2}-\d{2}$/.test(x)))
        throw Error('Ngày nghỉ dùng dạng YYYY-MM-DD.');
    result.features = Object.keys(features).filter(k => f.elements[k].checked);
    return result;
}
async function submit(f) {
    const formId = f.getAttribute('id'), d = Object.fromEntries(new FormData(f));
    if (formId === 'join')
        return start(d.code);
    if (formId === 'login') {
        await api('login', d);
        if (!await api('join_station'))
            throw Error('Tài khoản chưa được cấp quyền.');
        dialog.close();
        location.hash = 'studio';
        return start();
    }
    if (formId === 'nickname') {
        localStorage.gvNick = nick = d.nick.trim();
    }
    if (formId === 'orderform') {
        const video = videoId(d.link || '');
        if (d.link && !video)
            throw Error('Link YouTube chưa hợp lệ.');
        const kind = f.dataset.kind, op = f.dataset.admin;
        const sender = d.anonymous || kind === 'confession' ? 'Ẩn danh' : d.sender?.trim() || 'Ẩn danh';
        if (d.sender && !d.anonymous)
            localStorage.gvNick = nick = d.sender.trim();
        const payload = { ...d, title: d.title.trim(), video, sender, kind, ...(f.dataset.id ? { id: +f.dataset.id } : {}) };
        if (op)
            await studio(op, payload);
        else
            await action(f.dataset.id ? 'edit' : 'order', payload);
        if (kind === 'deal')
            celebrate();
        toast(f.dataset.id ? 'Đã lưu thay đổi.' : 'Đã gửi đến trạm. Xem trạng thái ở mục Cá nhân.');
    }
    if (formId === 'config') {
        await studio('settings', configData(f));
        toast('Đã lưu cấu hình.');
    }
    if (formId === 'delegate') {
        await studio('delegate', { uid: d.uid.trim() });
        toast('Đã trao quyền DJ cho hôm nay.');
    }
    if (formId === 'answer')
        await action('answer', { body: d.body });
    if (formId === 'comment') {
        const [id, parent] = d.id.split('|');
        await action('comment', { id: +id, parent: parent ? +parent : null, body: d.body, sender: d.sender });
        toast('Đã gửi bình luận.');
    }
    dialog.close();
    await refresh();
}
document.addEventListener('submit', async (e) => { const f = e.target; if (f.method === 'dialog')
    return; e.preventDefault(); const button = f.querySelector('button:not([type=button])'); if (button?.disabled)
    return; if (button)
    button.disabled = true; try {
    await submit(f);
}
catch (err) {
    let el = f.querySelector('[data-error]');
    if (!el) {
        el = document.createElement('p');
        el.dataset.error = '';
        f.append(el);
    }
    el.textContent = err.message;
    toast(err.message);
}
finally {
    if (button)
        button.disabled = false;
} });
document.addEventListener('click', async (e) => { const b = e.target.closest('[data-a]'); if (!b)
    return; b.disabled = true; try {
    await click(b.dataset.a, b.dataset.id || '');
}
catch (err) {
    toast(err.message);
}
finally {
    b.disabled = false;
} });
document.addEventListener('change', e => { if (e.target.id === 'filter') {
    filter = e.target.value;
    pg = 0;
    later();
} if (e.target.id === 'sort') {
    sort = e.target.value;
    render();
} });
let dragging;
document.addEventListener('dragstart', e => { dragging = e.target.closest('[data-drag]')?.dataset.drag; });
document.addEventListener('dragover', e => { if (dragging)
    e.preventDefault(); });
document.addEventListener('drop', async (e) => { const before = e.target.closest('[data-drag]')?.dataset.drag; if (!dragging || !before || dragging === before)
    return; e.preventDefault(); try {
    await studio('move', { id: +dragging, before: +before });
    await refresh();
}
catch (err) {
    toast(err.message);
}
finally {
    dragging = null;
} });
$('#quick').onclick = () => order();
window.addEventListener('hashchange', () => { pg = 0; filter = 'latest'; if (state) {
    later();
    if (route() === 'order')
        order();
} window.scrollTo(0, 0); });
window.addEventListener('offline', () => $('#notice').textContent = 'Mất kết nối. Dữ liệu sẽ được tải lại khi có mạng.');
window.addEventListener('online', () => state ? later() : start());
document.addEventListener('visibilitychange', () => { if (!document.hidden && state)
    later(); });
setInterval(() => { if (state && (!document.hidden || player.active()))
    later(); }, 60000);
$('#notice').textContent = 'Đang kết nối với trạm…';
start();
