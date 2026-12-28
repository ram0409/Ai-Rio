import type { WebSocketServer } from 'ws';

declare global {
  var healthmateWss: WebSocketServer | undefined;
}
