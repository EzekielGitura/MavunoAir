import type { Request, Response } from "express";
import { repository } from "./db.js";
import { recommendRoute } from "./routing.js";
import type { Order, RequestType } from "./types.js";

const menu = [
  "CON MavunoAir",
  "1. Request produce pickup",
  "2. Request input delivery",
  "3. Request crop spraying",
  "4. Check order status"
].join("\n");

function response(text: string, res: Response) {
  res.type("text/plain").send(text);
}

function makeOrderId() {
  return `ord-${Date.now().toString().slice(-6)}`;
}

export function handleUssd(req: Request, res: Response) {
  const text = String(req.body.text ?? "");
  const phoneNumber = String(req.body.phoneNumber ?? "+254700000000");
  const selections = text.split("*").filter(Boolean);
  const farmers = repository.farmers();
  const farmer =
    farmers.find((item) => item.phone === phoneNumber) ?? farmers[0];
  const buyer = repository.buyers()[0];

  if (selections.length === 0) {
    return response(menu, res);
  }

  if (selections.length === 1) {
    const next =
      selections[0] === "1"
        ? "CON What produce are you moving?\n1. Strawberries\n2. Tomatoes\n3. Milk sample"
        : selections[0] === "2"
        ? "CON Which input do you need?\n1. Seed pack\n2. Fertilizer bags\n3. Pesticide pack"
        : selections[0] === "3"
        ? "CON Crop spraying request\n1. Pest control\n2. Disease control"
        : "CON Enter order code, for example 1001";

    return response(next, res);
  }

  const service = selections[0];
  const itemChoice = selections[1];

  if (service === "4") {
    const rawCode = itemChoice.replace(/^ord-/i, "");
    const order = repository.order(`ord-${rawCode}`);

    if (!order) {
      return response(
        `END We could not find order ORD-${rawCode}. Please confirm the code and try again.`,
        res
      );
    }

    return response(
      `END ${order.id.toUpperCase()}: ${order.item} is ${order.status.replace(
        "_",
        " "
      )}. ETA ${order.etaMinutes} min by ${order.recommendedMode}.`,
      res
    );
  }

  const typeByService: Record<string, RequestType> = {
    "1": "produce_pickup",
    "2": "input_delivery",
    "3": "spraying_service"
  };

  const itemByChoice: Record<string, string> = {
    "1:1": "Strawberries",
    "1:2": "Tomatoes",
    "1:3": "Milk sample",
    "2:1": "Drought-resistant seed pack",
    "2:2": "Fertilizer bags",
    "2:3": "Pesticide pack",
    "3:1": "Pest control spray",
    "3:2": "Disease control spray"
  };

  const type = typeByService[service] ?? "produce_pickup";
  const item = itemByChoice[`${service}:${itemChoice}`] ?? "Farm produce";
  const quantityKg =
    type === "spraying_service" ? 0 : item === "Fertilizer bags" ? 520 : 4;
  const origin =
    type === "input_delivery" ? buyer : farmer;
  const destination =
    type === "input_delivery" || type === "spraying_service" ? farmer : buyer;
  const route = recommendRoute({
    type,
    quantityKg,
    urgency: "high",
    pickupLat: origin.lat,
    pickupLng: origin.lng,
    dropoffLat: destination.lat,
    dropoffLng: destination.lng,
    item
  });
  const timestamp = new Date().toISOString();
  const order: Order = {
    id: makeOrderId(),
    type,
    farmerId: farmer.id,
    buyerId: type === "spraying_service" ? null : buyer.id,
    item,
    quantityKg,
    urgency: "high",
    status: "quoted",
    recommendedMode: route.mode,
    notes: `${route.explanation} ${route.safetyFlags.join(" ")}`.trim(),
    pickupLat: origin.lat,
    pickupLng: origin.lng,
    dropoffLat: destination.lat,
    dropoffLng: destination.lng,
    distanceKm: route.distanceKm,
    etaMinutes: route.etaMinutes,
    simulationStartedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp
  };

  repository.createOrder(order);
  repository.addEvent({
    orderId: order.id,
    channel: "ussd",
    title: "USSD order created",
    message: `${farmer.name} requested ${item}. Recommended mode: ${route.mode}.`
  });

  return response(
    `END Request received. Order ${order.id.toUpperCase()} is estimated at ${route.etaMinutes} min by ${route.mode}. You will receive SMS updates.`,
    res
  );
}

export function handleSms(req: Request, res: Response) {
  repository.addEvent({
    channel: "sms",
    title: "Inbound SMS",
    message: `From ${req.body.from ?? "unknown"}: ${req.body.text ?? ""}`
  });

  res.json({
    ok: true,
    reply: "Thanks. MavunoAir has received your message."
  });
}

export function handlePayment(req: Request, res: Response) {
  repository.addEvent({
    orderId: req.body.orderId ?? null,
    channel: "payment",
    title: "Payment callback",
    message: `Payment event ${req.body.status ?? "received"} for ${
      req.body.amount ?? "unknown amount"
    }.`
  });

  res.json({ ok: true });
}
