FROM node:22-alpine

WORKDIR /app

# 先安装房间服务依赖，利用 Docker 层缓存
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev

# 游戏静态文件与房间服务代码
COPY . .

ENV PORT=8787
EXPOSE 8787

CMD ["node", "server/room-server.js"]
