import { Injectable } from "@nestjs/common";
import { EventEmitter } from "node:events";

export interface ShipmentChanged {
  orderId: string;
  orderNumber: string;
}

/**
 * In-process bus: CourierService emits after a committed change, RealtimeGateway pushes it to sockets.
 * The live stack runs one API instance; with several, put the socket.io Redis adapter in front of this.
 */
@Injectable()
export class CourierEvents {
  private readonly bus = new EventEmitter();

  constructor() {
    this.bus.setMaxListeners(20);
  }

  emitChanged(e: ShipmentChanged): void {
    this.bus.emit("changed", e);
  }

  onChanged(fn: (e: ShipmentChanged) => void): () => void {
    this.bus.on("changed", fn);
    return () => this.bus.off("changed", fn);
  }
}
