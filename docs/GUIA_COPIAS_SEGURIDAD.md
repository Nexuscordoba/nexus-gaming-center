# Guía de Copias de Seguridad — Café Bar Nexus (Supabase)

Este proyecto cuenta con dos mecanismos complementarios de copia de seguridad para las tablas críticas del esquema `public`:

1. **Copia manual desde el Backoffice** (descarga inmediata en el navegador).
2. **Copia automática programada** (script Node.js + GitHub Actions con `service_role`).

---

## 1. Copia manual desde el Backoffice

1. Entra al **Backoffice** (`#backoffice`) con tu PIN de administrador.
2. Ve a la pestaña **⚙️ Fiscal y Backup** y baja hasta la tarjeta **💾 Copias de Seguridad (Backoffice + Automática)**.
3. Pulsa **Descargar Copia de Seguridad (JSON)**.
4. Se descargará un archivo `backup-nexus-YYYY-MM-DD-HHmm.json` y verás en pantalla el resumen con:
   - Fecha y hora de generación.
   - Número de tablas exportadas y total de registros.
   - Tamaño del archivo y detalle por tabla.

> **Nota sobre RLS:** Algunas tablas (como `tarjetas_fidelizacion` o `movimientos_fidelizacion`) tienen políticas RLS que restringen la lectura directa desde el navegador si no hay sesión autenticada. La copia automática programada usa `SUPABASE_SERVICE_ROLE_KEY` y exporta el 100% de los datos sin restricciones.

---

## 2. Copia automática programada (GitHub Actions)

El workflow [`.github/workflows/backup-diario.yml`](../.github/workflows/backup-diario.yml) ejecuta diariamente [`scripts/backup-supabase.mjs`](../scripts/backup-supabase.mjs) a las **03:00 UTC** y guarda el JSON resultante como artefacto durante **30 días** (sin subir datos sensibles al repositorio).

### Configuración de secretos en GitHub

1. Abre tu repositorio en GitHub → **Settings** → **Secrets and variables** → **Actions**.
2. Pulsa **New repository secret** y añade:
   - `SUPABASE_URL`: URL del proyecto en Supabase (ej. `https://tu-proyecto.supabase.co`).
   - `SUPABASE_SERVICE_ROLE_KEY`: clave `service_role` (en Supabase Dashboard → **Project Settings** → **API**).
   - ⚠️ **Nunca** pongas `SUPABASE_SERVICE_ROLE_KEY` en el código frontend ni en variables `VITE_*`.

### Prueba manual en GitHub Actions

1. Ve a la pestaña **Actions** del repositorio.
2. Selecciona **Backup Diario Supabase (Café Bar Nexus)**.
3. Pulsa **Run workflow** → **Run workflow**.
4. Cuando termine, entra en la ejecución y descarga el artefacto `nexus-backup-<n>` para verificar el JSON.

---

## 3. Prueba local del script

En PowerShell (Windows):

```powershell
$env:SUPABASE_URL="https://tu-proyecto.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="tu_service_role_key"
node scripts/backup-supabase.mjs
```

El archivo se guardará en `./backups/backup-nexus-YYYY-MM-DD-HHmm.json` (carpeta ignorada por `.gitignore`).

Variables opcionales:
- `BACKUP_OUTPUT_DIR`: ruta de destino (por defecto `./backups`).
- `BACKUP_RETENTION_DAYS`: días de retención local antes de limpiar copias antiguas (por defecto `30`; `0` desactiva el borrado).
