/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Bundle the CJS → ESM auth chain for Node runtimes with require(esm) disabled.
  transpilePackages: ["thai-banks-logo", "firebase-admin", "jwks-rsa", "jose"],
};

export default nextConfig;
