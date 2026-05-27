"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  CircleDot,
  CreditCard,
  Gauge,
  Leaf,
  MapPin,
  MessageSquare,
  PackageCheck,
  PhoneCall,
  RefreshCw,
  Route,
  Send,
  ShieldCheck,
  Truck
} from "lucide-react";
import { MapPanel } from "../components/MapPanel";
import { UssdSimulator } from "../components/UssdSimulator";
import {
  apiBase,
  EventLog,
  getJson,
  Order,
  Overview,
  postJson,
  TelemetryOrder,
  Vehicle
} from "../lib/api";

const emptyOverview: Overview = {
  activeOrders: 0,
  droneEligible: 0,
  avgEtaMinutes: 0,
  spoilageRiskKg: 0,
  farmerCount: 0,
  vehicleCount: 0
};

const modeLabel: Record<Order["recommendedMode"], string> = {
  drone: "Drone",
  hybrid: "Hybrid",
  bike: "Bike",
  van: "Van",
  lorry: "Lorry"
};

const typeLabel: Record<Order["type"], string> = {
  produce_pickup: "Produce pickup",
  input_delivery: "Input delivery",
  spraying_service: "Spraying service",
  sample_transfer: "Sample transfer"
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function routeSubtitle(order: Order) {
  if (order.type === "input_delivery") {
    return `${order.buyer?.market ?? "Input hub"} to ${order.farmer?.name ?? "farm"}`;
  }

  if (order.type === "spraying_service") {
    return `${order.farmer?.name ?? "Farm"} service zone`;
  }

  return `${order.farmer?.name ?? "Farmer"} to ${order.buyer?.market ?? "market"}`;
}

export default function Home() {
  const [overview, setOverview] = useState<Overview>(emptyOverview);
  const [orders, setOrders] = useState<Order[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [events, setEvents] = useState<EventLog[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const selectedTelemetry = useMemo(
    () =>
      selectedOrder
        ? telemetry.find((item) => item.orderId === selectedOrder.id) ?? null
        : null,
    [selectedOrder, telemetry]
  );

  const loadData = useCallback(async () => {
    try {
      const [overviewData, orderData, vehicleData, eventData, telemetryData] =
        await Promise.all([
          getJson<Overview>("/api/overview"),
          getJson<Order[]>("/api/orders"),
          getJson<Vehicle[]>("/api/vehicles"),
          getJson<EventLog[]>("/api/events"),
          getJson<TelemetryOrder[]>("/api/telemetry")
        ]);

      setOverview(overviewData);
      setOrders(orderData);
      setVehicles(vehicleData);
      setEvents(eventData);
      setTelemetry(telemetryData);
      setError(null);
    } catch (currentError) {
      setError(
        currentError instanceof Error
          ? currentError.message
          : "Unable to reach the dispatch API"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = window.setInterval(loadData, 8000);
    return () => window.clearInterval(timer);
  }, [loadData]);

  useEffect(() => {
    const wsUrl = apiBase.replace(/^http/, "ws") + "/ws";
    const socket = new WebSocket(wsUrl);

    socket.onmessage = (message) => {
      const payload = JSON.parse(message.data) as {
        type: string;
        data: TelemetryOrder[];
      };
      if (payload.type === "telemetry") {
        setTelemetry(payload.data);
      }
    };

    return () => socket.close();
  }, []);

  async function dispatchSelected() {
    if (!selectedOrder) return;
    const updated = await postJson<Order>(`/api/orders/${selectedOrder.id}/dispatch`);
    setOrders((current) =>
      current.map((order) => (order.id === updated.id ? updated : order))
    );
    await loadData();
  }

  async function createDemoOrder() {
    const created = await postJson<Order>("/api/orders", {
      type: "produce_pickup",
      item: "Bulk maize harvest",
      quantityKg: 760,
      urgency: "normal"
    });
    setSelectedOrderId(created.id);
    await loadData();
  }

  async function handleUssdComplete(orderId?: string) {
    if (orderId) {
      setSelectedOrderId(orderId);
    }
    await loadData();
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Agri-logistics and rural connectivity</p>
          <h1>MavunoAir Dispatch</h1>
        </div>
        <div className="topbar-actions">
          <button className="icon-button" onClick={loadData} title="Refresh data">
            <RefreshCw size={18} />
          </button>
          <button className="primary-button" onClick={createDemoOrder}>
            <Send size={18} />
            Demo request
          </button>
        </div>
      </header>

      {error && (
        <section className="notice">
          <ShieldCheck size={18} />
          API connection issue: {error}
        </section>
      )}

      <section className="metric-grid" aria-label="Operating metrics">
        <Metric
          icon={<PackageCheck size={20} />}
          label="Active orders"
          value={overview.activeOrders}
          detail={`${overview.droneEligible} drone eligible`}
        />
        <Metric
          icon={<Gauge size={20} />}
          label="Average ETA"
          value={`${overview.avgEtaMinutes} min`}
          detail="Across live requests"
        />
        <Metric
          icon={<Leaf size={20} />}
          label="Spoilage at risk"
          value={`${overview.spoilageRiskKg} kg`}
          detail="Estimated preventable loss"
        />
        <Metric
          icon={<Truck size={20} />}
          label="Fleet assets"
          value={overview.vehicleCount}
          detail={`${overview.farmerCount} registered farmers`}
        />
      </section>

      <section className="workspace-grid">
        <div className="panel map-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Live routing</p>
              <h2>Drone, bike, van, and lorry coordination</h2>
            </div>
            <div className="legend">
              <span><i className="legend-dot drone" />Drone</span>
              <span><i className="legend-dot hybrid" />Hybrid</span>
              <span><i className="legend-dot bike" />Bike</span>
              <span><i className="legend-dot van" />Van</span>
              <span><i className="legend-dot lorry" />Lorry</span>
            </div>
          </div>
          <MapPanel
            orders={orders}
            telemetry={telemetry}
            selectedOrderId={selectedOrderId}
            onSelectOrder={setSelectedOrderId}
          />
        </div>

        <aside className="panel control-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Selected request</p>
              <h2>{selectedOrder?.id.toUpperCase() ?? "No order"}</h2>
            </div>
            <CircleDot className="status-icon" size={18} />
          </div>

          {selectedOrder && (
            <div className="selected-detail">
              <div>
                <span className="label">Farmer</span>
                <strong>{selectedOrder.farmer?.name}</strong>
                <small>
                  {selectedOrder.farmer?.village}, {selectedOrder.farmer?.county}
                </small>
              </div>
              <div>
                <span className="label">Request</span>
                <strong>{selectedOrder.item}</strong>
                <small>
                  {typeLabel[selectedOrder.type]} - {selectedOrder.quantityKg} kg
                </small>
              </div>
              <div className="detail-grid">
                <InfoPill label="Mode" value={modeLabel[selectedOrder.recommendedMode]} />
                <InfoPill label="ETA" value={`${selectedTelemetry?.etaMinutes ?? selectedOrder.etaMinutes} min`} />
                <InfoPill label="Distance" value={`${selectedOrder.distanceKm} km`} />
                <InfoPill label="Progress" value={`${selectedTelemetry?.progress ?? 0}%`} />
              </div>
              <div className="route-progress">
                <div>
                  <span>Traceability</span>
                  <strong>
                    {selectedTelemetry?.status === "delivered"
                      ? "Arrived at destination"
                      : selectedOrder.status === "in_transit"
                      ? "Live route simulation"
                      : "Ready to dispatch"}
                  </strong>
                </div>
                <div className="progress-track">
                  <span style={{ width: `${selectedTelemetry?.progress ?? 0}%` }} />
                </div>
              </div>
              <p className="notes">{selectedOrder.notes}</p>
              <button className="primary-button full" onClick={dispatchSelected}>
                <Route size={18} />
                Start dispatch
              </button>
            </div>
          )}

          {!selectedOrder && (
            <div className="selected-detail empty-state">
              <MapPin size={24} />
              <strong>Kenya-wide route overview</strong>
              <small>
                Select a queue item, map marker, or completed USSD request to zoom into
                its pickup, route, telemetry point, and delivery destination.
              </small>
            </div>
          )}
        </aside>
      </section>

      <section className="lower-grid">
        <div className="panel ussd-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Farmer access</p>
              <h2>USSD simulator</h2>
            </div>
            <PhoneCall size={18} />
          </div>
          <UssdSimulator onSessionComplete={handleUssdComplete} />
        </div>

        <div className="panel orders-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Dispatch queue</p>
              <h2>Farmer and market requests</h2>
            </div>
            <span className="count-label">{loading ? "Loading" : `${orders.length} total`}</span>
          </div>
          <div className="order-list">
            {orders.map((order) => (
              <button
                key={order.id}
                className={`order-row ${selectedOrderId === order.id ? "active" : ""}`}
                onClick={() => setSelectedOrderId(order.id)}
              >
                <span className={`mode-chip ${order.recommendedMode}`}>
                  {modeLabel[order.recommendedMode]}
                </span>
                <span>
                  <strong>{order.item}</strong>
                  <small>{routeSubtitle(order)}</small>
                </span>
                <span className="eta">{order.etaMinutes} min</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel channel-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Africa's Talking layer</p>
              <h2>USSD, SMS, and payment events</h2>
            </div>
            <MessageSquare size={18} />
          </div>
          <div className="ussd-preview">
            <PhoneCall size={18} />
            <div>
              <strong>*384*900#</strong>
              <span>1 Pickup  2 Inputs  3 Spraying  4 Status</span>
            </div>
          </div>
          <div className="event-list">
            {events.map((event) => (
              <article key={event.id} className="event-row">
                <span className={`event-icon ${event.channel}`}>
                  {event.channel === "payment" ? (
                    <CreditCard size={16} />
                  ) : event.channel === "ussd" ? (
                    <PhoneCall size={16} />
                  ) : (
                    <MessageSquare size={16} />
                  )}
                </span>
                <div>
                  <strong>{event.title}</strong>
                  <small>{event.message}</small>
                </div>
                <time>{formatTime(event.created_at)}</time>
              </article>
            ))}
          </div>
        </div>

        <div className="panel fleet-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Fleet readiness</p>
              <h2>Available transport assets</h2>
            </div>
            <MapPin size={18} />
          </div>
          <div className="fleet-list">
            {vehicles.map((vehicle) => (
              <article key={vehicle.id} className="fleet-row">
                <span className={`vehicle-glyph ${vehicle.type}`}>
                  {vehicle.type === "drone" ? <Send size={18} /> : <Truck size={18} />}
                </span>
                <div>
                  <strong>{vehicle.name}</strong>
                  <small>
                    {vehicle.capacityKg} kg capacity - {vehicle.status}
                  </small>
                </div>
                <span className="battery">
                  {vehicle.batteryPercent ? `${vehicle.batteryPercent}%` : "fuel"}
                </span>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function Metric({
  icon,
  label,
  value,
  detail
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <article className="metric">
      <span className="metric-icon">{icon}</span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </article>
  );
}

function InfoPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="info-pill">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
