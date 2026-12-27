FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY worker ./worker
ENV NODE_ENV=production
ENV DATA_DIR=/data/sessions
VOLUME ["/data"]
EXPOSE 3000
CMD ["node","worker/server.js"]
