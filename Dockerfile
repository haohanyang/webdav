FROM node:22-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM golang:1.26-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
COPY --from=web /web/dist ./web/dist
RUN go build -o webdav .

FROM alpine:latest
WORKDIR /app
COPY --from=builder /app/webdav .
EXPOSE 8080
CMD ["./webdav"]
