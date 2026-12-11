import test from 'node:test';
import assert from 'node:assert/strict';
import { videoId, csv, esc, vnDate } from '../src/shared.js';
test('Link YouTube watch, Shorts, rút gọn', () => { for (const s of ['https://youtu.be/dQw4w9WgXcQ?t=30', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://m.youtube.com/shorts/dQw4w9WgXcQ'])
    assert.equal(videoId(s), 'dQw4w9WgXcQ'); });
test('Loại host giả, URL có tài khoản, ID sai', () => { for (const s of ['https://youtube.com.example/watch?v=dQw4w9WgXcQ', 'https://youtu.be/abc', 'https://user@youtu.be/dQw4w9WgXcQ', 'javascript:alert(1)'])
    assert.equal(videoId(s), ''); });
test('CSV và HTML xử lý nội dung đặc biệt', () => { assert.match(csv([{ x: '=SUM(1)' }]), /"'=SUM/); assert.equal(esc('<img>'), '&lt;img&gt;'); });
test('Đổi ngày đúng 00:00 Việt Nam', () => { assert.equal(vnDate(new Date('2026-12-11T16:59:59Z')), '2026-12-11'); assert.equal(vnDate(new Date('2026-12-11T17:00:00Z')), '2026-12-12'); });
