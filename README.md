<div align="center">
  <img src="public/docs/banner.png" alt="TripSplit — Collaborative Multi-Stop Route & Smart Expense Settlement" width="100%" />

  <h1>TripSplit</h1>
  <p>
    <strong>Collaborative Multi-Stop Travel Planning & Deterministic Group Expense Settlement</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16-1A0F6B?style=for-the-badge&logo=nextdotjs" alt="Next.js" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Turso%20%2F%20libSQL-SQLite-FF8A2A?style=for-the-badge&logo=sqlite&logoColor=white" alt="libSQL" />
    <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  </p>
</div>

---

## 1. Chosen Vertical

**Travel & Collaborative Group FinTech (Consumer Productivity)**

Group trips routinely break down across two disconnected tools: itinerary planning scattered across chat threads and shared expense tracking maintained manually in notes or spreadsheets. Real-world group trips are rarely simple point-to-point journeys—they involve intermediate stops, mixed modes of transport, budgeted multi-day pacing, and members who join late, leave early, or opt out of specific activities. **TripSplit** unifies collaborative multi-stop route planning and deterministic expense settlement into a single mobile-first web workspace.

<p align="center">
  <img src="public/docs/dashboard.png" alt="TripSplit Desktop Route & Settlement Overview" width="100%" />
</p>

---

## 2. Approach and Logic

TripSplit is built around four core engineering principles so that route state, money math, and multi-user edits remain predictable and verifiable:

### A. Deterministic Integer-Paise Expense Engine (Zero LLM Money Math)
* **Minor-Unit Arithmetic:** All monetary amounts are converted to integer minor units (e.g., paise/cents) at ingestion (`toMinorUnits`), eliminating IEEE-754 floating-point rounding drift.
* **Exact Remainder Distribution:** For equal, percentage, and weighted splits, base shares are computed via integer floor division and any remaining minor units are distributed deterministically one unit at a time so `sum(shares) === amountMinor` holds for every expense.
* **Temporal Member Eligibility:** Each member carries an active window (`joinedOn` to `leftOn`). When an expense is logged on `spentOn`, only members active on that date are automatically included (`joinedOn <= spentOn <= leftOn`), protecting late joiners and early leavers from unincurred charges unless explicitly overridden by an admin.

### B. Minimum-Transfer Debt Simplification (Bitmask Dynamic Programming)
* **Net Balance Computation:** For every member $i$, net balance is computed deterministically as $\text{Net}_i = \text{Paid}_i - \text{Consumed}_i$, where $\sum \text{Net}_i = 0$.
* **Optimal Cash-Flow Minimization:** Rather than settling pairwise debts (which leaves circular debts $A \rightarrow B \rightarrow C \rightarrow A$ intact), TripSplit partitions non-zero balances into minimal zero-sum subsets via bitmask dynamic programming (`settleBalances`), guaranteeing the mathematically minimum number of peer-to-peer transfers.

### C. Geographic Corridor & Budget/Time Route Planner
* **Automatic Multi-Stop Synthesis:** When a trip is created with an origin, destination, date range, and optional total budget, `planMultiStopRoute` scales target stops based on trip duration and Haversine distance. When `GEMINI_API_KEY` is configured, it generates a structured multi-stop itinerary; when offline or unconfigured, a deterministic Haversine corridor planner selects intermediate hubs within 180 km of the travel corridor, allocates days proportionally across stops, assigns leg-appropriate travel modes (`train`, `bus`, `car`, `flight`, `bike`, `walk`), and breaks down per-stop and daily budget guidance.
* **Fractional Indexing for Concurrent Route Edits:** Stops are ordered using lexicographical fractional keys (`fractional-indexing`), allowing any member to insert a stop between two existing stops or drag-and-drop reorder without re-indexing the table.

### D. Real-Time Multi-User Collaboration & Optimistic Concurrency
* **Session-Token Identity:** Users create or join trips via a 6-character code (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) backed by an HTTP-only session cookie—removing signup friction on mobile devices during active travel.
* **Live Sync & Conflict Protection:** Mutations broadcast Server-Sent Events (SSE) to connected clients while optimistic version checks (`409 CONFLICT`) prevent silent overwrites when two members edit simultaneously.

---

## 3. How the Solution Works

1. **Create or Join a Trip:**
   * The Trip Admin enters trip details (name, origin, destination, start/end dates, currency, optional planned budget, and optional UPI ID).
   * TripSplit initializes the multi-stop route with time and budget allocations per stop and generates a unique 6-character invite code.
   * Friends join on any device via the join code or direct link; their join date is recorded automatically.
2. **Collaborate on the Multi-Stop Route (`Route` Tab):**
   * Members view the interactive Leaflet/OpenStreetMap route, edit arrival/departure times, adjust stay durations, switch per-leg travel modes, insert intermediate stops, and inspect curated/AI local sightseeing & food guides.
3. **Track Shared Expenses (`Expenses` Tab):**
   * Any member can log fixed (pre-booked hotels/tickets) or dynamic (meals, cabs, activities) expenses in 3 taps using Equal, Exact, Percentage, or Share splits, including foreign-currency entries converted to the trip's base currency.
4. **Monitor Live Running Balances (`Balances` Tab):**
   * Displays real-time net balances (who is owed vs. who owes), raw pairwise debts vs. simplified transfers, and member activity logs.
5. **Close Trip, Settle & Export PDF (`Summary` Tab):**
   * The Trip Admin closes the trip to lock edits and finalize the settlement plan.
   * Members settle via 1-tap `upi://pay` deep links, scannable UPI QR codes, or WhatsApp summaries, and mark transfers as **Settled**.
   * Closing the trip unlocks **Download PDF Report**, generating a multi-section PDF containing KPIs, minimized transfers, paid-vs-consumed tables, category/day-wise breakdowns, route schedule, and the full itemized expense ledger.
   * Trip Admins can also permanently delete a trip and all associated records at any time.

---

## 4. Mobile Experience

Here are some screenshots of the web app when opened in mobile phone (Used: Samsung Galaxy M47 5G )

<div align="center">
  <table>
    <tr>
      <td align="center" width="25%">
        <img src="public/docs/mobile-home.jpg" alt="Mobile Home & Trip Creation" width="100%" /><br />
        <sub><strong>Trip Creation & Join</strong></sub>
      </td>
      <td align="center" width="25%">
        <img src="public/docs/mobile-route.jpg" alt="Mobile Multi-Stop Route & Map" width="100%" /><br />
        <sub><strong>Multi-Stop Route & Map</strong></sub>
      </td>
      <td align="center" width="25%">
        <img src="public/docs/mobile-expenses.jpg" alt="Mobile Expense Splitting" width="100%" /><br />
        <sub><strong>Smart Expense Splitting</strong></sub>
      </td>
      <td align="center" width="25%">
        <img src="public/docs/mobile-settlement.jpg" alt="Mobile Settlement & PDF Export" width="100%" /><br />
        <sub><strong>Settlement & PDF Export</strong></sub>
      </td>
    </tr>
  </table>
</div>

---

## 5. Assumptions Made

* **Authentication & Identity:** To keep onboarding friction-free for group trips on mobile phones, member identity is bound to a cryptographically random HTTP-only browser cookie (`tripsplit_session`) paired with a per-trip display name, rather than requiring OAuth or email/password registration.
* **Single Payer per Expense Entry:** Each expense record assumes one primary payer (`paidBy`) who fronted the bill, split across one or more eligible participants; split-payment bills (two people swiping cards at the same restaurant) are modeled as two separate expense entries.
* **Date-Granularity Eligibility:** Late-joiner (`joinedOn`) and early-leaver (`leftOn`) rules operate at `YYYY-MM-DD` calendar-day granularity in the trip's local date timeline, with an explicit admin override toggle for shared pre-bookings (e.g., advance hotel deposits).
* **Deterministic Settlement Scope:** Bitmask DP exact settlement is optimized for typical group trip sizes (up to ~16 active participants) and falls back cleanly to greedy two-pointer matching for larger groups, keeping settlement computation instantaneous on serverless runtimes.
* **Budget & Time Allocations as Planning Guidance:** Per-stop day distributions and category budget splits generated during trip creation act as editable itinerary notes (`stops.notes` and `stayMinutes`) and never alter actual recorded expense balances.

---

## 6. Tech Stack & Local Setup

* **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Recharts, Leaflet, QRCode.react
* **Backend & Database:** Next.js Route Handlers, Server-Sent Events (SSE), Turso / libSQL (`@libsql/client`), Zod

```bash
git clone [https://github.com/brajendra-hub/tripsplit.git](https://github.com/brajendra-hub/tripsplit.git)
cd tripsplit
npm install --legacy-peer-deps
npm run dev