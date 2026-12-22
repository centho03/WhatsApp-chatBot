FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY knowledge ./knowledge
COPY public ./public
USER node
EXPOSE 3000
# Run node directly so it receives SIGTERM and can shut down cleanly.
# The web demo uses the same image with: node dist/demo.js
CMD ["node", "--enable-source-maps", "dist/index.js"]
