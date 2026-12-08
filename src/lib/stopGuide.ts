import { z } from "zod";
import type { TravelMode } from "./engine";
import { getKnownPlaces, resolvePlaceCoordinates } from "./cityCoords";
import type { StopGuide } from "./tripService";

const StopGuideSchema = z.object({
  estimatedTravelFromPrev: z.string().min(1),
  bestTimeToVisit: z.string().min(1),
  placesToVisit: z.array(z.string().min(1)).min(1).max(5),
  localFood: z.array(z.string().min(1)).min(1).max(5),
  quickTip: z.string().min(1),
});

const PlannedStopSchema = z.object({
  name: z.string().min(1),
  daysAllocated: z.number().int().min(1),
  modeToNext: z.enum(["car", "bus", "train", "flight", "bike", "walk"]),
  budgetSharePercent: z.number().min(1).max(80),
  highlight: z.string().min(1),
  estimatedTravelFromPrev: z.string().min(1),
  bestTimeToVisit: z.string().min(1),
  placesToVisit: z.array(z.string().min(1)).min(1).max(4),
  localFood: z.array(z.string().min(1)).min(1).max(4),
  quickTip: z.string().min(1),
});

const PlannedRouteResponseSchema = z.object({
  stops: z.array(PlannedStopSchema).min(2).max(10),
});

export interface PlannedRouteStop {
  name: string;
  lat: number | null;
  lng: number | null;
  arriveAt: string;
  departAt: string;
  stayMinutes: number;
  notes: string;
  modeToNext: TravelMode;
  aiGuide: StopGuide;
}

const CURATED_GUIDES: Record<string, Omit<StopGuide, "source">> = {
  jammu: {
    estimatedTravelFromPrev: "Trip starting hub",
    bestTimeToVisit: "Oct – Mar (Pleasant daytime)",
    placesToVisit: ["Raghunath Temple", "Bahu Fort & Bagh-e-Bahu", "Amar Mahal Palace"],
    localFood: ["Rajma Chawal with Anardana", "Kaladi Kulcha", "Sund Panjeeri"],
    quickTip: "Start early from Jammu Tawi for smooth onward rail or highway connections.",
  },
  amritsar: {
    estimatedTravelFromPrev: "3.5–4.5 hrs by train/road from Jammu",
    bestTimeToVisit: "Early morning & Wagah sunset",
    placesToVisit: ["Golden Temple (Harmandir Sahib)", "Jallianwala Bagh", "Partition Museum"],
    localFood: ["Amritsari Kulcha & Chole", "Peda Lassi", "Makki di Roti & Sarson da Saag"],
    quickTip: "Visit Golden Temple before 6 AM for serene darshan and shorter queues.",
  },
  delhi: {
    estimatedTravelFromPrev: "6–8 hrs overnight Shatabdi/sleeper train",
    bestTimeToVisit: "Oct – Mar (Crisp mornings)",
    placesToVisit: ["Humayun's Tomb", "Qutub Minar", "Lodhi Art District"],
    localFood: ["Paranthe Wali Gali", "Chole Bhature", "Kulfi at India Gate"],
    quickTip: "Use Delhi Metro Yellow/Airport Line to move between hubs cheaply.",
  },
  agra: {
    estimatedTravelFromPrev: "2–3 hrs by express train from Delhi",
    bestTimeToVisit: "Sunrise at Taj Mahal",
    placesToVisit: ["Taj Mahal", "Agra Fort", "Mehtab Bagh Sunset Point"],
    localFood: ["Bedai & Jalebi", "Agra Petha", "Mughlai Paratha"],
    quickTip: "Book Taj Mahal entry online the night before and remember it is closed on Fridays.",
  },
  jaipur: {
    estimatedTravelFromPrev: "4.5–5 hrs by train from Delhi",
    bestTimeToVisit: "Early morning & sunset",
    placesToVisit: ["Amber Fort", "Hawa Mahal", "Nahargarh Fort Sunset"],
    localFood: ["Dal Baati Churma", "Pyaaz Kachori at Rawat", "Lassi at Lassiwala"],
    quickTip: "Buy a composite monument ticket at Amber Fort to save on entry fees.",
  },
  ajmer: {
    estimatedTravelFromPrev: "2–2.5 hrs by cab from Jaipur",
    bestTimeToVisit: "Morning / Late afternoon",
    placesToVisit: ["Ajmer Sharif Dargah", "Ana Sagar Lake", "Adhai Din Ka Jhonpra"],
    localFood: ["Kadhi Kachori", "Sohan Halwa", "Mawa Kachori"],
    quickTip: "Park near Ana Sagar promenade and take an e-rickshaw to the Dargah.",
  },
  pushkar: {
    estimatedTravelFromPrev: "30–40 mins via Nag Pahar ghat road",
    bestTimeToVisit: "Golden hour at the Ghats",
    placesToVisit: ["Pushkar Lake & Ghats", "Savitri Mata Ropeway", "Brahma Temple"],
    localFood: ["Malpua", "Falafel wraps near Varaha Ghat", "Rose Gulkand Lassi"],
    quickTip: "Renting scooters makes looping Pushkar Lake and Savitri foothills effortless.",
  },
  udaipur: {
    estimatedTravelFromPrev: "5–6 hrs scenic highway bus/cab",
    bestTimeToVisit: "Evening boat hours (4–7 PM)",
    placesToVisit: ["City Palace", "Lake Pichola Boat Ride", "Ambrai Ghat"],
    localFood: ["Mirchi Bada", "Mewari Thali", "Kesar Chai overlooking Pichola"],
    quickTip: "Book the sunset boat from Rameshwar Ghat early to skip the queue.",
  },
  bhopal: {
    estimatedTravelFromPrev: "6–7 hrs by express train via Jhansi",
    bestTimeToVisit: "Late afternoon along Upper Lake",
    placesToVisit: ["Bhojtal (Upper Lake)", "Sanchi Stupa Day Trip", "Tribal Museum"],
    localFood: ["Bhopali Poha Jalebi", "Suleimani Chai", "Rogan Josh / Bhopali Gosht Korma"],
    quickTip: "Combine Sanchi Stupa and Udayagiri Caves in a single half-day local cab loop.",
  },
  nagpur: {
    estimatedTravelFromPrev: "5.5–6.5 hrs by train from Bhopal",
    bestTimeToVisit: "Morning & evening lakeside",
    placesToVisit: ["Deekshabhoomi", "Futala Lake", "Sitabuldi Fort"],
    localFood: ["Saoji Curry", "Tarri Poha", "Orange Barfi"],
    quickTip: "Nagpur is India's Zero-Mile rail hub—great for budget overnight trains south.",
  },
  hyderabad: {
    estimatedTravelFromPrev: "8–9 hrs overnight train from Nagpur",
    bestTimeToVisit: "Evening around Charminar & Hussain Sagar",
    placesToVisit: ["Charminar & Laad Bazaar", "Golconda Fort", "Chowmahalla Palace"],
    localFood: ["Hyderabadi Dum Biryani", "Irani Chai & Osmania Biscuits", "Double Ka Meetha"],
    quickTip: "Visit Golconda Fort at 3:30 PM to catch the sunset and evening light show.",
  },
  goa: {
    estimatedTravelFromPrev: "1–1.5 hrs flight / overnight train",
    bestTimeToVisit: "Nov – Feb (Breezy evenings)",
    placesToVisit: ["Fontainhas Latin Quarter", "Chapora Fort", "Palolem Cove"],
    localFood: ["Fish Curry Rice", "Bebinca", "Prawn Balchao"],
    quickTip: "North & South Goa are 2+ hours apart—group stays by zone.",
  },
  manali: {
    estimatedTravelFromPrev: "10–12 hrs overnight Volvo from Delhi",
    bestTimeToVisit: "Morning clear skies",
    placesToVisit: ["Solang Valley", "Old Manali Cafes", "Atal Tunnel Sissu"],
    localFood: ["Siddu with ghee", "Himachali Dham", "Trout fry"],
    quickTip: "Carry light layers even in summer; mountain weather turns fast after 4 PM.",
  },
};

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffDaysInclusive(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

function formatBudgetAmount(amountMajor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(Math.round(amountMajor));
  } catch {
    return `${currency} ${Math.round(amountMajor)}`;
  }
}

function buildFallbackGuide(
  stopName: string,
  prevStopName: string | null,
  modeFromPrev: TravelMode | null
): StopGuide {
  const key = stopName.trim().toLowerCase();
  for (const [city, guide] of Object.entries(CURATED_GUIDES)) {
    if (key.includes(city)) {
      return { ...guide, source: "curated" };
    }
  }
  return {
    estimatedTravelFromPrev: prevStopName
      ? `Via ${modeFromPrev ?? "train"} from ${prevStopName}`
      : "Trip starting hub",
    bestTimeToVisit: "Morning & late afternoon",
    placesToVisit: [
      `${stopName} Heritage Old Town`,
      `${stopName} Central Bazaar & Landmark`,
      `${stopName} Scenic Sunset Point`,
    ],
    localFood: [
      `${stopName} Regional Thali`,
      "Popular local street snacks & chai",
      "Traditional regional sweet",
    ],
    quickTip: "Book intercity tickets early and use local transit passes for sightseeing.",
    source: "curated",
  };
}

/**
 * Generates a realistic multi-stop route with time & budget allocation between origin and destination.
 * Uses Gemini when GEMINI_API_KEY is available and falls back to a geographic corridor planner
 * so long multi-day trips (e.g. Jammu -> Hyderabad, 24 days, ₹40k) include meaningful intermediate stops.
 */
export async function planMultiStopRoute(params: {
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  plannedBudgetMajor: number | null;
  initialTravelMode: TravelMode;
}): Promise<PlannedRouteStop[]> {
  const totalDays = diffDaysInclusive(params.startDate, params.endDate);
  const [originCoords, destCoords] = await Promise.all([
    resolvePlaceCoordinates(params.origin),
    resolvePlaceCoordinates(params.destination),
  ]);

  const directKm =
    originCoords && destCoords ? haversineKm(originCoords, destCoords) : 0;

  // Target stop count scales with trip duration and distance (between 2 and 7 stops)
  const targetStopCount =
    totalDays <= 2 && directKm < 350
      ? 2
      : Math.min(7, Math.max(3, Math.min(Math.floor(totalDays / 3) + 1, Math.round(directKm / 320) + 2)));

  // 1. Try Gemini route planner if API key is configured and trip warrants intermediate stops
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey && targetStopCount > 2) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6500);

      const budgetContext =
        params.plannedBudgetMajor && params.plannedBudgetMajor > 0
          ? `Total group budget is ${params.plannedBudgetMajor} ${params.baseCurrency}. Allocate realistic budgetSharePercent across stops summing to 100.`
          : `Allocate realistic budgetSharePercent across stops summing to 100.`;

      const prompt = `Plan a realistic ${totalDays}-day multi-stop travel route from "${params.origin}" to "${params.destination}" starting with ${params.initialTravelMode}.
Include ${targetStopCount - 2} logical geographic intermediate stops along the route (so total stops = ${targetStopCount}, starting at "${params.origin}" and ending at "${params.destination}").
The sum of daysAllocated across all stops MUST equal ${totalDays}.
${budgetContext}
Return strictly valid JSON:
{
  "stops": [
    {
      "name": "City Name",
      "daysAllocated": 3,
      "modeToNext": "train",
      "budgetSharePercent": 15,
      "highlight": "1-line focus for time & money use here",
      "estimatedTravelFromPrev": "e.g. 6 hrs overnight train from Jammu",
      "bestTimeToVisit": "short string",
      "placesToVisit": ["place 1", "place 2", "place 3"],
      "localFood": ["food 1", "food 2", "food 3"],
      "quickTip": "1 practical budget/time tip"
    }
  ]
}`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.35,
              responseMimeType: "application/json",
            },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = PlannedRouteResponseSchema.safeParse(JSON.parse(rawText));
          if (parsed.success && parsed.data.stops.length >= 2) {
            const rawStops = parsed.data.stops;
            // Normalize days to sum strictly to totalDays
            const rawDaySum = rawStops.reduce((acc, s) => acc + s.daysAllocated, 0);
            const normalizedDays = rawStops.map((s) =>
              Math.max(1, Math.round((s.daysAllocated / Math.max(1, rawDaySum)) * totalDays))
            );
            let dayDelta = totalDays - normalizedDays.reduce((a, b) => a + b, 0);
            let idx = 0;
            while (dayDelta !== 0 && idx < 50) {
              const targetIdx = idx % normalizedDays.length;
              if (dayDelta > 0) {
                normalizedDays[targetIdx] += 1;
                dayDelta -= 1;
              } else if (normalizedDays[targetIdx] > 1) {
                normalizedDays[targetIdx] -= 1;
                dayDelta += 1;
              }
              idx += 1;
            }

            const totalPct = rawStops.reduce((acc, s) => acc + s.budgetSharePercent, 0) || 100;
            const resolvedCoords = await Promise.all(
              rawStops.map((s, i) =>
                i === 0
                  ? Promise.resolve(originCoords)
                  : i === rawStops.length - 1
                  ? Promise.resolve(destCoords)
                  : resolvePlaceCoordinates(s.name)
              )
            );

            let dayCursor = 0;
            return rawStops.map((s, i) => {
              const daysHere = normalizedDays[i];
              const arrDate = addDaysIso(params.startDate, dayCursor);
              const depDate = addDaysIso(params.startDate, Math.max(dayCursor, dayCursor + daysHere - 1));
              dayCursor += daysHere;

              const shareRatio = s.budgetSharePercent / totalPct;
              const allocatedBudget =
                params.plannedBudgetMajor && params.plannedBudgetMajor > 0
                  ? params.plannedBudgetMajor * shareRatio
                  : null;
              const budgetNote = allocatedBudget
                ? `Est. Budget: ${formatBudgetAmount(allocatedBudget, params.baseCurrency)} (~${formatBudgetAmount(
                    allocatedBudget / daysHere,
                    params.baseCurrency
                  )}/day · Stay 40%, Transit 30%, Food/Activities 30%). `
                : "";

              return {
                name: i === 0 ? params.origin : i === rawStops.length - 1 ? params.destination : s.name,
                lat: resolvedCoords[i]?.lat ?? null,
                lng: resolvedCoords[i]?.lng ?? null,
                arriveAt: `${arrDate}T09:00`,
                departAt: `${depDate}T18:00`,
                stayMinutes: daysHere * 24 * 60,
                notes: `${daysHere} ${daysHere === 1 ? "day" : "days"} · ${budgetNote}${s.highlight}`,
                modeToNext: i === rawStops.length - 1 ? "car" : s.modeToNext,
                aiGuide: {
                  estimatedTravelFromPrev: s.estimatedTravelFromPrev,
                  bestTimeToVisit: s.bestTimeToVisit,
                  placesToVisit: s.placesToVisit,
                  localFood: s.localFood,
                  quickTip: s.quickTip,
                  source: "gemini",
                },
              };
            });
          }
        }
      }
    } catch {
      // Fall through to deterministic geographic corridor planner
    }
  }

  // 2. Deterministic Geographic Corridor Planner (Offline / Fallback)
  const chosenStopNames: string[] = [params.origin];

  if (originCoords && destCoords && targetStopCount > 2) {
    const known = getKnownPlaces();
    const seenKeys = new Set<string>([
      params.origin.trim().toLowerCase(),
      params.destination.trim().toLowerCase(),
    ]);

    // Deduplicate aliases like "new delhi" / "delhi"
    const canonicalCandidates: Array<{ name: string; lat: number; lng: number; proj: number }> = [];
    const seenCoords = new Set<string>([
      `${originCoords.lat.toFixed(1)},${originCoords.lng.toFixed(1)}`,
      `${destCoords.lat.toFixed(1)},${destCoords.lng.toFixed(1)}`,
    ]);

    const abLat = destCoords.lat - originCoords.lat;
    const abLng = destCoords.lng - originCoords.lng;
    const abLenSq = abLat * abLat + abLng * abLng;

    if (abLenSq > 0.01) {
      for (const [key, coords] of Object.entries(known)) {
        if (seenKeys.has(key) || key === "new delhi" || key === "bangalore" || key === "iit patna") {
          continue;
        }
        const coordKey = `${coords.lat.toFixed(1)},${coords.lng.toFixed(1)}`;
        if (seenCoords.has(coordKey)) continue;

        const apLat = coords.lat - originCoords.lat;
        const apLng = coords.lng - originCoords.lng;
        const t = (apLat * abLat + apLng * abLng) / abLenSq;

        // Must lie strictly between 12% and 88% along the corridor
        if (t < 0.12 || t > 0.88) continue;

        const projLat = originCoords.lat + t * abLat;
        const projLng = originCoords.lng + t * abLng;
        const detourKm = haversineKm(coords, { lat: projLat, lng: projLng });

        // Keep hubs within ~180 km of the direct corridor
        if (detourKm <= 180) {
          seenCoords.add(coordKey);
          const titleCase = key
            .split(" ")
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ");
          canonicalCandidates.push({
            name: titleCase,
            lat: coords.lat,
            lng: coords.lng,
            proj: t,
          });
        }
      }
    }

    canonicalCandidates.sort((a, b) => a.proj - b.proj);

    const neededIntermediate = targetStopCount - 2;
    if (canonicalCandidates.length > 0) {
      // Pick evenly spaced corridor cities along progress t
      for (let slot = 1; slot <= neededIntermediate; slot++) {
        const idealT = slot / (neededIntermediate + 1);
        let bestIdx = -1;
        let bestDiff = Infinity;
        for (let i = 0; i < canonicalCandidates.length; i++) {
          if (chosenStopNames.includes(canonicalCandidates[i].name)) continue;
          const diff = Math.abs(canonicalCandidates[i].proj - idealT);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestIdx = i;
          }
        }
        if (bestIdx !== -1) {
          chosenStopNames.push(canonicalCandidates[bestIdx].name);
        }
      }
    }
  }

  chosenStopNames.push(params.destination);

  // Distribute totalDays proportionally across stops (giving anchor stops slightly more days)
  const count = chosenStopNames.length;
  const weights = chosenStopNames.map((_, idx) =>
    idx === 0 || idx === count - 1 ? 1.35 : 1.0
  );
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const dayAllocations = weights.map((w) =>
    Math.max(1, Math.round((w / weightSum) * totalDays))
  );

  let dayDiff = totalDays - dayAllocations.reduce((a, b) => a + b, 0);
  let adjustCursor = 0;
  while (dayDiff !== 0 && adjustCursor < 100) {
    const target = adjustCursor % count;
    if (dayDiff > 0) {
      dayAllocations[target] += 1;
      dayDiff -= 1;
    } else if (dayAllocations[target] > 1) {
      dayAllocations[target] -= 1;
      dayDiff += 1;
    }
    adjustCursor += 1;
  }

  const resolvedAll = await Promise.all(
    chosenStopNames.map((name, idx) =>
      idx === 0
        ? Promise.resolve(originCoords)
        : idx === count - 1
        ? Promise.resolve(destCoords)
        : resolvePlaceCoordinates(name)
    )
  );

  let dayCursor = 0;
  return chosenStopNames.map((name, idx) => {
    const daysHere = dayAllocations[idx];
    const arrDate = addDaysIso(params.startDate, dayCursor);
    const depDate = addDaysIso(
      params.startDate,
      Math.max(dayCursor, dayCursor + daysHere - 1)
    );
    dayCursor += daysHere;

    const prevName = idx > 0 ? chosenStopNames[idx - 1] : null;
    const nextCoords = idx < count - 1 ? resolvedAll[idx + 1] : null;
    const currCoords = resolvedAll[idx];
    const legKm =
      currCoords && nextCoords ? Math.round(haversineKm(currCoords, nextCoords)) : null;

    const modeToNext: TravelMode =
      idx === count - 1
        ? "car"
        : idx === 0
        ? params.initialTravelMode
        : legKm !== null && legKm > 300
        ? "train"
        : legKm !== null && legKm > 120
        ? "bus"
        : "car";

    const prevMode: TravelMode | null =
      idx === 0 ? null : idx === 1 ? params.initialTravelMode : "train";

    const guide = buildFallbackGuide(name, prevName, prevMode);

    let budgetNote = "";
    if (params.plannedBudgetMajor && params.plannedBudgetMajor > 0) {
      const stopBudget = (params.plannedBudgetMajor * daysHere) / totalDays;
      const dailyBudget = stopBudget / daysHere;
      const stayAlloc = stopBudget * 0.4;
      const transitAlloc = stopBudget * 0.3;
      const foodActAlloc = stopBudget * 0.3;
      budgetNote = ` · Est. Budget: ${formatBudgetAmount(
        stopBudget,
        params.baseCurrency
      )} (${formatBudgetAmount(dailyBudget, params.baseCurrency)}/day — Stay ~${formatBudgetAmount(
        stayAlloc,
        params.baseCurrency
      )}, Transit ~${formatBudgetAmount(
        transitAlloc,
        params.baseCurrency
      )}, Food/Sightseeing ~${formatBudgetAmount(foodActAlloc, params.baseCurrency)})`;
    }

    const legInfo =
      idx < count - 1 && legKm
        ? ` · Next leg to ${chosenStopNames[idx + 1]}: ~${legKm} km by ${modeToNext}`
        : "";

    return {
      name,
      lat: currCoords?.lat ?? null,
      lng: currCoords?.lng ?? null,
      arriveAt: `${arrDate}T09:00`,
      departAt: `${depDate}T18:00`,
      stayMinutes: daysHere * 24 * 60,
      notes: `${daysHere} ${daysHere === 1 ? "day" : "days"} planned${budgetNote}${legInfo}`,
      modeToNext,
      aiGuide: guide,
    };
  });
}

export async function generateStopGuide(params: {
  stopName: string;
  previousStopName: string | null;
  modeFromPrev: string | null;
}): Promise<StopGuide> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (apiKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      const prompt = `Return strictly valid JSON (no markdown fences) for a traveler visiting "${params.stopName}"${
        params.previousStopName
          ? ` arriving from "${params.previousStopName}" via ${params.modeFromPrev ?? "road"}`
          : ""
      }.
Schema:
{
  "estimatedTravelFromPrev": "short string e.g. '4.5 hrs by train from Delhi'",
  "bestTimeToVisit": "short string",
  "placesToVisit": ["3 concise place names"],
  "localFood": ["3 concise must-try local foods"],
  "quickTip": "1 practical travel tip"
}`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.4,
              responseMimeType: "application/json",
            },
          }),
          signal: controller.signal,
        }
      );

      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = StopGuideSchema.safeParse(JSON.parse(rawText));
          if (parsed.success) {
            return { ...parsed.data, source: "gemini" };
          }
        }
      }
    } catch {
      // Graceful fallback below
    }
  }

  return buildFallbackGuide(
    params.stopName,
    params.previousStopName,
    (params.modeFromPrev as TravelMode | null) ?? null
  );
}