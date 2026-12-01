FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci --cache /tmp/presidio-npm && rm -rf /tmp/presidio-npm
COPY . .
