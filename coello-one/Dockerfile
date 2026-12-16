FROM oven/bun:1.4.5 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .

ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY} \
    PRODUCT_CACHE_WARMUP=false \
    DB_URL_PROD=mysql://build:build@127.0.0.1:3306/build
RUN bun -e 'const u = new URL(process.env.NEXT_PUBLIC_APP_URL); if (u.protocol !== "https:" || u.username || u.password || u.pathname !== "/" || u.search || u.hash) throw new Error("Provide an HTTPS NEXT_PUBLIC_APP_URL origin"); if (!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith("pk_test_")) throw new Error("Provide a Stripe test publishable key")'
RUN bun run build
RUN bun -e 'for await (const path of new Bun.Glob("**/.env*").scan({ cwd: ".next/standalone", dot: true })) throw new Error("Environment file found in standalone output: " + path)'

FROM oven/bun:1.4.5 AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    PRODUCT_CACHE_DB_PATH=:memory:

COPY --from=build --chown=bun:bun /app/.next/standalone ./
COPY --from=build --chown=bun:bun /app/.next/static ./.next/static
COPY --from=build --chown=bun:bun /app/public ./public
USER bun
EXPOSE 3000
CMD ["bun", "server.js"]
