FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY *.mjs schema.sql ./
COPY migrations ./migrations
RUN node build-provider.mjs
USER node
ENV NODE_ENV=production
EXPOSE 8080
CMD ["node","start.mjs"]
