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
  van: "#2563eb"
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
  const telemetryByOrder = useMemo(
    () => new Map(telemetry.map((item) => [item.orderId, item])),
    [telemetry]
  );

  useEffect(() => {
    let mounted = true;

    async function bootMap() {
      const L = await import("leaflet");
      if (!mounted || !mapNode.current || mapRef.current) return;

      const map = L.map(mapNode.current, {
        zoomControl: false,
        attributionControl: false
      }).setView([-1.2864, 36.8172], 8);

      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19
      }).addTo(map);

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
      const bounds: [number, number][] = [];

      for (const order of orders) {
        const color = modeColor[order.recommendedMode];
        const isSelected = order.id === selectedOrderId;
        const route: [number, number][] = [
          [order.pickupLat, order.pickupLng],
          [order.dropoffLat, order.dropoffLng]
        ];

        bounds.push(...route);

        L.polyline(route, {
          color,
          weight: isSelected ? 5 : 3,
          opacity: isSelected ? 0.9 : 0.45,
          dashArray: order.recommendedMode === "drone" ? "6 8" : undefined
        })
          .on("click", () => onSelectOrder(order.id))
          .addTo(layers);

        L.circleMarker([order.pickupLat, order.pickupLng], {
          radius: isSelected ? 8 : 6,
          fillColor: "#16a34a",
          fillOpacity: 0.9,
          color: "#ffffff",
          weight: 2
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

        L.circleMarker([order.dropoffLat, order.dropoffLng], {
          radius: isSelected ? 8 : 6,
          fillColor: "#2563eb",
          fillOpacity: 0.9,
          color: "#ffffff",
          weight: 2
        })
          .bindTooltip(
            order.type === "input_delivery"
              ? order.farmer?.name ?? "Farm gate"
              : order.buyer?.name ?? "Farm service zone"
          )
          .on("click", () => onSelectOrder(order.id))
          .addTo(layers);

        const telemetryPoint = telemetryByOrder.get(order.id);
        if (telemetryPoint) {
          L.circleMarker([telemetryPoint.lat, telemetryPoint.lng], {
            radius: isSelected ? 10 : 7,
            fillColor: color,
            fillOpacity: 1,
            color: "#111827",
            weight: 2
          })
            .bindTooltip(
              `${order.id.toUpperCase()} - ${telemetryPoint.progress}% - ${telemetryPoint.etaMinutes} min`
            )
            .on("click", () => onSelectOrder(order.id))
            .addTo(layers);
        }
      }

      if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [34, 34], maxZoom: 10 });
      }
    }

    drawRoutes();
  }, [orders, telemetryByOrder, selectedOrderId, onSelectOrder]);

  return <div ref={mapNode} className="map-surface" aria-label="Route map" />;
}
