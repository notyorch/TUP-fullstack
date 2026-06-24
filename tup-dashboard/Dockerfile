FROM node:20-slim

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm

# Copy lockfile and package.json
COPY package.json pnpm-lock.yaml* ./

# Install dependencies
RUN pnpm install

# Copy the rest of the code
COPY . .

# Build the application
# We use NEXT_PUBLIC_TUP_API as an ARG to bake it in during build if needed
# but for Docker Compose, it's better if it's runtime.
# Next.js 13+ app dir handles this better, but let's be safe.
ARG NEXT_PUBLIC_TUP_API=http://localhost:55000
ENV NEXT_PUBLIC_TUP_API=$NEXT_PUBLIC_TUP_API

RUN pnpm build

# Expose the dashboard port
EXPOSE 3000

# Run the application
CMD ["pnpm", "start"]
