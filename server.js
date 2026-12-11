// 술렁술렁 파티 — 같은 와이파이(또는 폰 핫스팟)에서 "온라인 모드"를 쓰기 위한 초간단 서버. 설치할 것 없음.
// 실행:  node server.js      → 화면에 나오는 주소를 각자 폰 브라우저에 입력
// 포트 변경:  PORT=3000 node server.js
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = +process.env.PORT || 8080;
const clients = new Map(); // id -> { res, p }  (p = 그 기기가 올려 둔 상태판)
let pending = false;

// 누군가의 상태가 바뀌면 전원에게 전체 목록을 다시 보낸다
function broadcast() {
  if (pending) return;
  pending = true;
  setImmediate(() => {
    pending = false;
    const msg = 'data: ' + JSON.stringify([...clients].map(([id, c]) => ({ id, p: c.p }))) + '\n\n';
    for (const c of clients.values()) c.res.write(msg);
  });
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const id = (u.searchParams.get('id') || '').slice(0, 24);
  const okId = /^[a-z0-9]{4,24}$/.test(id);

  if (u.pathname === '/api/hello') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end('{"sul":1}');
  }
  if (u.pathname === '/api/stream' && okId) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Connection': 'keep-alive' });
    res.write('retry: 1500\n\n');
    const old = clients.get(id);
    if (old) old.res.end();
    const c = { res, p: old ? old.p : {} };
    clients.set(id, c);
    broadcast();
    req.on('close', () => { if (clients.get(id) === c) { clients.delete(id); broadcast(); } });
    return;
  }
  if (u.pathname === '/api/presence' && req.method === 'POST' && okId) {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 16384) req.destroy(); });
    req.on('end', () => {
      const c = clients.get(id);
      try { const p = JSON.parse(body); if (c && p && typeof p === 'object' && !Array.isArray(p)) { c.p = p; broadcast(); } } catch (e) {}
      res.writeHead(204); res.end();
    });
    return;
  }
  if (u.pathname === '/' || u.pathname === '/index.html') {
    return fs.readFile(path.join(__dirname, 'index.html'), (e, d) => {
      if (e) { res.writeHead(500); return res.end('index.html 을 server.js 와 같은 폴더에 두세요'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(d);
    });
  }
  res.writeHead(404); res.end();
}).listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
  console.log('\n🍻 술렁술렁 파티 서버 실행 중\n');
  console.log('  이 컴퓨터에서:   http://localhost:' + PORT);
  ips.forEach(ip => console.log('  폰에서 접속:     http://' + ip + ':' + PORT));
  console.log('\n같은 와이파이(또는 폰 핫스팟)에 연결된 기기에서 위 주소를 열고 "온라인 모드"로 들어가세요.');
  console.log('접속이 안 되면 Windows 방화벽에서 Node.js 허용 여부를 확인하세요. 종료: Ctrl+C\n');
});

setInterval(() => { for (const c of clients.values()) c.res.write(': ping\n\n'); }, 15000);
