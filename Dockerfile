# Stage 1: Build the Vite React application
FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .

ARG VITE_CONVEX_URL=https://example.convex.cloud
ENV VITE_CONVEX_URL=$VITE_CONVEX_URL

RUN npm run build

# Stage 2: Serve static bundle via Nginx Alpine
FROM nginx:alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
