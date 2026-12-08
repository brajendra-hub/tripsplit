<div align="center">
  <img src="public/docs/banner.png" alt="TripSplit — Collaborative Multi-Stop Route & Smart Expense Settlement" width="100%" />

  <h1>TripSplit</h1>
  <p>
    <strong>Collaborative Multi-Stop Travel Planning & Deterministic Group Expense Settlement</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16-1A0F6B?style=for-the-badge&logo=nextdotjs" alt="Next.js" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/SQLite%20%2F%20Turso-libSQL-FF8A2A?style=for-the-badge&logo=sqlite&logoColor=white" alt="libSQL" />
    <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  </p>
</div>

---

## Overview

**TripSplit** solves the twin friction points of group travel: **collaborative multi-stop route planning** and **fair, exact expense splitting**. Groups create a shared trip in seconds—no password signup required—invite friends via a 6-character join code, plan intermediate stops with custom travel modes and budget/time allocations, log shared expenses in real time, and settle up with the minimum number of transfers.

<p align="center">
  <img src="public/docs/dashboard.png" alt="TripSplit Route & Expense Workspace" width="100%" />
</p>

---

## Key Features

### 1. Collaborative Multi-Stop Route & Time/Budget Planner
* **Smart Route Generation:** Automatically plans logical geographic intermediate hubs between origin and destination (e.g., *Jammu → Amritsar → Delhi → Agra → Bhopal → Nagpur → Hyderabad*) and distributes days, arrival/departure windows, and per-stop budget estimates across the itinerary.
* **Live Route Editing:** Add, insert between stops, reorder, edit stay durations/notes, or remove stops using fractional indexing (`fractional-indexing`) with instant synchronization across all connected group members via Server-Sent Events (SSE).
* **Custom Travel Modes:** Assign `Car`, `Bus`, `Train`, `Flight`, `Bike`, or `Walk` per leg of the journey.
* **Interactive Map & Stop Guides:** OpenStreetMap / Leaflet route visualization paired with curated and Gemini-assisted local highlights, food recommendations, and travel tips.

### 2. Deterministic Integer-Paise Expense Engine
* **Zero Floating-Point Drift:** All monetary calculations run in integer minor units (paise/cents) with deterministic largest-remainder cent distribution so every split sums strictly to the exact expense total.
* **Flexible Split Modes:** Supports **Equal**, **Custom Exact Amounts**, **Percentages**, and **Shares/Weights**, plus **Fixed vs. Dynamic** expense tagging and multi-currency conversion (`INR`, `USD`, `EUR`, `GBP`, `AED`, `SGD`, `THB`, `JPY`).
* **Late-Joiner & Early-Leaver Fairness:** Automatically evaluates member active dates (`joinedOn` – `leftOn`) against each expense's `spentOn` date while allowing explicit overrides when needed.

### 3. Minimum-Transfer Settlement & End-of-Trip PDF Report
* **Bitmask DP Optimal Debt Simplification:** Reduces complex multi-person debt graphs into the mathematically minimum number of peer-to-peer transfers while preserving exact net balances.
* **1-Tap UPI & WhatsApp Settlement:** Generates deep-linked `upi://pay` buttons, scannable UPI QR codes, payment status tracking (`Mark Paid` / `Settled`), and formatted WhatsApp summaries.
* **Official Settled PDF Export:** Closing a trip locks expenses and unlocks a downloadable multi-section **Settled Trip PDF Report** containing KPIs, minimized transfers, member paid-vs-consumed breakdown, category/day-wise summaries, route schedule, and the full itemized expense ledger.
* **Role-Based Admin Controls:** Trip Admins can close/reopen trips, manage member join/exit dates, or permanently delete a trip and all associated records.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js (App Router), React 19, TypeScript |
| **Styling & UI** | Tailwind CSS, Lucide Icons, Recharts, QRCode.react |
| **Maps & Routing** | Leaflet / OpenStreetMap, Haversine Corridor Planner, Gemini API (optional) |
| **State & Realtime** | TanStack React Query, Server-Sent Events (SSE) |
| **Database** | SQLite / Turso (`@libsql/client`) with automatic schema bootstrapping |
| **Validation & Math** | Zod, Fractional Indexing, Bitmask DP Settlement Engine |

---

## Local Setup & Running

### 1. Clone & Install
```bash
git clone [https://github.com/](https://github.com/)<YOUR_USERNAME>/<YOUR_REPO_NAME>.git
cd <YOUR_REPO_NAME>
npm install --legacy-peer-deps