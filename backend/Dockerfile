FROM node:20-alpine

WORKDIR /app

# Install dependencies first for better layer caching
COPY package*.json ./
RUN npm ci

# Copy source
COPY prisma ./prisma
COPY src ./src
COPY scripts ./scripts

# Generate Prisma client
RUN npx prisma generate

# Default SQLite location (override with DATABASE_URL). Mount a volume here for persistence.
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=4000
ENV DATABASE_URL="file:/app/data/dev.db"

EXPOSE 4000

COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN sed -i 's/\r$//' ./docker-entrypoint.sh && chmod +x ./docker-entrypoint.sh

CMD ["./docker-entrypoint.sh"]
