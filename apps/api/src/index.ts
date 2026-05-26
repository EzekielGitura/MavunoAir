import "dotenv/config";
import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { repository } from "./db.js";
import { handlePayment, handleSms, handleUssd } from "./africasTalking.js";
import { recommendRoute } from "./routing.js";
import { buildTelemetry } from "./simulation.js";
import type { Order, RequestType } from "./types.js";

repository.seed();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const port = Number(process.env.API_PORT ?? 4000);

function createOrderId() {
  return `ord-${Date.now().toString().slice(-6)}`;
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "mavunoair-api",
    timestamp: new Date().toISOString()
  });
});

app.get("/api/overview", (_req, res) => {
  res.json(repository.overview());
});

app.get("/api/farmers", (_req, res) => {
  res.json(repository.farmers());
});

app.get("/api/buyers", (_req, res) => {
  res.json(repository.buyers());
});

app.get("/api/vehicles", (_req, res) => {
  res.json(repository.vehicles());
});

app.get("/api/orders", (_req, res) => {
  res.json(repository.orders());
});

app.get("/api/orders/:id", (req, res) => {
  const order = repository.order(req.params.id);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  res.json(order);
});

app.post("/api/orders", (req, res) => {
  const farmers = repository.farmers();
  const buyers = repository.buyers();
  const farmer = farmers.find((item) => item.id === req.body.farmerId) ?? farmers[0];
  const buyer = buyers.find((item) => item.id === req.body.buyerId) ?? buyers[0];
  const type = (req.body.type ?? "produce_pickup") as RequestType;
  const item = String(req.body.item ?? "Tomatoes");
  const quantityKg = Number(req.body.quantityKg ?? 12);
  const urgency = (req.body.urgency ?? "normal") as Order["urgency"];
  const defaultOrigin = type === "input_delivery" ? buyer : farmer;
  const defaultDestination =
    type === "input_delivery" || type === "spraying_service" ? farmer : buyer;
  const pickupLat = Number(req.body.pickupLat ?? defaultOrigin.lat);
  const pickupLng = Number(req.body.pickupLng ?? defaultOrigin.lng);
  const dropoffLat = Number(req.body.dropoffLat ?? defaultDestination.lat);
  const dropoffLng = Number(req.body.dropoffLng ?? defaultDestination.lng);
  const route = recommendRoute({
    type,
    quantityKg,
    urgency,
    pickupLat,
    pickupLng,
    dropoffLat,
    dropoffLng,
    item
  });
  const timestamp = new Date().toISOString();

  const order: Order = {
    id: createOrderId(),
    type,
    farmerId: farmer.id,
    buyerId: type === "spraying_service" ? null : buyer.id,
    item,
    quantityKg,
    urgency,
    status: "quoted",
    recommendedMode: route.mode,
    notes: `${route.explanation} ${route.safetyFlags.join(" ")}`.trim(),
    pickupLat,
    pickupLng,
    dropoffLat,
    dropoffLng,
    distanceKm: route.distanceKm,
    etaMinutes: route.etaMinutes,
    simulationStartedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp
  };

  const created = repository.createOrder(order);
  repository.addEvent({
    orderId: order.id,
    channel: "dashboard",
    title: "Order quoted",
    message: `${farmer.name} requested ${item}. ${route.explanation}`
  });

  res.status(201).json(created);
});

app.post("/api/orders/:id/dispatch", (req, res) => {
  const order = repository.dispatchOrder(req.params.id);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  res.json(order);
});

app.post("/api/orders/:id/status", (req, res) => {
  const status = req.body.status as Order["status"];
  const order = repository.updateOrderStatus(req.params.id, status);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  res.json(order);
});

app.get("/api/events", (_req, res) => {
  res.json(repository.events());
});

app.get("/api/telemetry", (_req, res) => {
  res.json(buildTelemetry(repository.orders()));
});

app.post("/api/at/ussd", handleUssd);
app.post("/api/at/sms", handleSms);
app.post("/api/at/payments", handlePayment);

const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

function telemetryPayload() {
  return JSON.stringify({
    type: "telemetry",
    data: buildTelemetry(repository.orders()),
    timestamp: new Date().toISOString()
  });
}

wss.on("connection", (socket) => {
  socket.send(telemetryPayload());
});

setInterval(() => {
  const payload = telemetryPayload();
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
}, 2000);

server.listen(port, () => {
  console.log(`MavunoAir API listening on http://localhost:${port}`);
});
