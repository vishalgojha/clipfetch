FROM node:20-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg ca-certificates && pip3 install --break-system-packages yt-dlp && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server.js .
COPY public ./public
ENV PORT=3000
EXPOSE 3000
USER node
CMD ["node","server.js"]
