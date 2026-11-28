FROM node:22-alpine
WORKDIR /app
COPY server.mjs index.html styles.css package.json ./
COPY src ./src
ENV HOST=0.0.0.0 PORT=3000
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
