import type { RequestType, RouteDecision, TransportMode } from "./types.js";

type RouteInput = {
  type: RequestType;
  quantityKg: number;
  urgency: "low" | "normal" | "high";
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  item: string;
};

const toRadians = (value: number) => (value * Math.PI) / 180;

export function distanceKm(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
) {
  const radiusKm = 6371;
  const dLat = toRadians(toLat - fromLat);
  const dLng = toRadians(toLng - fromLng);
  const lat1 = toRadians(fromLat);
  const lat2 = toRadians(toLat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(radiusKm * c * 10) / 10;
}

export function recommendRoute(input: RouteInput): RouteDecision {
  const distance = distanceKm(
    input.pickupLat,
    input.pickupLng,
    input.dropoffLat,
    input.dropoffLng
  );

  const safetyFlags: string[] = [];
  const item = input.item.toLowerCase();

  if (item.includes("herbicide") || item.includes("pesticide")) {
    safetyFlags.push("Chemical handling requires sealed payload and operator approval");
  }

  if (distance > 45) {
    safetyFlags.push("Route exceeds typical small drone operating range");
  }

  if (input.quantityKg > 5) {
    safetyFlags.push("Payload is above drone cargo limit");
  }

  if (input.quantityKg > 420) {
    safetyFlags.push("Load exceeds van capacity and needs lorry dispatch");
  }

  let mode: TransportMode = "bike";

  if (input.type === "spraying_service") {
    mode = "drone";
  } else if (input.quantityKg > 420) {
    mode = "lorry";
  } else if (input.quantityKg <= 5 && distance <= 30) {
    mode = "drone";
  } else if (input.urgency === "high" && input.quantityKg <= 25 && distance <= 60) {
    mode = "hybrid";
  } else if (input.quantityKg > 80 || distance > 55) {
    mode = "van";
  }

  const speedByMode: Record<TransportMode, number> = {
    drone: 65,
    bike: 32,
    van: 45,
    lorry: 38,
    hybrid: 48
  };

  const handlingMinutes =
    mode === "hybrid" ? 18 : mode === "drone" ? 8 : mode === "lorry" ? 24 : 12;
  const etaMinutes = Math.max(
    10,
    Math.round((distance / speedByMode[mode]) * 60 + handlingMinutes)
  );

  const explanation =
    mode === "drone"
      ? "Drone is suitable for a light, urgent, or service-based request."
      : mode === "hybrid"
      ? "Split dispatch: drone handles the urgent portion while ground transport moves the remaining load."
      : mode === "van"
      ? "Ground vehicle is safer and cheaper for heavy or longer-distance movement."
      : mode === "lorry"
      ? "Lorry dispatch is required for bulk produce or input loads beyond van capacity."
      : "Bike dispatch is the fastest affordable ground option for this load.";

  return {
    mode,
    distanceKm: distance,
    etaMinutes,
    safetyFlags,
    explanation
  };
}
