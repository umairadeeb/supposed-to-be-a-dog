FROM node:22-alpine AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
# The client imports shared protocol types by relative path.
COPY shared /app/shared
COPY client ./
RUN npm run build

FROM node:22-alpine AS server
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY shared /app/shared
COPY server ./
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY --from=server /app/server/dist/server.mjs ./server.mjs
COPY --from=client /app/client/dist ./client/dist
ENV SUPPOSED_DOG_STATIC_DIR=/app/client/dist
ENV SUPPOSED_DOG_BIND=0.0.0.0:3000
EXPOSE 3000
USER node
CMD ["node", "server.mjs"]
