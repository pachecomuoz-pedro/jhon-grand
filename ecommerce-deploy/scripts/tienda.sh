#!/usr/bin/env bash
# Administra la tienda de ESTE servidor. Uso: ./scripts/tienda.sh <comando>
# Ejecuta ./scripts/tienda.sh ayuda para ver los comandos.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

c_ok()   { printf '\033[32m%s\033[0m\n' "$*"; }
c_warn() { printf '\033[33m%s\033[0m\n' "$*"; }
die()    { printf '\033[31mError: %s\033[0m\n' "$*" >&2; exit 1; }
secret() { openssl rand -hex "${1:-24}"; }

need_docker() {
  command -v docker >/dev/null || die "Docker no está instalado."
  docker compose version >/dev/null 2>&1 || die "Falta el plugin 'docker compose' (v2)."
}

# Valores por defecto + lo que haya en .env (el .env manda).
load_env() {
  BACK_DIR="${BACK_DIR:-../ecommerce_back}"; FRONT_DIR="${FRONT_DIR:-../ecommerce_front}"
  BACK_IMAGE="${BACK_IMAGE:-ecommerce-back:latest}"; FRONT_IMAGE="${FRONT_IMAGE:-ecommerce-front:latest}"
  if [ -f .env ]; then set -a; . ./.env; set +a; fi
}
need_install() { [ -f .env ] || die "Aún no hay tienda instalada. Ejecuta: ./scripts/tienda.sh instalar <dominio> \"<Nombre>\" <correo>"; load_env; }

dc() { docker compose --project-directory "$ROOT" -f "$ROOT/docker-compose.yml" "$@"; }

# ----------------------------------------------------------------------------- comandos

cmd_construir() {
  need_docker; load_env
  [ -f "$BACK_DIR/Dockerfile" ]  || die "No encuentro $BACK_DIR/Dockerfile (revisa BACK_DIR en .env o ejecuta desde ecommerce_deploy con las carpetas hermanas)."
  [ -f "$FRONT_DIR/Dockerfile" ] || die "No encuentro $FRONT_DIR/Dockerfile (revisa FRONT_DIR)."
  docker build -t "$BACK_IMAGE"  "$BACK_DIR"
  docker build -t "$FRONT_IMAGE" "$FRONT_DIR"
  c_ok "Imágenes construidas: $BACK_IMAGE y $FRONT_IMAGE"
}

# Escribe ./Caddyfile: HTTPS, redirección www -> dominio, encabezados de seguridad y reglas del proxy.
generar_caddyfile() {
  local domain="$1" site="$2" mode="$3" email="$4" real=1
  [ "$mode" = "--local" ] || [ "$mode" = "--ip" ] && real=0
  {
    if [ "$real" = 1 ]; then printf '{\n\temail %s\n}\n\n' "$email"; fi
    # JG-07: www.<dominio> redirige (301) al dominio sin www. Requiere el registro DNS de www.
    if [ "$real" = 1 ] && [[ "$domain" != www.* ]]; then
      printf 'www.%s {\n\tredir https://%s{uri} permanent\n}\n\n' "$domain" "$domain"
    fi
    cat <<CADDY
$site {
	encode zstd gzip
	# JG-08: encabezados de seguridad. La CSP va en modo "solo reportar" (no bloquea nada): revísala en la consola
	# del navegador y, cuando no marque nada, cámbiala a Content-Security-Policy. Sube HSTS por etapas (86400 -> 31536000).
	header {
		Strict-Transport-Security "max-age=86400"
		X-Content-Type-Options "nosniff"
		X-Frame-Options "DENY"
		Referrer-Policy "strict-origin-when-cross-origin"
		Permissions-Policy "camera=(), microphone=(), geolocation=()"
		Content-Security-Policy-Report-Only "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://accounts.google.com https://js.stripe.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://api.stripe.com; frame-src https://www.youtube.com https://player.vimeo.com https://www.google.com https://accounts.google.com https://js.stripe.com; font-src 'self' data:; media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
		-Server
		-Via
		-X-Powered-By
	}
	@landing_upload path /api/landing/admin/assets/
	@general not path /api/landing/admin/assets/
	request_body @general {
		max_size 12MB
	}
	request_body @landing_upload {
		max_size 60MB
	}
	@backend path /api/* /django-admin/* /accounts/* /static/* /media/*
	handle @backend {
		reverse_proxy backend:8000
	}
	handle {
		reverse_proxy frontend:3000
	}
}
CADDY
  } > Caddyfile
}

cmd_instalar() {
  need_docker; load_env
  local domain="${1:-}" name="${2:-}" email="${3:-}" mode="${4:-}"
  [ -n "$domain" ] && [ -n "$name" ] && [ -n "$email" ] || die 'Uso: instalar <dominio> "<Nombre de la tienda>" <correo-del-administrador> [--local|--ip]'
  [ ! -f .env ] || die "Este servidor ya tiene una tienda instalada (.env existe). Para empezar de cero: desinstalar."
  [[ "$domain" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]] || die "Dominio no válido: $domain"

  # Datos de un intento anterior: MariaDB conserva SUS contraseñas y rechazaría las nuevas ("Access denied").
  if docker volume inspect tienda_db_data >/dev/null 2>&1; then
    die "Quedaron datos de una instalación anterior (volumen tienda_db_data). Bórralos con:  docker compose -p tienda down -v   y vuelve a ejecutar instalar."
  fi

  docker image inspect "$BACK_IMAGE" >/dev/null 2>&1 && docker image inspect "$FRONT_IMAGE" >/dev/null 2>&1 || cmd_construir

  local scheme=https cookie=True site="$domain" public_url="https://$domain"
  if [ "$mode" = "--local" ]; then
    # Solo los nombres que terminan en ".localhost" apuntan solos a tu propia máquina.
    [[ "$domain" == *.localhost ]] || die "Con --local el dominio debe terminar en .localhost (por ejemplo demo.localhost); '$domain' no existe en internet y el navegador no lo abriría."
    scheme=http; cookie=False; site="http://$domain"; public_url="http://$domain"
  elif [ "$mode" = "--ip" ]; then
    # Pruebas sin dominio: HTTP plano por la IP del servidor (sin certificado). Si el puerto 80 está ocupado, define PUBLIC_PORT en el entorno y en docker-compose.yml.
    [[ "$domain" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Con --ip el primer dato debe ser una IPv4 (por ejemplo 203.0.113.10)."
    scheme=http; cookie=False; site=":80"
    public_url="http://$domain${PUBLIC_PORT:+:$PUBLIC_PORT}"
  fi

  ( umask 077
    cat > .env <<ENV
# Tienda: $name   (secretos: no lo compartas ni lo subas a git)
DOMAIN=$domain
PUBLIC_URL=$public_url
COOKIE_SECURE=$cookie
SECRET_KEY=$(secret 32)
DB_NAME=tienda
DB_USER=tienda
DB_PASSWORD=$(secret 16)
DB_ROOT_PASSWORD=$(secret 16)
ADMIN_EMAIL=$email

# Código y nombres de las imágenes
BACK_DIR=$BACK_DIR
FRONT_DIR=$FRONT_DIR
BACK_IMAGE=$BACK_IMAGE
FRONT_IMAGE=$FRONT_IMAGE

# --- Opcionales: quita el # y llena para activarlos (luego ejecuta: iniciar) ---
#DEFAULT_FROM_EMAIL=no-reply@$domain
#EMAIL_HOST=
#EMAIL_PORT=587
#EMAIL_HOST_USER=
#EMAIL_HOST_PASSWORD=
#ACCOUNT_EMAIL_VERIFICATION=mandatory
#GOOGLE_CLIENT_ID=
#GOOGLE_CLIENT_SECRET=
# Pagos con tarjeta (Stripe). Webhook: $public_url/api/pagos/webhook/
#STRIPE_SECRET_KEY=sk_test_...
#STRIPE_PUBLISHABLE_KEY=pk_test_...
#STRIPE_WEBHOOK_SECRET=whsec_...
ENV
  )
  # Caddy: el correo del administrador se usa como contacto del certificado (Let's Encrypt).
  generar_caddyfile "$domain" "$site" "$mode" "$email"

  load_env
  c_warn "Levantando la tienda (la primera vez tarda un poco)…"
  if ! dc up -d --wait --wait-timeout 300; then
    c_warn "No arrancó. Últimas líneas del backend:"
    dc logs --tail 25 backend || true
    die "La instalación falló. Corrige la causa y, para reintentar desde cero: docker compose -p tienda down -v && rm -f .env Caddyfile"
  fi

  local pass; pass="$(secret 9)"
  dc exec -T -e ADMIN_PASSWORD="$pass" backend python manage.py setup_store --name "$name" --admin-email "$email"

  c_ok "Tienda lista: $scheme://$domain"
  echo "  Panel:         $scheme://$domain/admin"
  echo "  Administrador: $email"
  echo "  Contraseña:    $pass   (guárdala ahora; no se vuelve a mostrar. Para cambiarla: admin $email)"
  if [ "$mode" = "--ip" ]; then
    echo "  (modo IP: HTTP sin certificado, solo para pruebas; abre $public_url)"
  elif [ "$mode" = "--local" ]; then
    echo "  (modo local: *.localhost apunta a tu propia máquina; abre http://$domain)"
  else
    echo "  Requisitos: el DNS de $domain debe apuntar a la IP de este servidor y los puertos 80 y 443 estar abiertos."
    echo "  El certificado HTTPS lo pide Caddy solo; puede tardar un minuto. Si no abre, mira: logs caddy"
  fi
}

cmd_iniciar()    { need_docker; need_install; dc up -d --wait --wait-timeout 300; c_ok "Tienda encendida (aplica también los cambios hechos en .env)."; }
cmd_detener()    { need_docker; need_install; dc stop; c_ok "Tienda apagada (datos y certificados se conservan)."; }
cmd_estado()     { need_docker; need_install; dc ps; }
cmd_logs()       { need_docker; need_install; dc logs -f --tail 100 "$@"; }
cmd_manage() {
  need_docker; need_install
  # Sin terminal (por ejemplo desde cron) docker necesita -T.
  if [ -t 0 ] && [ -t 1 ]; then dc exec backend python manage.py "$@"; else dc exec -T backend python manage.py "$@"; fi
}

# Ejecuta un archivo .sql sobre la base de esta tienda (por ejemplo, una carga de productos).
cmd_sql() {
  local file="${1:-}"; [ -f "$file" ] || die "Uso: sql <archivo.sql>"
  need_docker; need_install
  c_warn "Respaldo previo…"
  cmd_respaldo || die "El respaldo falló; no se ejecutó el SQL."
  dc exec -T db sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" --default-character-set=utf8mb4 "$MARIADB_DATABASE"' < "$file"
  c_ok "SQL ejecutado: $file"
}

cmd_admin() {
  local email="${1:-}"; [ -n "$email" ] || die "Uso: admin <correo>"
  need_docker; need_install
  local pass; pass="$(secret 9)"
  dc exec -T -e ADMIN_PASSWORD="$pass" backend python manage.py setup_store --admin-email "$email" --reset-password
  c_ok "Administrador: $email   Contraseña nueva: $pass"
}

cmd_actualizar() {
  need_docker; need_install
  c_warn "Respaldo previo…"
  cmd_respaldo || die "El respaldo falló; no se actualizó."
  dc up -d --wait --wait-timeout 300
  c_ok "Tienda actualizada con las imágenes más recientes (ejecuta 'construir' antes si cambiaste código)."
}

cmd_respaldo() {
  need_docker; need_install
  local dir="$ROOT/backups/$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$dir"
  dc exec -T db sh -c 'mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction --routines "$MARIADB_DATABASE"' | gzip > "$dir/db.sql.gz"
  [ -s "$dir/db.sql.gz" ] || die "El respaldo de la base quedó vacío."
  dc exec -T backend tar czf - -C /app media private > "$dir/media.tar.gz"
  ( umask 077; cp .env "$dir/env.backup" )
  c_ok "Respaldo en $dir  (incluye env.backup con secretos: guárdalo en un lugar seguro, fuera del servidor)."
}

cmd_restaurar() {
  local dir="${1:-}"; [ -d "$dir" ] || die "Uso: restaurar <carpeta-del-respaldo>   (ej. backups/20261027-120000)"
  need_docker; need_install
  read -r -p "Esto REEMPLAZA los datos actuales. Escribe 'restaurar' para confirmar: " ok
  [ "$ok" = "restaurar" ] || die "Cancelado."
  dc stop frontend backend caddy
  # Base limpia: si no, quedarían tablas de la instalación actual que el respaldo no conoce (y las migraciones fallarían).
  dc exec -T db sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -e "DROP DATABASE IF EXISTS \`$MARIADB_DATABASE\`; CREATE DATABASE \`$MARIADB_DATABASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"'
  gunzip -c "$dir/db.sql.gz" | dc exec -T db sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" "$MARIADB_DATABASE"'
  dc up -d backend
  if [ -f "$dir/media.tar.gz" ]; then dc exec -T backend tar xzf - -C /app < "$dir/media.tar.gz"; fi
  dc up -d --wait --wait-timeout 300
  c_ok "Restaurado."
}

cmd_desinstalar() {
  need_docker; need_install
  read -r -p "Se BORRARÁN la base de datos, los archivos subidos y los certificados (antes se hace un respaldo). Escribe 'borrar' para confirmar: " ok
  [ "$ok" = "borrar" ] || die "Cancelado."
  cmd_respaldo
  dc down -v
  mv Caddyfile "backups/Caddyfile.$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
  rm -f .env
  c_ok "Tienda desinstalada. El último respaldo sigue en backups/ (incluye env.backup)."
}

# Corre las pruebas del backend sobre MariaDB real (el desarrollo usa SQLite).
cmd_probar() {
  need_docker; load_env
  docker image inspect "$BACK_IMAGE" >/dev/null 2>&1 || die "Primero: ./scripts/tienda.sh construir"
  local pass; pass="$(secret 8)"
  net="probar-$$"; db="probar-db-$$"   # globales a propósito: las usa el trap al salir
  docker network create "$net" >/dev/null
  trap 'docker rm -f "$db" >/dev/null 2>&1; docker network rm "$net" >/dev/null 2>&1' EXIT
  docker run -d --name "$db" --network "$net" -e MARIADB_ROOT_PASSWORD="$pass" -e MARIADB_DATABASE=probar mariadb:11.4 \
    --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci >/dev/null
  c_warn "Esperando a MariaDB…"
  for _ in $(seq 1 40); do docker exec "$db" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1 && break; sleep 2; done
  docker run --rm --network "$net" --entrypoint python \
    -e DEBUG=False -e SECRET_KEY=prueba -e DATABASE_URL="mysql://root:$pass@$db:3306/probar" \
    "$BACK_IMAGE" manage.py test --noinput
}

# Regenera el Caddyfile de una tienda ya instalada (www + encabezados) y recarga Caddy. Guarda el anterior en backups/.
cmd_caddy() {
  need_docker; need_install
  local mode="" site="$DOMAIN" email
  if [[ "$DOMAIN" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then mode="--ip"; site=":80"
  elif [[ "${PUBLIC_URL:-}" == http://* ]]; then mode="--local"; site="http://$DOMAIN"; fi
  email="$(awk '/^[[:space:]]*email /{print $2; exit}' Caddyfile 2>/dev/null || true)"
  mkdir -p backups; cp Caddyfile "backups/Caddyfile.$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
  generar_caddyfile "$DOMAIN" "$site" "$mode" "${email:-admin@$DOMAIN}"
  dc exec -T caddy caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 || c_warn "No pude validar el Caddyfile dentro del contenedor (se recargará de todos modos)."
  dc restart caddy
  c_ok "Caddyfile actualizado. Prueba: curl -sI https://www.$DOMAIN/tienda  (debe dar 301) y curl -sI https://$DOMAIN/"
}

cmd_ayuda() {
  cat <<'TXT'
Comandos (./scripts/tienda.sh <comando>):
  construir                      Construye las imágenes (la primera vez y tras cada cambio de código).
  instalar <dominio> "<Nombre>" <correo> [--local|--ip]
                                 Instala la tienda en este servidor: base, backend, frontend, HTTPS y administrador.
  iniciar | detener              Enciende / apaga TODO (base, backend, frontend y Caddy). 'iniciar' aplica cambios del .env.
  estado                         Qué está corriendo.
  actualizar                     Respalda y aplica las imágenes nuevas (tras 'construir').
  respaldo                       Base de datos + archivos subidos + .env -> backups/<fecha>/.
  restaurar <carpeta>            Restaura un respaldo.
  admin <correo>                 Crea un administrador o restablece su contraseña.
  logs [servicio]                Ver registros (backend, frontend, db, caddy).
  manage <comando>               Ejecuta manage.py dentro del backend.
  caddy                          Regenera el Caddyfile (www -> dominio y encabezados de seguridad) y reinicia Caddy.
  sql <archivo.sql>              Respalda y ejecuta un archivo SQL sobre la base de la tienda.
  probar                         Corre las pruebas del backend sobre MariaDB.
  desinstalar                    Borra la tienda de este servidor (con respaldo previo).
TXT
}

cmd="${1:-ayuda}"; shift || true
case "$cmd" in
  construir|instalar|iniciar|detener|estado|logs|manage|caddy|sql|admin|actualizar|respaldo|restaurar|desinstalar|probar|ayuda) "cmd_$cmd" "$@" ;;
  *) cmd_ayuda; exit 1 ;;
esac
