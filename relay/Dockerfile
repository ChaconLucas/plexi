FROM node:22-alpine
WORKDIR /app
COPY package.json servidor.js ./
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force
USER node
ENV PORT=8787
EXPOSE 8787
CMD ["node", "servidor.js"]
