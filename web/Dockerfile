FROM node:22

WORKDIR /app

# Copy only package.json first (ignoring the Windows package-lock.json)
# This forces npm to resolve the correct Linux native bindings for Tailwind CSS
COPY package.json ./

# Install dependencies
RUN npm install

# Copy the rest of the application
COPY . .

# Build the Next.js application
RUN npm run build

# Expose port 3000
EXPOSE 3000

# Start the application
CMD ["npm", "start"]
