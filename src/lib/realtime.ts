import { EventEmitter } from "node:events";

export interface TripRealtimeEvent {
  type:
    | "trip_updated"
    | "member_updated"
    | "stop_updated"
    | "expense_updated"
    | "settlement_updated";
  tripId: string;
  actorName: string;
  summary: string;
  at: string;
}

const globalForRealtime = globalThis as unknown as {
  __tripsplitEmitter?: EventEmitter;
};

function getEmitter(): EventEmitter {
  if (!globalForRealtime.__tripsplitEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForRealtime.__tripsplitEmitter = emitter;
  }
  return globalForRealtime.__tripsplitEmitter;
}

export function subscribeTripEvents(
  tripId: string,
  listener: (event: TripRealtimeEvent) => void
): () => void {
  const emitter = getEmitter();
  const channel = `trip:${tripId}`;
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}

export function broadcastTripUpdate(event: TripRealtimeEvent): void {
  const emitter = getEmitter();
  emitter.emit(`trip:${event.tripId}`, event);
}
