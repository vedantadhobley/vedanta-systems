FROM node:18-alpine AS builder

ARG VITE_FOOTY_API_URL
ARG VITE_SPIN_CYCLE_API_URL
ENV VITE_FOOTY_API_URL=${VITE_FOOTY_API_URL}
ENV VITE_SPIN_CYCLE_API_URL=${VITE_SPIN_CYCLE_API_URL}

WORKDIR /app
COPY package.json package-lock.json* yarn.lock* pnpm-lock.yaml* ./
RUN npm ci || npm install
COPY . .
RUN NODE_OPTIONS=--max-old-space-size=1536 npm run build

FROM nginx:alpine

# Copy nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy built files
COPY --from=builder /app/dist /app/dist

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
