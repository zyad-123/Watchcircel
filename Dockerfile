FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm install --omit=dev
COPY server.js ./
COPY WatchCircle-final-beta.zip /tmp/watchcircle.zip
RUN apk add --no-cache unzip \
 && unzip -o /tmp/watchcircle.zip -d /tmp/watchcircle-src \
 && mkdir -p public \
 && cp -r /tmp/watchcircle-src/public/. ./public/ \
 && rm -rf /tmp/watchcircle-src /tmp/watchcircle.zip
EXPOSE 3000
CMD ["npm", "start"]
