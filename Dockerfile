# Stage 1: build the app
FROM node:20-alpine AS builder

# Set working directory
WORKDIR /app

# Copy package.json / lockfile first (for caching)
COPY package.json package-lock.json ./

# Install dependencies
RUN npm ci

# Copy all source files
COPY . .

# Build production version (output to dist or build folder depending on config)
RUN npm run build

# Stage 2: serve the built app via nginx
FROM nginx:stable-alpine

# Remove default nginx static files
RUN rm -rf /usr/share/nginx/html/*

# Copy built files from builder
# Adjust if your build output directory is different (e.g. “dist” or “build”)
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy a custom nginx config if needed (optional)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port
EXPOSE 80

# Start nginx in foreground
CMD ["nginx", "-g", "daemon off;"]
