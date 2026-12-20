// 서버와의 WebSocket 연결
export class Net {
  constructor(onMessage, onClose) {
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.ws = null;
    this.ping = 0;
    this.timer = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws`);
      this.ws = ws;
      let opened = false;
      ws.onopen = () => {
        opened = true;
        this.timer = setInterval(() => this.send({ t: 'ping', ts: performance.now() }), 2000);
        resolve();
      };
      ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.t === 'pong') {
          this.ping = Math.round(performance.now() - msg.ts);
          return;
        }
        this.onMessage(msg);
      };
      ws.onclose = () => {
        clearInterval(this.timer);
        if (this.ws !== ws) return;
        this.ws = null;
        if (opened) this.onClose();
        else reject(new Error('연결 실패'));
      };
      ws.onerror = () => {};
    });
  }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  close() {
    const ws = this.ws;
    this.ws = null;
    clearInterval(this.timer);
    if (ws) ws.close();
  }
}
