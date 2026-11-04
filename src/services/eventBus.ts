import { EventEmitter } from 'events';
import { Response } from 'express';

class TelemetryEventBus extends EventEmitter {
  private sseClients: Set<Response> = new Set();

  constructor() {
    super();
    // Heartbeat ping every 15 seconds
    setInterval(() => {
      this.broadcast('ping', { timestamp: Date.now() });
    }, 15000);
  }

  addClient(res: Response) {
    this.sseClients.add(res);
  }

  removeClient(res: Response) {
    this.sseClients.delete(res);
  }

  getClientCount() {
    return this.sseClients.size;
  }

  broadcast(eventType: string, data: any) {
    const payload = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.write(payload);
      } catch (err) {
        this.sseClients.delete(client);
      }
    }
  }
}

export const eventBus = new TelemetryEventBus();
