FROM mcr.microsoft.com/playwright:v1.51.1-jammy

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY runner.js ./

RUN chown -R pwuser:pwuser /app
USER pwuser

CMD ["npm", "start"]
