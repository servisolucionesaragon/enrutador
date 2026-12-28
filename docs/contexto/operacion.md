# Operacion

## Requisitos

- Node.js 20 o superior, Git y el CLI de Cloudflare `cf` (viene como dependencia del proyecto).
- Una cuenta de Cloudflare con acceso al Worker `mega-enrutador`.
- Las dos claves del usuario: Anthropic y Google Maps (servidor).

## Retomar en otro computador

1. Copia la carpeta del proyecto a un disco local, por ejemplo `C:\Users\<usuario>\Proyectos\mega-enrutador`. No trabajes desde el share Z: porque `npm install` y el servidor de desarrollo se vuelven muy lentos.
2. Instala dependencias:

```powershell
cd C:\Users\<usuario>\Proyectos\mega-enrutador
npm install
```

3. Revisa que `.dev.vars` este en la raiz del proyecto (viene en la carpeta). Si no esta, crealo desde `.dev.vars.example` y pega ahi las claves del usuario. No va a git.

```powershell
Copy-Item .dev.vars.example .dev.vars
```

4. Corre la app en local:

```powershell
npm run dev
```

Abre http://localhost:5173/. Si el servidor dice que ya hay otro en ejecucion, usa `npm run dev -- --bypass-lock`.

5. Para publicar:

```powershell
npm run deploy -- --secrets-file .dev.vars
```

Si `cf` pide iniciar sesion, usa la cuenta de Cloudflare del usuario. No se necesita token en el proyecto.

## Espejo en Z: (respaldo)

El share Z: guarda una copia completa del proyecto, incluido `.dev.vars`, pero sin `node_modules`, `.git` ni archivos de build. Para actualizarlo desde la copia local:

```powershell
robocopy "C:\Users\<usuario>\Proyectos\mega-enrutador" "Z:\SSA\Proyectos SSA\Mega Enrutador" /MIR /XD node_modules .cloudflare .git .wrangler dist
```

Cualquiera con acceso al share puede leer `.dev.vars`. Si el share lo ven mas personas, conviene rotar las claves.

Robocopy devuelve 1 cuando copia archivos; eso es normal.

## Git

El repositorio en Z: tenia `master` sin commits al 2026-12-14. Para llevar el codigo a otro computador por git, primero hay que hacer el primer commit y elegir un remoto. Eso lo decide el usuario.

## Verificar antes de publicar

```powershell
npm run check
npm run build
```
