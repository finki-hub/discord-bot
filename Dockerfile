FROM --platform=${BUILDPLATFORM} node:26-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY . ./
ARG APP_REVISION=""
RUN npm run build

FROM node:26-alpine AS final
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY --from=build /app/dist ./dist

# The bot writes the file every 30 seconds while it is connected to Discord.
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s CMD test -n "$(find /tmp/heartbeat -mmin -3)"

CMD [ "node", "dist/index.js" ]
