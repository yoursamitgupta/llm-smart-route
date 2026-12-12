FROM node:22-alpine
WORKDIR /app
COPY package.json tsconfig.json ./
COPY src ./src
COPY bin ./bin
COPY benchmarks ./benchmarks
EXPOSE 8788
ENTRYPOINT ["node", "bin/llm-smart-route.ts"]
CMD ["serve", "--port", "8788"]
