# App image. Build from the repository root (the lockfile lives there):
#   docker build -f frontend/Dockerfile -t healthmate .
FROM node:24-alpine AS base
WORKDIR /app
# The embedded development database is never used in the image.
ENV MONGOMS_DISABLE_POSTINSTALL=1 NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY desktop/package.json desktop/

FROM base AS build
RUN npm ci --workspace frontend
COPY frontend frontend
RUN npm run build -w frontend

FROM base
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace frontend && npm cache clean --force
COPY --from=build --chown=node:node /app/frontend/.next frontend/.next
COPY frontend/next.config.ts frontend/server.ts frontend/tsconfig.json frontend/
COPY frontend/src frontend/src
WORKDIR /app/frontend
USER node
EXPOSE 3000
HEALTHCHECK CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["npm", "start"]
