import type {
  AppConfig,
  GeocodeRequest,
  GeocodeResponse,
  OcrImage,
  OcrResponse,
  RoutePlan,
  RouteRequest,
} from "../shared/types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error("Sin conexion con el servidor. Revisa tu internet.");
  }
  const body = (await res.json().catch(() => ({}))) as Partial<T> & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Error ${res.status} del servidor.`);
  return body as T;
}

function post<T>(path: string, data: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}

export const api = {
  config: () => request<AppConfig>("/api/config"),
  ocr: (images: OcrImage[]) => post<OcrResponse>("/api/ocr", { images }),
  geocode: (req: GeocodeRequest) => post<GeocodeResponse>("/api/geocode", req),
  route: (req: RouteRequest) => post<RoutePlan>("/api/route", req),
};
