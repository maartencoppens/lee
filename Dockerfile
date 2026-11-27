# Lee op een server (bv. de VPS achter Caddy). Enkel de server en de pagina's: de trackers en de fx-brug
# draaien op de laptop in de zaal en verbinden van daaruit met wss://<jouw-domein>.
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY public ./public
ENV PORT=3000 MAX_PLAYERS=6
EXPOSE 3000
USER node
CMD ["node", "server.js"]
