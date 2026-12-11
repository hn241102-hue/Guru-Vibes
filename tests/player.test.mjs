import test from 'node:test';
import assert from 'node:assert/strict';
import { makePlayer } from '../src/player.js';
test('Trình phát chỉ khởi tạo theo lệnh DJ, xử lý kết thúc, lỗi, dừng phiên', async () => {
    const listeners = {}, controls = { innerHTML: '' }, calls = [], loaded = [];
    let events, playerState = 2;
    const songs = [{ id: 1, video: 'aaaaaaaaaaa' }, { id: 2, video: 'bbbbbbbbbbb' }, { id: 3, video: 'ccccccccccc' }];
    const state = { admin: true, settings: { schedule: false, autodj: true }, queue: songs.slice(), current: null };
    globalThis.document = { querySelector: () => controls, addEventListener: (type, fn) => listeners[type] = fn };
    const mock = { getPlayerState: () => playerState, getDuration: () => 100, getCurrentTime: () => 10, getVolume: () => 60, setVolume() { }, loadVideoById: ({ videoId }) => loaded.push(videoId), destroy() { }, pauseVideo() { playerState = 2; }, playVideo() { playerState = 1; }, stopVideo() { } };
    globalThis.location = { origin: 'https://station.test' };
    globalThis.window = { YT: { Player: class {
                constructor(id, opts) { events = opts.events; return mock; }
            } } };
    const wait = () => new Promise(resolve => setImmediate(resolve));
    const controller = makePlayer({ get: () => state, refresh: async () => controller.observe(state), later() { }, toast() { }, studio: async (op, d) => { calls.push([op, d]); if (['next', 'finish', 'error'].includes(op))
            state.current = state.queue.shift() || null; return true; } });
    const click = async (op) => { listeners.click({ target: { closest: () => ({ dataset: { player: op } }) } }); await wait(); };
    controller.observe(state);
    assert.equal(events, undefined);
    await click('start');
    await events.onReady();
    assert.deepEqual(loaded, ['aaaaaaaaaaa']);
    events.onStateChange({ data: 0 });
    await wait();
    assert.deepEqual(loaded, ['aaaaaaaaaaa', 'bbbbbbbbbbb']);
    events.onError();
    await wait();
    assert.deepEqual(loaded, ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']);
    await click('pause');
    assert(calls.some(([op, d]) => op === 'sync' && !d.playing));
    await controller.stop();
    assert(!controller.active());
    assert(calls.some(([op]) => op === 'release'));
    delete globalThis.window;
    delete globalThis.document;
});
