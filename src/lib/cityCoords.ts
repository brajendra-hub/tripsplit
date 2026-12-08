export interface Coordinates {
  lat: number;
  lng: number;
}

const KNOWN_PLACES: Record<string, Coordinates> = {
  jammu: { lat: 32.7266, lng: 74.857 },
  katra: { lat: 32.9915, lng: 74.9318 },
  srinagar: { lat: 34.0837, lng: 74.7973 },
  pathankot: { lat: 32.2643, lng: 75.6421 },
  amritsar: { lat: 31.634, lng: 74.8723 },
  jalandhar: { lat: 31.326, lng: 75.5762 },
  ludhiana: { lat: 30.901, lng: 75.8573 },
  chandigarh: { lat: 30.7333, lng: 76.7794 },
  delhi: { lat: 28.6139, lng: 77.209 },
  "new delhi": { lat: 28.6139, lng: 77.209 },
  neemrana: { lat: 27.9889, lng: 76.3883 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  ajmer: { lat: 26.4499, lng: 74.6399 },
  pushkar: { lat: 26.4897, lng: 74.5511 },
  udaipur: { lat: 24.5854, lng: 73.7125 },
  jodhpur: { lat: 26.2389, lng: 73.0243 },
  jaisalmer: { lat: 26.9157, lng: 70.9083 },
  bikaner: { lat: 28.0229, lng: 73.3119 },
  chittorgarh: { lat: 24.8887, lng: 74.6269 },
  ranthambore: { lat: 26.0173, lng: 76.5026 },
  "mount abu": { lat: 24.5926, lng: 72.7156 },
  agra: { lat: 27.1767, lng: 78.0081 },
  mathura: { lat: 27.4924, lng: 77.6737 },
  gwalior: { lat: 26.2183, lng: 78.1828 },
  jhansi: { lat: 25.4484, lng: 78.5685 },
  orchha: { lat: 25.3519, lng: 78.6419 },
  khajuraho: { lat: 24.8318, lng: 79.9199 },
  bhopal: { lat: 23.2599, lng: 77.4126 },
  sanchi: { lat: 23.4873, lng: 77.7418 },
  pachmarhi: { lat: 22.4674, lng: 78.4346 },
  indore: { lat: 22.7196, lng: 75.8577 },
  ujjain: { lat: 23.1765, lng: 75.7885 },
  nagpur: { lat: 21.1458, lng: 79.0882 },
  pench: { lat: 21.7667, lng: 79.3167 },
  aurangabad: { lat: 19.8762, lng: 75.3433 },
  nashik: { lat: 19.9975, lng: 73.7898 },
  patna: { lat: 25.5941, lng: 85.1376 },
  bihta: { lat: 25.5546, lng: 84.8686 },
  "iit patna": { lat: 25.5356, lng: 84.8513 },
  rajgir: { lat: 25.0252, lng: 85.4176 },
  nalanda: { lat: 25.1357, lng: 85.4439 },
  bodhgaya: { lat: 24.6961, lng: 84.9913 },
  lucknow: { lat: 26.8467, lng: 80.9462 },
  kanpur: { lat: 26.4499, lng: 80.3319 },
  prayagraj: { lat: 25.4358, lng: 81.8463 },
  kasol: { lat: 32.01, lng: 77.315 },
  dharamshala: { lat: 32.219, lng: 76.3234 },
  mcleodganj: { lat: 32.2426, lng: 76.3213 },
  nainital: { lat: 29.3919, lng: 79.4542 },
  mussoorie: { lat: 30.4598, lng: 78.0644 },
  lonavala: { lat: 18.7557, lng: 73.4091 },
  hampi: { lat: 15.335, lng: 76.46 },
  mysore: { lat: 12.2958, lng: 76.6394 },
  alleppey: { lat: 9.4981, lng: 76.3388 },
  pondicherry: { lat: 11.9416, lng: 79.8083 },
  shillong: { lat: 25.5788, lng: 91.8933 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  goa: { lat: 15.2993, lng: 74.124 },
  panaji: { lat: 15.4909, lng: 73.8278 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  manali: { lat: 32.2432, lng: 77.1892 },
  shimla: { lat: 31.1048, lng: 77.1734 },
  leh: { lat: 34.1526, lng: 77.5771 },
  rishikesh: { lat: 30.0869, lng: 78.2676 },
  varanasi: { lat: 25.3176, lng: 82.9739 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  secunderabad: { lat: 17.4399, lng: 78.4983 },
  warangal: { lat: 17.9689, lng: 79.5941 },
  vijayawada: { lat: 16.5062, lng: 80.648 },
  visakhapatnam: { lat: 17.6868, lng: 83.2185 },
  pune: { lat: 18.5204, lng: 73.8567 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  munnar: { lat: 10.0889, lng: 77.0595 },
  ooty: { lat: 11.4102, lng: 76.695 },
  coorg: { lat: 12.3375, lng: 75.8069 },
  darjeeling: { lat: 27.041, lng: 88.2663 },
  gangtok: { lat: 27.3314, lng: 88.6138 },
  london: { lat: 51.5072, lng: -0.1276 },
  paris: { lat: 48.8566, lng: 2.3522 },
  tokyo: { lat: 35.6762, lng: 139.6503 },
  bangkok: { lat: 13.7563, lng: 100.5018 },
  singapore: { lat: 1.3521, lng: 103.8198 },
  dubai: { lat: 25.2048, lng: 55.2708 },
};

export function getKnownPlaces(): Record<string, Coordinates> {
  return KNOWN_PLACES;
}

export async function resolvePlaceCoordinates(placeName: string): Promise<Coordinates | null> {
  const key = placeName.trim().toLowerCase();
  if (KNOWN_PLACES[key]) {
    return KNOWN_PLACES[key];
  }
  for (const [city, coords] of Object.entries(KNOWN_PLACES)) {
    if (key.includes(city)) {
      return coords;
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
        placeName
      )}`,
      {
        headers: { "User-Agent": "TripSplit-Hackathon-App/1.0" },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat: string; lon: string }>;
    if (data[0]) {
      const lat = Number.parseFloat(data[0].lat);
      const lng = Number.parseFloat(data[0].lon);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return { lat, lng };
      }
    }
  } catch {
    // Graceful fallback when offline or rate-limited
  }

  return null;
}