# @name Dockerfile
# @functionality Builds the static app and serves it with nginx; a separate `test` stage runs the offline test suite.
# @layer deployment
# @see docker-compose.yml, docs/decisions.md D34, D55 (no API keys, no .env, no backend needed)

FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

# `docker compose run --rm test` runs the suite here; `docker compose up` never waits on it (D55).
FROM deps AS test
CMD ["npm", "test"]

FROM deps AS build
RUN npm run build

FROM nginx:1.27-alpine AS serve
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
