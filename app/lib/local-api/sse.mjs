// lib/local-api/sse.mjs - Passthrough SSE dari upstream ke klien.
//
// Penting: header content-length dan transfer-encoding dari upstream HARUS
// dibuang, kalau tidak chunked bentrok -> respons menggantung (bukti dari proxy
// SSE sebelumnya).
export function sseHeaders() {
  return {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  };
}

export function pipeSse(res, upstream, extraHeaders) {
  const headers = Object.assign(sseHeaders(), extraHeaders || {});
  res.writeHead(upstream.status || 200, headers);
  try {
    const reader = upstream.body.getReader();
    const pump = async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!res.write(Buffer.from(value))) {
          await new Promise((resolve) => res.once('drain', resolve));
        }
      }
      res.end();
    };
    pump().catch(() => { try { res.end(); } catch (e) {} });
  } catch (e) {
    try { res.end(); } catch (e2) {}
  }
}
