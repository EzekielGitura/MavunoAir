"use client";

import { useEffect, useMemo, useRef } from "react";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import type { Order, TelemetryOrder } from "../lib/api";

type Props = {
  orders: Order[];
  telemetry: TelemetryOrder[];
  selectedOrderId: string | null;
  onSelectOrder: (orderId: string) => void;
};

const modeColor: Record<Order["recommendedMode"], string> = {
  drone: "#0f766e",
  hybrid: "#7c3aed",
  bike: "#d97706",
  van: "#2563eb",
  lorry: "#475569"
};

const kenyaBounds: [[number, number], [number, number]] = [
  [-4.9, 33.5],
  [5.2, 42.2]
];

const isStationaryOrder = (order: Order) =>
  order.pickupLat === order.dropoffLat && order.pickupLng === order.dropoffLng;

const tracePointsForOrder = (order: Order): Array<[number, number]> => {
  if (!isStationaryOrder(order)) {
    return [
      [order.pickupLat, order.pickupLng],
      [order.dropoffLat, order.dropoffLng]
    ];
  }

  const { pickupLat: lat, pickupLng: lng } = order;
  return [
    [lat, lng],
    [lat + 0.028, lng + 0.018],
    [lat + 0.006, lng + 0.044],
    [lat - 0.026, lng + 0.02],
    [lat, lng]
  ];
};

export function MapPanel({
  orders,
  telemetry,
  selectedOrderId,
  onSelectOrder
}: Props) {
  const mapNode = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const previousSelectedOrderId = useRef<string | null>(null);
  const telemetryByOrder = useMemo(
    () => new Map(telemetry.map((item) => [item.orderId, item])),
    [telemetry]
  );
  const visibleOrders = useMemo(
    () =>
      orders.filter((order) => {
        const orderTelemetry = telemetryByOrder.get(order.id);
        return (
          order.status !== "delivered" &&
          orderTelemetry?.status !== "delivered" &&
          (orderTelemetry?.progress ?? 0) < 100
        );
      }),
    [orders, telemetryByOrder]
  );

  useEffect(() => {
    let mounted = true;

    async function bootMap() {
      const L = await import("leaflet");
      if (!mounted || !mapNode.current || mapRef.current) return;

      const map = L.map(mapNode.current, {
        zoomControl: false,
        attributionControl: false
      });

      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19
      }).addTo(map);

      map.fitBounds(kenyaBounds, { padding: [18, 18] });

      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
    }

    bootMap();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    async function drawRoutes() {
      const L = await import("leaflet");
      const map = mapRef.current;
      const layers = layerRef.current;
      if (!map || !layers) return;

      layers.clearLayers();

      for (const order of visibleOrders) {
        const color = modeColor[order.recommendedMode];
        const isSelected = order.id === selectedOrderId;
        const route = tracePointsForOrder(order);
        const stationary = isStationaryOrder(order);

        L.polyline(route, {
          color,
          weight: isSelected ? 5 : 3,
          opacity: isSelected ? 0.9 : 0.45,
          dashArray: order.recommendedMode === "drone" ? "6 8" : undefined,
          className: `order-trace trace-${order.id}`
        })
          .on("click", () => onSelectOrder(order.id))
          .addTo(layers);

        L.circleMarker([order.pickupLat, order.pickupLng], {
          radius: isSelected ? 8 : 6,
          fillColor: "#16a34a",
          fillOpacity: 0.9,
          color: "#ffffff",
          weight: 2,
          className: `order-trace trace-${order.id}`
        })
          .bindTooltip(
            `${
              order.type === "input_delivery"
                ? order.buyer?.name ?? "Input hub"
                : order.farmer?.name ?? "Farmer"
            } - ${order.item}`
          )
          .on("click", () => onSelectOrder(order.id))
          .addTo(layers);

        if (!stationary) {
          L.circleMarker([order.dropoffLat, order.dropoffLng], {
            radius: isSelected ? 8 : 6,
            fillColor: "#2563eb",
            fillOpacity: 0.9,
            color: "#ffffff",
            weight: 2,
            className: `order-trace trace-${order.id}`
          })
            .bindTooltip(
              order.type === "input_delivery"
                ? order.farmer?.name ?? "Farm gate"
                : order.buyer?.name ?? "Farm service zone"
            )
            .on("click", () => onSelectOrder(order.id))
            .addTo(layers);
        }

        const telemetryPoint = telemetryByOrder.get(order.id);
        if (telemetryPoint) {
          L.circleMarker([telemetryPoint.lat, telemetryPoint.lng], {
            radius: isSelected ? 10 : 7,
            fillColor: color,
            fillOpacity: 1,
            color: "#111827",
            weight: 2,
            className: `order-trace trace-${order.id}`
          })
            .bindTooltip(
              `${order.id.toUpperCase()} - ${telemetryPoint.progress}% - ${telemetryPoint.etaMinutes} min`
            )
            .on("click", () => onSelectOrder(order.id))
            .addTo(layers);
        }
      }
    }

    drawRoutes();
  }, [visibleOrders, telemetryByOrder, selectedOrderId, onSelectOrder]);

  useEffect(() => {
    async function zoomToSelectedOrder() {
      const map = mapRef.current;
      if (!map || !selectedOrderId) return;
      const order = visibleOrders.find((item) => item.id === selectedOrderId);
      if (!order) {
        previousSelectedOrderId.current = null;
        return;
      }
      if (previousSelectedOrderId.current === selectedOrderId) return;

      previousSelectedOrderId.current = selectedOrderId;
      const L = await import("leaflet");
      const route = tracePointsForOrder(order);

      map.fitBounds(L.latLngBounds(route), {
        padding: [88, 88],
        maxZoom: isStationaryOrder(order) ? 12 : 12,
        animate: true
      });
    }

    zoomToSelectedOrder();
  }, [visibleOrders, selectedOrderId]);

  function showKenyaView() {
    mapRef.current?.fitBounds(kenyaBounds, { padding: [18, 18], animate: true });
  }

  return (
    <div className="map-wrap">
      <div ref={mapNode} className="map-surface" aria-label="Route map" />
      <button className="map-reset" onClick={showKenyaView}>
        Kenya view
      </button>
    </div>
  );
}
