import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Buyer, EnrichedOrder, Farmer, Order, Vehicle } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "..", "data");
mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(join(dataDir, "mavunoair.sqlite"));

db.exec(`
  CREATE TABLE IF NOT EXISTS farmers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    village TEXT NOT NULL,
    county TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    trust_score INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS buyers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    phone TEXT NOT NULL,
    market TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    capacity_kg REAL NOT NULL,
    battery_percent INTEGER,
    status TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    farmer_id TEXT NOT NULL,
    buyer_id TEXT,
    item TEXT NOT NULL,
    quantity_kg REAL NOT NULL,
    urgency TEXT NOT NULL,
    status TEXT NOT NULL,
    recommended_mode TEXT NOT NULL,
    notes TEXT NOT NULL,
    pickup_lat REAL NOT NULL,
    pickup_lng REAL NOT NULL,
    dropoff_lat REAL NOT NULL,
    dropoff_lng REAL NOT NULL,
    distance_km REAL NOT NULL,
    eta_minutes INTEGER NOT NULL,
    simulation_started_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (farmer_id) REFERENCES farmers(id),
    FOREIGN KEY (buyer_id) REFERENCES buyers(id)
  );

  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    order_id TEXT,
    channel TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function one<T>(sql: string, params: SQLInputValue[] = []): T | null {
  return (db.prepare(sql).get(...params) as T | undefined) ?? null;
}

function all<T>(sql: string, params: SQLInputValue[] = []): T[] {
  return db.prepare(sql).all(...params) as T[];
}

function execute(sql: string, params: SQLInputValue[] = []) {
  return db.prepare(sql).run(...params);
}

const nowIso = () => new Date().toISOString();

type VehicleSeed = [
  string,
  string,
  Vehicle["type"],
  number,
  number | null,
  string,
  number,
  number
];

const farmerFromRow = (row: Record<string, unknown>): Farmer => ({
  id: String(row.id),
  name: String(row.name),
  phone: String(row.phone),
  village: String(row.village),
  county: String(row.county),
  lat: Number(row.lat),
  lng: Number(row.lng),
  trustScore: Number(row.trust_score)
});

const buyerFromRow = (row: Record<string, unknown>): Buyer => ({
  id: String(row.id),
  name: String(row.name),
  type: String(row.type),
  phone: String(row.phone),
  market: String(row.market),
  lat: Number(row.lat),
  lng: Number(row.lng)
});

const vehicleFromRow = (row: Record<string, unknown>): Vehicle => ({
  id: String(row.id),
  name: String(row.name),
  type: row.type as Vehicle["type"],
  capacityKg: Number(row.capacity_kg),
  batteryPercent:
    row.battery_percent === null || row.battery_percent === undefined
      ? null
      : Number(row.battery_percent),
  status: String(row.status),
  lat: Number(row.lat),
  lng: Number(row.lng)
});

const orderFromRow = (row: Record<string, unknown>): Order => ({
  id: String(row.id),
  type: row.type as Order["type"],
  farmerId: String(row.farmer_id),
  buyerId: row.buyer_id ? String(row.buyer_id) : null,
  item: String(row.item),
  quantityKg: Number(row.quantity_kg),
  urgency: row.urgency as Order["urgency"],
  status: row.status as Order["status"],
  recommendedMode: row.recommended_mode as Order["recommendedMode"],
  notes: String(row.notes),
  pickupLat: Number(row.pickup_lat),
  pickupLng: Number(row.pickup_lng),
  dropoffLat: Number(row.dropoff_lat),
  dropoffLng: Number(row.dropoff_lng),
  distanceKm: Number(row.distance_km),
  etaMinutes: Number(row.eta_minutes),
  simulationStartedAt: row.simulation_started_at
    ? String(row.simulation_started_at)
    : null,
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at)
});

export const repository = {
  ensureVehicle(vehicle: VehicleSeed) {
    execute(
      `
      INSERT INTO vehicles VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        type = excluded.type,
        capacity_kg = excluded.capacity_kg,
        battery_percent = excluded.battery_percent,
        status = excluded.status,
        lat = excluded.lat,
        lng = excluded.lng
    `,
      vehicle
    );
  },

  seed() {
    const existing = one<{ count: number }>("SELECT COUNT(*) AS count FROM farmers");
    const lorrySeed: VehicleSeed = [
      "lorry-01",
      "Mavuno Cargo Lorry 01",
      "lorry",
      3200,
      null,
      "available",
      -1.28,
      36.84
    ];

    if (existing && existing.count > 0) {
      this.ensureVehicle(lorrySeed);
      return;
    }

    const farmers = [
      [
        "farmer-kiambu-1",
        "Wanjiku Muthoni",
        "+254711000101",
        "Githunguri",
        "Kiambu",
        -1.0469,
        36.7819,
        92
      ],
      [
        "farmer-makueni-1",
        "Asha Mwende",
        "+254711000202",
        "Wote",
        "Makueni",
        -1.7808,
        37.6288,
        87
      ],
      [
        "farmer-kisumu-1",
        "Otieno Omondi",
        "+254711000303",
        "Ahero",
        "Kisumu",
        -0.1736,
        34.9189,
        81
      ]
    ];

    const buyers = [
      [
        "buyer-nairobi-1",
        "Kileleshwa Fresh Kitchen",
        "restaurant",
        "+254722000111",
        "Nairobi",
        -1.2864,
        36.8172
      ],
      [
        "buyer-machakos-1",
        "Machakos Aggregation Hub",
        "cooperative",
        "+254722000222",
        "Machakos",
        -1.5177,
        37.2634
      ],
      [
        "buyer-kisumu-1",
        "Lake Basin Agro Exporters",
        "exporter",
        "+254722000333",
        "Kisumu",
        -0.0917,
        34.768
      ]
    ];

    const vehicles: VehicleSeed[] = [
      [
        "drone-07",
        "Mavuno Hawk 07",
        "drone",
        5,
        84,
        "available",
        -1.12,
        36.88
      ],
      [
        "drone-12",
        "Mavuno Swift 12",
        "drone",
        3,
        67,
        "charging",
        -1.32,
        36.9
      ],
      [
        "bike-04",
        "Rider Mesh 04",
        "bike",
        35,
        null,
        "available",
        -1.19,
        36.82
      ],
      [
        "van-02",
        "Cold Chain Van 02",
        "van",
        420,
        null,
        "available",
        -1.45,
        37.05
      ],
      lorrySeed
    ];

    const insertFarmer = db.prepare(`
      INSERT INTO farmers VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertBuyer = db.prepare(`
      INSERT INTO buyers VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertVehicle = db.prepare(`
      INSERT INTO vehicles VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrder = db.prepare(`
      INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const farmer of farmers) insertFarmer.run(...farmer);
    for (const buyer of buyers) insertBuyer.run(...buyer);
    for (const vehicle of vehicles) insertVehicle.run(...vehicle);

    const timestamp = nowIso();
    insertOrder.run(
      "ord-1001",
      "produce_pickup",
      "farmer-kiambu-1",
      "buyer-nairobi-1",
      "Strawberries",
      18,
      "high",
      "in_transit",
      "hybrid",
      "Urgent first batch by drone, remaining crates by rider to the aggregation hub.",
      -1.0469,
      36.7819,
      -1.2864,
      36.8172,
      26.9,
      52,
      timestamp,
      timestamp,
      timestamp
    );
    insertOrder.run(
      "ord-1002",
      "input_delivery",
      "farmer-makueni-1",
      "buyer-machakos-1",
      "Drought-resistant seed pack",
      4,
      "normal",
      "assigned",
      "drone",
      "Light input delivery to farm gate before evening planting.",
      -1.5177,
      37.2634,
      -1.7808,
      37.6288,
      49.9,
      54,
      null,
      timestamp,
      timestamp
    );
    insertOrder.run(
      "ord-1003",
      "sample_transfer",
      "farmer-kisumu-1",
      "buyer-kisumu-1",
      "Soil disease sample",
      1,
      "high",
      "quoted",
      "drone",
      "Sample needs same-day lab transfer before crop treatment decision.",
      -0.1736,
      34.9189,
      -0.0917,
      34.768,
      19.1,
      26,
      null,
      timestamp,
      timestamp
    );
    insertOrder.run(
      "ord-1004",
      "spraying_service",
      "farmer-makueni-1",
      null,
      "Fall armyworm spray service",
      0,
      "high",
      "requested",
      "drone",
      "Operator must verify wind and chemical control checklist before flight.",
      -1.7808,
      37.6288,
      -1.7808,
      37.6288,
      0,
      35,
      null,
      timestamp,
      timestamp
    );

    this.addEvent({
      orderId: "ord-1001",
      channel: "sms",
      title: "Farmer ETA sent",
      message: "Wanjiku received: MavunoAir pickup confirmed. First crate arriving in 48 min."
    });
    this.addEvent({
      orderId: "ord-1001",
      channel: "payment",
      title: "Buyer escrow",
      message: "Kileleshwa Fresh Kitchen escrow payment simulated for KES 3,600."
    });
    this.addEvent({
      orderId: "ord-1003",
      channel: "ussd",
      title: "USSD request",
      message: "Ahero farmer selected same-day sample transfer."
    });
  },

  farmers() {
    return all<Record<string, unknown>>("SELECT * FROM farmers ORDER BY name").map(
      farmerFromRow
    );
  },

  buyers() {
    return all<Record<string, unknown>>("SELECT * FROM buyers ORDER BY name").map(
      buyerFromRow
    );
  },

  vehicles() {
    return all<Record<string, unknown>>("SELECT * FROM vehicles ORDER BY type, name").map(
      vehicleFromRow
    );
  },

  orders(): EnrichedOrder[] {
    const rows = all<Record<string, unknown>>(`
      SELECT * FROM orders ORDER BY created_at DESC
    `);

    return rows.map((row) => this.enrichOrder(orderFromRow(row)));
  },

  order(id: string): EnrichedOrder | null {
    const row = one<Record<string, unknown>>("SELECT * FROM orders WHERE id = ?", [id]);
    return row ? this.enrichOrder(orderFromRow(row)) : null;
  },

  createOrder(order: Order) {
    execute(
      `
      INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        order.id,
        order.type,
        order.farmerId,
        order.buyerId,
        order.item,
        order.quantityKg,
        order.urgency,
        order.status,
        order.recommendedMode,
        order.notes,
        order.pickupLat,
        order.pickupLng,
        order.dropoffLat,
        order.dropoffLng,
        order.distanceKm,
        order.etaMinutes,
        order.simulationStartedAt,
        order.createdAt,
        order.updatedAt
      ]
    );

    return this.order(order.id);
  },

  dispatchOrder(id: string) {
    const timestamp = nowIso();
    execute(
      `
      UPDATE orders
      SET status = 'in_transit',
          simulation_started_at = ?,
          updated_at = ?
      WHERE id = ?
    `,
      [timestamp, timestamp, id]
    );

    this.addEvent({
      orderId: id,
      channel: "dispatch",
      title: "Dispatch started",
      message: `Order ${id.toUpperCase()} is now live on the route board.`
    });

    return this.order(id);
  },

  updateOrderStatus(id: string, status: Order["status"]) {
    execute(
      `
      UPDATE orders SET status = ?, updated_at = ? WHERE id = ?
    `,
      [status, nowIso(), id]
    );
    return this.order(id);
  },

  events(limit = 12) {
    return all<Record<string, unknown>>(
      "SELECT * FROM events ORDER BY created_at DESC LIMIT ?",
      [limit]
    );
  },

  addEvent(input: {
    orderId?: string | null;
    channel: string;
    title: string;
    message: string;
  }) {
    const id = randomUUID();
    execute(
      `
      INSERT INTO events VALUES (?, ?, ?, ?, ?, ?)
    `,
      [
        id,
        input.orderId ?? null,
        input.channel,
        input.title,
        input.message,
        nowIso()
      ]
    );
  },

  overview() {
    const orders = this.orders();
    const activeOrders = orders.filter((order) =>
      ["requested", "quoted", "assigned", "in_transit", "attention"].includes(
        order.status
      )
    );
    const droneOrders = activeOrders.filter((order) =>
      ["drone", "hybrid"].includes(order.recommendedMode)
    );

    const spoilageRiskKg = activeOrders.reduce((total, order) => {
      if (order.type !== "produce_pickup") return total;
      const riskMultiplier = order.urgency === "high" ? 0.18 : 0.08;
      return total + order.quantityKg * riskMultiplier;
    }, 0);

    return {
      activeOrders: activeOrders.length,
      droneEligible: droneOrders.length,
      avgEtaMinutes:
        activeOrders.length === 0
          ? 0
          : Math.round(
              activeOrders.reduce((total, order) => total + order.etaMinutes, 0) /
                activeOrders.length
            ),
      spoilageRiskKg: Math.round(spoilageRiskKg * 10) / 10,
      farmerCount: this.farmers().length,
      vehicleCount: this.vehicles().length
    };
  },

  enrichOrder(order: Order): EnrichedOrder {
    const farmerRow = one<Record<string, unknown>>("SELECT * FROM farmers WHERE id = ?", [
      order.farmerId
    ]);
    const buyerRow = order.buyerId
      ? one<Record<string, unknown>>("SELECT * FROM buyers WHERE id = ?", [
          order.buyerId
        ])
      : null;

    return {
      ...order,
      farmer: farmerRow ? farmerFromRow(farmerRow) : null,
      buyer: buyerRow ? buyerFromRow(buyerRow) : null
    };
  }
};

export { db };
