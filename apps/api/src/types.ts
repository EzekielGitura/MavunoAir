export type RequestType =
  | "produce_pickup"
  | "input_delivery"
  | "spraying_service"
  | "sample_transfer";

export type TransportMode = "drone" | "bike" | "van" | "lorry" | "hybrid";

export type OrderStatus =
  | "requested"
  | "quoted"
  | "assigned"
  | "in_transit"
  | "delivered"
  | "attention";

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

export type Vehicle = {
  id: string;
  name: string;
  type: TransportMode;
  capacityKg: number;
  batteryPercent: number | null;
  status: string;
  lat: number;
  lng: number;
};

export type Order = {
  id: string;
  type: RequestType;
  farmerId: string;
  buyerId: string | null;
  item: string;
  quantityKg: number;
  urgency: "low" | "normal" | "high";
  status: OrderStatus;
  recommendedMode: TransportMode;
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
};

export type EnrichedOrder = Order & {
  farmer: Farmer | null;
  buyer: Buyer | null;
};

export type RouteDecision = {
  mode: TransportMode;
  distanceKm: number;
  etaMinutes: number;
  safetyFlags: string[];
  explanation: string;
};

export type TelemetryOrder = {
  orderId: string;
  status: OrderStatus;
  mode: TransportMode;
  lat: number;
  lng: number;
  progress: number;
  batteryPercent: number | null;
  etaMinutes: number;
};
