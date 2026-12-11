import { esc } from './shared.js';
const device = crypto.randomUUID();
let youtube;
function loadYouTube() {
    if (window.YT?.Player)
        return Promise.resolve(window.YT);
    if (!youtube)
        youtube = new Promise((resolve, reject) => {
            const tag = document.createElement('script');
            tag.src = 'https://www.youtube.com/iframe_api';
            const timer = setTimeout(() => fail(), 15000);
            function fail() { clearTimeout(timer); youtube = null; tag.remove(); reject(Error('Không tải được trình phát YouTube. Hãy thử lại.')); }
            window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); resolve(window.YT); };
            tag.onerror = fail;
            document.head.append(tag);
        });
    return youtube;
}
export function makePlayer({ studio, refresh, later, toast, get }) {
    let active = false, yt, loaded, interval, busy = false, idle = false, manual = false, ready = false, claiming = false, outside = false, previousAuto;
    const call = (op, d = {}) => studio(op, { ...d, device });
    function buttons() {
        const el = document.querySelector('#controls');
        if (!active) {
            el.innerHTML = '<button data-player="start">Bắt đầu phiên phát trên máy này</button>';
            return;
        }
        const p = get()?.current;
        el.innerHTML = '<p>' + esc(p?.title || 'Đang chờ bài') + ' · Tiếp theo: ' + esc(get()?.queue[0]?.title || 'Chưa có') + '</p><div class="actions">' + [['play', 'Phát'], ['pause', 'Tạm dừng'], ['next', 'Chuyển bài'], ['replay', 'Phát lại'], ['stop', 'Kết thúc phiên']].map(([k, v]) => '<button data-player="' + k + '">' + v + '</button>').join('') + (p?.video ? '<a class="btn" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=' + esc(p.video) + '">Mở YouTube ↗</a>' : '') + '</div><label>Âm lượng<input data-volume type="range" min="0" max="100" value="' + (yt?.getVolume?.() ?? 65) + '"></label>';
    }
    function observe(s) { if (!s.admin) {
        if (active)
            end();
        return;
    } if (active && ready && !busy) {
        if (s.current && s.current.id !== loaded) {
            loaded = s.current.id;
            yt.loadVideoById({ videoId: s.current.video, startSeconds: s.pos || 0 });
        }
        else if (!s.current && loaded) {
            loaded = null;
            yt.stopVideo();
        }
    } buttons(); }
    async function sync() { if (!active || busy || !ready)
        return; try {
        await call('sync', { id: loaded || null, pos: loaded ? yt.getCurrentTime() : 0, duration: loaded ? yt.getDuration() : 0, playing: yt.getPlayerState() === 1 });
    }
    catch (e) {
        end();
        toast(e.message);
        later();
    } }
    async function advance(op) { if (!active || busy)
        return; busy = true; try {
        await call(op, { id: get()?.current?.id ?? null });
        await refresh();
        const s = get();
        if (op === 'replay' || (op === 'finish' && s.settings.repeat && s.current?.id === loaded)) {
            yt.seekTo(0, true);
            yt.playVideo();
        }
        else if (!s.current) {
            loaded = null;
            yt.stopVideo();
        }
    }
    finally {
        busy = false;
        observe(get());
    } }
    function permitted(s) { if (!s.settings.schedule)
        return true; const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(' '); const day = new Date(parts[0] + 'T12:00:00Z').getUTCDay() || 7; return s.settings.days.includes(day) && !s.settings.holidays.includes(parts[0]) && (s.settings.weekly?.[day] || s.settings.slots).some(([a, b]) => a <= parts[1] && parts[1] < b); }
    async function tick() {
        if (!active || busy || !ready)
            return;
        const s = get();
        if (!s)
            return;
        if (permitted(s))
            manual = false;
        if (!permitted(s) && !manual) {
            if (yt.getPlayerState() === 1) {
                outside = true;
                yt.pauseVideo();
            }
        }
        else if (outside && !idle && s.settings.autodj) {
            outside = false;
            yt.playVideo();
        }
        await sync();
        if (active && !idle && !s.current && s.settings.autodj && permitted(s))
            await advance('finish');
    }
    function end() { active = false; ready = false; clearInterval(interval); yt?.destroy?.(); if (!document.querySelector('#yt')) {
        const host = document.createElement('div');
        host.id = 'yt';
        document.querySelector('#controls').before(host);
    } yt = null; loaded = null; buttons(); }
    async function command(op) {
        if (op === 'start') {
            if (claiming || active)
                return;
            claiming = true;
            try {
                const YT = await loadYouTube();
                await call('claim');
                active = true;
                idle = false;
                manual = false;
                previousAuto = get().settings.autodj;
                await refresh();
                yt = new YT.Player('yt', { height: 260, width: 462, playerVars: { playsinline: 1, origin: location.origin }, events: {
                        onReady: async () => { try {
                            ready = true;
                            yt.setVolume(65);
                            observe(get());
                            if (!get().current && permitted(get()))
                                await advance('next');
                            interval = setInterval(() => tick().catch(e => toast(e.message)), 14000);
                        }
                        catch (e) {
                            end();
                            toast(e.message);
                        } },
                        onStateChange: e => { if (!active || !ready)
                            return; if (e.data === 1 && !manual && !permitted(get())) {
                            outside = true;
                            yt.pauseVideo();
                            return;
                        } if (e.data === 0 && loaded) {
                            advance('finish').catch(e => toast(e.message));
                        }
                        else if ([1, 2].includes(e.data)) {
                            sync().then(later);
                        } },
                        onError: () => { toast('Video không khả dụng hoặc không cho nhúng. Trạm đã ghi nhận lỗi.'); advance('error').catch(e => toast(e.message)); },
                        onAutoplayBlocked: () => toast('Trình duyệt yêu cầu nhấn Phát trong khung YouTube.')
                    } });
            }
            catch (e) {
                if (active)
                    end();
                throw e;
            }
            finally {
                claiming = false;
            }
            return;
        }
        if (!active || !ready)
            throw Error('Hãy bắt đầu phiên phát.');
        if (op === 'stop') {
            yt.pauseVideo();
            await sync();
            try {
                await call('release');
            }
            finally {
                end();
                await refresh();
            }
        }
        if (op === 'pause') {
            idle = true;
            yt.pauseVideo();
            await sync();
        }
        if (op === 'play') {
            manual = !permitted(get());
            idle = false;
            if (!get().current)
                await advance('next');
            else
                yt.playVideo();
        }
        if (op === 'next') {
            idle = false;
            manual = !permitted(get());
            await advance('next');
        }
        if (op === 'replay')
            await advance('replay');
    }
    document.addEventListener('click', e => { const b = e.target.closest('[data-player]'); if (b)
        command(b.dataset.player).catch(e => toast(e.message)); });
    document.addEventListener('input', e => { if (e.target.matches('[data-volume]'))
        yt?.setVolume(+e.target.value); });
    return { observe(s) { if (active && previousAuto !== s.settings.autodj) {
            previousAuto = s.settings.autodj;
            if (s.settings.autodj)
                idle = false;
        } observe(s); }, active: () => active, stop: () => command('stop') };
}
