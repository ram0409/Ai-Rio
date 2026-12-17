# API image. Build from the repository root (the lockfile lives there):
#   docker build -f backend/Dockerfile -t healthmate-api .
FROM node:24-alpine AS base
WORKDIR /app
# The embedded development database is never used in the image.
ENV MONGOMS_DISABLE_POSTINSTALL=1
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY desktop/package.json desktop/

FROM base AS build
RUN npm ci --workspace backend
COPY backend/tsconfig.json backend/
COPY backend/src backend/src
RUN npm run build -w backend

FROM base
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace backend && npm cache clean --force
COPY --from=build /app/backend/dist backend/dist
WORKDIR /app/backend
USER node
EXPOSE 4000
HEALTHCHECK CMD node -e "fetch('http://localhost:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/server.js"]
