#!/usr/bin/env bash
# Start both server and client in dev mode
concurrently \
  "cd server && npm run dev" \
  "cd client && npm run electron:dev" \
  --names "server,client" \
  --prefix-colors "cyan,magenta"
