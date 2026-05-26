# MavunoAir

MavunoAir is a hackathon-ready prototype for rural agri-logistics: farmers request produce pickup, input delivery, or drone services through USSD/SMS, while dispatchers coordinate drones and ground vehicles from a live dashboard.

## Stack

- Frontend: Next.js dashboard
- Backend: Node.js + Express
- Database: SQLite using Node 24's built-in `node:sqlite`
- Maps: Leaflet + OpenStreetMap
- Realtime: WebSocket telemetry
- Africa's Talking: USSD, SMS, and Payments webhook stubs

## Quick Start

```bash
npm install
npm run dev
```

Then open:

- Dashboard: http://localhost:3001
- API health: http://localhost:4000/health

## Hackathon Demo Flow

1. Farmer requests pickup or delivery from a feature phone using USSD.
2. Backend scores the request and recommends drone, ground, or hybrid dispatch.
3. Dispatcher assigns a vehicle and tracks movement on the map.
4. Farmer and buyer receive SMS-style status updates.
5. Payment events can be simulated through the Africa's Talking webhook endpoints.

## Useful API Endpoints

- `GET /health`
- `GET /api/overview`
- `GET /api/orders`
- `POST /api/orders`
- `POST /api/orders/:id/dispatch`
- `POST /api/at/ussd`
- `POST /api/at/sms`
- `POST /api/at/payments`
