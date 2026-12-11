// Supabase Realtime (Phoenix v1 JSON protocol). No post contents in the signal.
export function listen(credentials, refresh) {
    let ws, beat, retry, closed = false, seq = 0, renew;
    async function connect() {
        try {
            const { url, key, token } = await credentials();
            if (closed)
                return;
            ws = new WebSocket(url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(key) + '&vsn=1.0.0');
            const send = (topic, event, payload) => ws.send(JSON.stringify({ topic, event, payload, ref: String(++seq) }));
            ws.onopen = () => { send('realtime:guru', 'phx_join', { config: { broadcast: { self: false }, presence: { key: '' }, postgres_changes: [{ event: 'UPDATE', schema: 'public', table: 'guru_signal' }] }, access_token: token }); beat = setInterval(() => send('phoenix', 'heartbeat', {}), 25000); renew = setTimeout(() => ws.close(), 40 * 60000); };
            ws.onmessage = e => { const m = JSON.parse(e.data); if (m.event === 'postgres_changes' || (m.event === 'phx_reply' && m.payload?.response?.postgres_changes))
                refresh(); };
            ws.onclose = () => { clearInterval(beat); clearTimeout(renew); if (!closed)
                retry = setTimeout(connect, 10000); };
        }
        catch {
            if (!closed)
                retry = setTimeout(connect, 15000);
        }
    }
    connect();
    return () => { closed = true; clearInterval(beat); clearTimeout(renew); clearTimeout(retry); ws?.close(); };
}
