# Interface Carbulis (React + Vite). Les VITE_* sont lues à la CONSTRUCTION : les donner à Coolify comme
# « Build Variables » (adresse de l'API et clé d'un client pilote, publique une fois l'interface compilée).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_DATACARBU_API_URL=""
ARG VITE_DATACARBU_API_KEY=""
ENV VITE_DATACARBU_API_URL=$VITE_DATACARBU_API_URL VITE_DATACARBU_API_KEY=$VITE_DATACARBU_API_KEY
RUN npm test && npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
