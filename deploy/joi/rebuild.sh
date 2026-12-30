#!/usr/bin/env bash
# Rebuild the isolated candidate from its recorded source commit, without a checkout mount.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
[[ $# == 1 && $1 == /* && ! -e $1 ]] || { echo 'Supply one new absolute output path.' >&2; exit 2; }
out=$1
[[ -z ${DOCKER_HOST:-} && $(docker context show) == default ]]
web=a5adbb84b4af95c994f924ac9df1d6df2a5b237f
api=f5c46dd9b1aed11fa5bbb0543bdb66ea15a7c13d
deps=vedanta-systems-api:125e641fc1bf4e8584f9da74a9821eb89475c366
image_id() { docker image inspect --format '{{.Id}}' "$1"; }
[[ $(image_id "$deps") == sha256:3360e1c6776cdde2773510d5800a652c7d24cc5db012c5736959076d8e40f502 ]]
[[ $(image_id nginx:alpine) == sha256:8b1e78743a03dbb2c95171cc58639fef29abc8816598e27fb910ed2e621e589a ]]
[[ $(image_id node:18-alpine) == sha256:8d6421d663b4c28fd3ebc498332f249011d118945588d0a35cb9bc4b8ca09d9e ]]
mkdir -m700 "$out"
mkdir "$out"/{source,web,api}
git archive "$api" -- src/server src/types src/lib Dockerfile.api package.json package-lock.json .dockerignore | tar -xf - -C "$out/api"
git archive "$web" -- src index.html vite.config.ts package.json package-lock.json 'tsconfig*.json' \
  postcss.config.js tailwind.config.js public/app.webmanifest public/og-image.png public/og-image.svg \
  public/fonts nginx.conf Dockerfile | tar -xf - -C "$out/source"
cd "$out"
cmp api/package-lock.json source/package-lock.json
grep -q '^RUN npm ci$' api/Dockerfile.api
{
  echo "FROM $deps AS deps"
  sed 's|^RUN npm ci$|COPY --from=deps /app/node_modules /app/node_modules|' api/Dockerfile.api
} >api/Dockerfile.offline
# The previous API has all compiler dependencies. Compare its actual lock
# with both snapshots before reusing only node_modules from that image.
timeout 220 docker run --rm --pull never --network none --memory 4g --memory-swap 4g --cpus 2 \
  --pids-limit 192 --user "$(id -u):$(id -g)" --cap-drop ALL --security-opt no-new-privileges \
  --mount "type=bind,src=$PWD/source,dst=/input,readonly" --mount "type=bind,src=$PWD/web,dst=/web" \
  -e VITE_FOOTY_API_URL=/api/found-footy -e NODE_OPTIONS=--max-old-space-size=1536 -e HOME=/tmp \
  --entrypoint sh "$deps" -ec '
    cmp /app/package-lock.json /input/package-lock.json
    mkdir /tmp/build && cd /tmp/build
    cp -R /input/. ./
    ln -s /app/node_modules ./node_modules
    npm run build
    cp -R dist /web/dist
  '
cp source/nginx.conf web/
awk '/^FROM nginx:alpine/{show=1} show' source/Dockerfile |
  sed 's|^COPY --from=builder /app/dist /app/dist$|COPY dist /app/dist|' >web/Dockerfile
grep -q '^COPY dist /app/dist$' web/Dockerfile
chmod -R a+rX web
timeout 90 docker build --network none --pull=false --label "org.opencontainers.image.revision=$web" --iidfile frontend-id web
timeout 90 docker build --network none --pull=false --label "org.opencontainers.image.revision=$api" -f api/Dockerfile.offline --iidfile api-id api

# Check the actual runtime files. Build metadata can change image IDs.
check_files() {
  local image=$1 command=$2 expected=$3 actual
  actual=$(timeout 20 docker run --rm --pull never --network none --memory 128m --memory-swap 128m \
    --cpus 1 --cap-drop ALL --read-only --entrypoint sh "$image" -ec "$command" | LC_ALL=C sort -k2 | sha256sum | cut -d' ' -f1)
  [[ $actual == "$expected" ]] || { echo "Unexpected application contents in $image" >&2; exit 1; }
}
check_files "$(cat frontend-id)" 'cd /app; find dist -type f -exec sha256sum {} +; sha256sum /etc/nginx/conf.d/default.conf | sed "s|  /etc/nginx/conf.d/default.conf$|  nginx.conf|"' \
   49661164f5a2e2380b969f7c624ea6287198ca6eac6ffc720d35707cb5d101bd
check_files "$(cat api-id)" 'cd /app; find src package.json package-lock.json -type f -exec sha256sum {} +' \
   9ce31decaf3a6a23fc76c8af04981cf1533aadfe9c4bfadf686539fbc7a4f4c4
printf 'Verified application files. Frontend %s, API %s\n' "$(cat frontend-id)" "$(cat api-id)"
