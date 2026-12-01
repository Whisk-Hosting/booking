# Builds without a Dockerfile too (Railpack); this one exists to show the shape.
FROM node:24-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# npm's cache persists between builds, so unchanged dependencies are not downloaded again.
RUN --mount=type=cache,target=/root/.npm npm ci
COPY build.mjs tsconfig.json ./
COPY src ./src
# esbuild bundles the app and its dependencies into dist, so the image needs no node_modules.
RUN npm run build

# The app runs on Google's distroless Node image: Node and the system libraries it needs, with no
# shell, package manager or other tools, so far fewer packages ever need a security update.
# Pinned to a digest so every build gets the same system libraries; move it to the tag's
# newest digest when whisk scan lists a fixed package in the image.
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:675c532423b908f9e56f9d60a4e62309b63cd2a3175acb90a46b96f7ee68e121
# The image starts node itself; on the PATH it also runs the migrate command from whisk.yaml.
ENV PATH=/nodejs/bin:/usr/local/bin:/usr/bin:/bin
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY migrations ./migrations
COPY public ./public
USER nonroot
EXPOSE 8080
CMD ["dist/index.js"]
