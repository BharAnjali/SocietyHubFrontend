# SocietyHub web — built with Vite, served by nginx, which also proxies the
# API and Socket.IO to the `api` container (see nginx.conf), so the browser
# talks to one origin exactly as it does through Vercel in hosting.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SOCKET_WEBSOCKET=false
ENV VITE_SOCKET_WEBSOCKET=$VITE_SOCKET_WEBSOCKET
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
