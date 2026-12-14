# Empleo Salud México: scrapers (empleosalud.com.mx)

Esqueleto copiado de `scrapers-ng` (common/, run.py); normalización mexicana (32 estados INEGI en `common/geo_mx.py`,
profesiones a partir de la clasificación de España en `common/normalize.py`). Solo se corre en el Mac.

```bash
cd scrapers-mx
~/Localhost/vagaeducacao/.venv-scrapers/bin/python -m pytest tests -q          # offline
~/Localhost/vagaeducacao/.venv-scrapers/bin/python run.py --source all --dump out   # escribe out/<slug>.json (sin API)
```

Reglas: robots.txt antes de cada ruta (`common/robots.py`, falla cerrado), User-Agent honesto `EmpleoSaludBot/1.0`,
>= 2 s entre peticiones, sin login/WAF/proxy, sin correos ni teléfonos (`common/sanitize.py`), nada publicado sin
descripción completa (>= 200 caracteres), la candidatura es siempre la URL oficial. Una fuente con 0 resultados
no se envía a la API (no caduca lo existente). `out/` está en .gitignore.

Fuentes (14/12/2026): `hospital-angeles` (JSON-LD, ~38 vacantes), `dof-vacantes` (RSS, 0 hoy).
Sin ingest ni cron hasta que se lance el sitio (INGEST_BASE_URL sin valor por defecto).
