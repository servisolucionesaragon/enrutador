# Pendientes

## Del usuario

- [ ] Probar la lectura de sus propias comandas con la foto a 1280 px. Si una direccion sale mal, avisar cual.
- [ ] Probar el enlace del domiciliario desde otro celular, y el envio por WhatsApp.
- [ ] Revisar el limite de gasto mensual de Anthropic en la consola.
- [ ] Confirmar en la consola de Google Cloud el cupo gratuito de Maps JavaScript (10.000 o 5.000 cargas) y ajustar el tope diario si hace falta.
- [ ] Borrar las tarjetas viejas de error en el telefono (boton "Quitar") si todavia aparece el mensaje de la API key.
- [ ] Rotar la API key de Claude que se pego en el chat inicial, si la conversacion se comparte.
- [ ] Decidir si el proyecto va a git (primer commit y remoto), para abrirlo desde otros computadores sin copiar carpetas.

## Tecnico

- [ ] Medir el costo real de Anthropic con un pedido real (el servicio no devuelve el uso de tokens).
- [ ] Opcional: cambiar el `STORE_NAME` de `cloudflare.config.ts` por un nombre generico. Ya no se muestra, pero sigue guardado.
- [ ] Opcional: limitar el alta de enlaces (el endpoint `/api/enlaces` no tiene autenticacion; con el plan gratuito de KV, el limite son 1.000 escrituras al dia).
- [ ] Los enlaces `#/ruta/` y `#/r/` antiguos pueden retirarse cuando ya no existan en uso.
