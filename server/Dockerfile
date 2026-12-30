FROM node:22-alpine

WORKDIR /usr/src/app

COPY server/package.json ./
RUN npm install --omit=dev --omit=optional

COPY server/ ./
COPY client/ /usr/src/client/

ENV NODE_ENV=production
ENV PORT=8383

EXPOSE 8383

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8383/api/health || exit 1

CMD ["node", "server.js"]
