import type { EnrichedOrder, TelemetryOrder } from "./types.js";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const interpolate = (start: number, end: number, progress: number) =>
  start + (end - start) * progress;

const isStationaryOrder = (order: EnrichedOrder) =>
  order.pickupLat === order.dropoffLat && order.pickupLng === order.dropoffLng;

const loopTracePoints = (lat: number, lng: number): Array<[number, number]> => [
  [lat, lng],
  [lat + 0.028, lng + 0.018],
  [lat + 0.006, lng + 0.044],
  [lat - 0.026, lng + 0.02],
  [lat, lng]
];

function pointAlongTrace(points: Array<[number, number]>, progress: number) {
  if (points.length === 0) return { lat: 0, lng: 0 };
  if (points.length === 1) return { lat: points[0][0], lng: points[0][1] };

  const segmentProgress = progress * (points.length - 1);
  const index = Math.min(points.length - 2, Math.floor(segmentProgress));
  const localProgress = segmentProgress - index;
  const start = points[index];
  const end = points[index + 1];

  return {
    lat: interpolate(start[0], end[0], localProgress),
    lng: interpolate(start[1], end[1], localProgress)
  };
}

const demoDurationMsByMode: Record<EnrichedOrder["recommendedMode"], number> = {
  drone: 32_000,
  hybrid: 42_000,
  bike: 48_000,
  van: 55_000,
  lorry: 68_000
};

export function telemetryForOrder(order: EnrichedOrder): TelemetryOrder {
  const started = order.simulationStartedAt
    ? new Date(order.simulationStartedAt).getTime()
    : null;
  const now = Date.now();
  const demoDurationMs = demoDurationMsByMode[order.recommendedMode];
  const progress =
    order.status === "delivered"
      ? 1
      : started && order.status === "in_transit"
      ? clamp((now - started) / demoDurationMs, 0, 1)
      : order.status === "assigned"
      ? 0.08
      : order.status === "quoted"
      ? 0.02
      : 0;

  const point = isStationaryOrder(order)
    ? pointAlongTrace(loopTracePoints(order.pickupLat, order.pickupLng), progress)
    : {
        lat: interpolate(order.pickupLat, order.dropoffLat, progress),
        lng: interpolate(order.pickupLng, order.dropoffLng, progress)
      };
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
    lat: point.lat,
    lng: point.lng,
    progress: Math.round(progress * 100),
    batteryPercent:
      baseBattery === null ? null : Math.max(18, Math.round(baseBattery - progress * 42)),
    etaMinutes: Math.max(0, Math.round(order.etaMinutes * (1 - progress)))
  };
}

export function buildTelemetry(orders: EnrichedOrder[]) {
  return orders.map(telemetryForOrder);
}
