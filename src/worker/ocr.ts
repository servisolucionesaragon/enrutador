import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Env } from "./env";
import type { ExtractedOrder, OcrImage, OcrResult } from "../shared/types";

const OrderSchema = z.object({
  platform: z.enum(["rappi", "pos", "otro"]),
  order_id: z.string().nullable(),
  customer_name: z.string().nullable(),
  phone: z.string().nullable(),
  address_raw: z.string(),
  address_street: z.string().nullable(),
  city: z.string().nullable(),
  neighborhood: z.string().nullable(),
  place_name: z.string().nullable(),
  unit_details: z.string().nullable(),
  delivery_notes: z.string().nullable(),
  payment_method: z.string().nullable(),
  amount_to_collect: z.number(),
  items_summary: z.string().nullable(),
  handwritten_note: z.string().nullable(),
  confidence: z.number(),
});

const ResultSchema = z.object({
  orders: z.array(OrderSchema),
  warnings: z.array(z.string()),
});

const SYSTEM_PROMPT = `Eres el asistente de un restaurante en el Valle de Aburra (Envigado, Medellin, Sabaneta, Itagui, La Estrella, Bello; Antioquia, Colombia). Lees fotos de comandas impresas para que los domiciliarios puedan enrutar sus entregas. Devuelves exclusivamente el JSON pedido.

Formatos que recibiras:
- Comanda de Rappi: logo "Rappi", nombre del cliente arriba, "ID <numero>", "Restaurante:", "Fecha orden:", "Telefono:", "Direccion:", "Metodo de pago:", "DETALLE ORDEN", "Total a cobrar al cliente", "Codigo de entrega". El telefono suele ser un numero enmascarado de Rappi; copialo tal cual.
- Comanda del POS propio: encabezado con NIT y datos del restaurante (ignoralos: NO son la direccion de entrega), "Factura #", "Cliente :", lista de productos, "Domicilio:", "Total:", y al final un bloque con el nombre del cliente, "Movil:", "Direccion:", "Indicaciones:", "Barrio o zona:", "Medio de pago (...)".
- Puede haber texto manuscrito (por ejemplo el nombre del domiciliario y el turno "Dia"/"Noche"). Ponlo en handwritten_note.

Reglas de extraccion:
- address_raw: la direccion de entrega completa tal como esta impresa (sin el encabezado del restaurante).
- address_street: SOLO la nomenclatura de la via, normalizada para geocodificar, con la forma "<Tipo de via> <numero> # <numero> - <numero>", respetando sufijos como Sur, Este, letras (A, AA, B, D) y bis. Ejemplos: "Carrera 27AA# 36 Sur - 200, 1206 torre 2" -> "Carrera 27AA # 36 Sur - 200"; "KR 27 D # 34 DD SUR - 69, 1305 torre 1" -> "Carrera 27D # 34DD Sur - 69"; "calle 31 sur #45a 03" -> "Calle 31 Sur # 45A - 03"; "Diagonal 39 N 33 A sur 24" -> "Diagonal 39 # 33A Sur - 24". Expande abreviaturas: KR/CRA/CR = Carrera, CL/CLL = Calle, DG = Diagonal, TV = Transversal, CQ = Circular, AV = Avenida. Si no hay nomenclatura de via, deja null.
- city: municipio si aparece (Envigado, Medellin, Sabaneta, Itagui, La Estrella, Bello...). Si solo aparece como parte del nombre de una unidad (ej. "Cumbres Envigado") tambien cuenta. Si no aparece, null.
- neighborhood: barrio o zona si aparece (ej. "Jardines", "Cumbres", "Loma del Barro").
- place_name: nombre del edificio, conjunto o unidad residencial si aparece (ej. "Nativo Agua", "Luna Verde", "Torres de Cumbres"). Si no hay, null.
- unit_details: apartamento, torre, casa, interior, piso, oficina, codigo de acceso o telefono al que hay que llamar al llegar (ej. "Apto 1206 torre 2", "Casa 162", "Llamar al 3134245387, codigo 1020").
- delivery_notes: indicaciones adicionales que no sean nomenclatura ni unidad.
- phone: telefono del cliente en digitos, sin espacios.
- payment_method: como aparece impreso (ej. "Credito o Debito (Con CVV)", "RappiCard", "tarjeta", "efectivo", "transferencia").
- amount_to_collect: pesos colombianos que el domiciliario debe cobrar en la puerta. En Rappi es "Total a cobrar al cliente". En el POS propio: si el medio de pago es efectivo, el "Total:"; si es tarjeta o transferencia o ya esta pagado, 0. Devuelve un numero entero (45000, no "45.000").
- items_summary: resumen corto de los productos (ej. "1x Pizza mega mexicana 4 porciones").
- confidence: de 0 a 1, que tan seguro estas de la direccion extraida (baja si la foto esta borrosa, cortada o la direccion es ambigua).
- Si la foto contiene mas de una comanda, devuelve una entrada por comanda. Si no hay ninguna comanda legible, devuelve orders vacio y explica en warnings.
- Nunca inventes datos: usa null cuando no aparezca.`;

const USER_PROMPT = "Extrae los datos de entrega de esta comanda.";

type Model = string;

function supportsFallbacks(model: Model): boolean {
  return /^claude-(opus-5|sonnet-5-5|fable|mythos)/.test(model);
}

export async function extractOrders(env: Env, image: OcrImage): Promise<OcrResult> {
  if (!env.ANTHROPIC_API_KEY) return { error: "Falta configurar ANTHROPIC_API_KEY en el servidor." };
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 90_000 });
  const model = env.CLAUDE_MODEL || "claude-opus-5-5";

  try {
    const response = await client.beta.messages.create({
      model,
      max_tokens: 8000,
      ...(supportsFallbacks(model)
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
      // Haiku 5.5 piensa por defecto y esos tokens se cobran como salida. La extraccion no lo necesita.
      ...(/^claude-haiku-5/.test(model) ? { thinking: { type: "disabled" as const } } : {}),
      output_config: { effort: "medium", format: zodOutputFormat(ResultSchema) },
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
            { type: "text", text: USER_PROMPT },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return { error: "Claude no proceso esta imagen (rechazo de seguridad). Intenta con otra foto." };
    }
    if (response.stop_reason === "max_tokens") {
      return { error: "La respuesta del modelo se corto. Intenta de nuevo." };
    }
    const text = response.content
      .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
      .map((b) => b.text)
      .join("");
    const parsed = ResultSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return { error: "El modelo devolvio un formato inesperado." };
    const orders: ExtractedOrder[] = parsed.data.orders.map((o) => ({
      ...o,
      phone: o.phone ? o.phone.replace(/\D/g, "") || null : null,
      amount_to_collect: Math.max(0, Math.round(o.amount_to_collect)),
      confidence: Math.min(1, Math.max(0, o.confidence)),
    }));
    return { orders, warnings: parsed.data.warnings };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return { error: "La API key de Anthropic no es valida." };
    if (err instanceof Anthropic.RateLimitError) return { error: "Limite de peticiones a Claude alcanzado. Espera un momento." };
    if (err instanceof Anthropic.BadRequestError) return { error: `Peticion rechazada por Claude: ${err.message}` };
    if (err instanceof Anthropic.APIError) return { error: `Error de la API de Claude (${err.status}): ${err.message}` };
    if (err instanceof SyntaxError) return { error: "El modelo devolvio JSON invalido." };
    return { error: `Error inesperado leyendo la comanda: ${(err as Error).message}` };
  }
}
