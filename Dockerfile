FROM node:24-alpine

RUN mkdir -p /app/node_modules && chown -R node:node /app
USER node
WORKDIR /app
