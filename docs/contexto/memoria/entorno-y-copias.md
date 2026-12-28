---
name: mega-enrutador-entorno
description: Donde se trabaja y se respalda Mega Enrutador: copia local con node_modules y espejo en el share Z:
metadata:
  type: project
---

La carpeta `Z:\SSA\Proyectos SSA\Mega Enrutador` es un share de red. `npm install` alli tomo mas de 25 minutos y no permite enlaces simbolicos. Desde 2026-12-13 el trabajo se hace en una copia local (`C:\Users\yorbi\Proyectos\mega-enrutador`), con `node_modules`, servidor de desarrollo y builds. El share Z: recibe el espejo del codigo con robocopy, sin `node_modules`, `.cloudflare`, `.git` ni `.dev.vars`.

**Por que:** la red hace inutilizables npm, Vite y el CLI `cf`.
**Como aplicar:** instalar, compilar y correr en la copia local. Despues de cambios, reflejar en Z: con robocopy. Para otro computador, ver `docs/contexto/operacion.md`.
