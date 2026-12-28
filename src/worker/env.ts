export interface Env {
  ASSETS: Fetcher;
  ANTHROPIC_API_KEY: string;
  GOOGLE_MAPS_SERVER_KEY: string;
  GOOGLE_MAPS_BROWSER_KEY: string;
  STORE_NAME: string;
  STORE_ADDRESS: string;
  STORE_CITY: string;
  STORE_LAT: string;
  STORE_LNG: string;
  AREA_LAT: string;
  AREA_LNG: string;
  AREA_RADIUS_M: string;
  MAX_STOPS: string;
  CLAUDE_MODEL: string;
  ENLACES: KVNamespace;
}

export function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
