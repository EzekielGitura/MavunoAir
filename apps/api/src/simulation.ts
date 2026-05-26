import type { EnrichedOrder, TelemetryOrder } from "./types.js";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const interpolate = (start: number, end: number, progress: number) =>
  start + (end - start) * progress;

export function telemetryForOrder(order: EnrichedOrder): TelemetryOrder {
  const started = order.simulationStartedAt
    ? new Date(order.simulationStartedAt).getTime()
    : null;
  const now = Date.now();
  const etaMs = Math.max(1, order.etaMinutes) * 60_000;
  const progress =
    order.status === "delivered"
      ? 1
      : started
      ? clamp((now - started) / etaMs, 0, 1)
      : order.status === "assigned"
      ? 0.08
      : order.status === "quoted"
      ? 0.02
      : 0;

  const lat = interpolate(order.pickupLat, order.dropoffLat, progress);
  const lng = interpolate(order.pickupLng, order.dropoffLng, progress);
  const baseBattery =
    order.recommendedMode === "drone"
      ? 88
      : order.recommendedMode === "hybrid"
      ? 76
      : null;

  return {
    orderId: order.id,
    status: progress >= 1 ? "delivered" : order.status,
    mode: order.recommendedMode,
    lat,
    lng,
    progress: Math.round(progress * 100),
    batteryPercent:
      baseBattery === null ? null : Math.max(18, Math.round(baseBattery - progress * 42)),
    etaMinutes: Math.max(0, Math.round(order.etaMinutes * (1 - progress)))
  };
}

export function buildTelemetry(orders: EnrichedOrder[]) {
  return orders.map(telemetryForOrder);
}
