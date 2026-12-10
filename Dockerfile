FROM node:24-alpine
WORKDIR /srv
COPY server.js ./
COPY lib/ ./lib/
COPY app/ ./app/
# Trips database (SQLite) + shared checklists live in /data (mount a volume there)
RUN mkdir -p /data && chown node:node /data
ENV PORT=8080 DATA_DIR=/data NODE_ENV=production
USER node
EXPOSE 8080
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "--no-warnings", "server.js"]
