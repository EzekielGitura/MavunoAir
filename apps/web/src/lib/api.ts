export const apiBase =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:4000";

export type Farmer = {
  id: string;
  name: string;
  phone: string;
  village: string;
  county: string;
  lat: number;
  lng: number;
  trustScore: number;
};

export type Buyer = {
  id: string;
  name: string;
  type: string;
  phone: string;
  market: string;
  lat: number;
  lng: number;
};

export type Order = {
  id: string;
  type: "produce_pickup" | "input_delivery" | "spraying_service" | "sample_transfer";
  farmerId: string;
  buyerId: string | null;
  item: string;
  quantityKg: number;
  urgency: "low" | "normal" | "high";
  status: "requested" | "quoted" | "assigned" | "in_transit" | "delivered" | "attention";
  recommendedMode: "drone" | "bike" | "van" | "lorry" | "hybrid";
  notes: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  distanceKm: number;
  etaMinutes: number;
  simulationStartedAt: string | null;
  createdAt: string;
  updatedAt: string;
  farmer: Farmer | null;
  buyer: Buyer | null;
};

export type Vehicle = {
  id: string;
  name: string;
  type: "drone" | "bike" | "van" | "lorry" | "hybrid";
  capacityKg: number;
  batteryPercent: number | null;
  status: string;
  lat: number;
  lng: number;
};

export type Overview = {
  activeOrders: number;
  droneEligible: number;
  avgEtaMinutes: number;
  spoilageRiskKg: number;
  farmerCount: number;
  vehicleCount: number;
};

export type EventLog = {
  id: string;
  order_id: string | null;
  channel: string;
  title: string;
  message: string;
  created_at: string;
};

export type TelemetryOrder = {
  orderId: string;
  status: Order["status"];
  mode: Order["recommendedMode"];
  lat: number;
  lng: number;
  progress: number;
  batteryPercent: number | null;
  etaMinutes: number;
};

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${apiBase}${path}`);
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function postJson<T>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function postFormText(path: string, body: Record<string, string>) {
  const response = await fetch(`${apiBase}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams(body)
  });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.text();
}
