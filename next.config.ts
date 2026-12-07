import type { NextConfig } from "next";

/**
 * Cabeceras de seguridad para todas las rutas. A propósito NO hay una CSP completa (rompería los scripts
 * de wallets/RainbowKit): solo `frame-ancestors 'none'` contra clickjacking.
 */
export const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
