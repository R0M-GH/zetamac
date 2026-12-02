// zetamac.rohanmalla.com: public mental-math drill. Pages get a per-request
// nonce CSP from src/proxy.ts; this one covers API responses.
const appRoot = import.meta.dirname;
const dev = process.env.NODE_ENV !== 'production';

const apiCsp = [
    "default-src 'none'",
    `script-src 'self'${dev ? " 'unsafe-eval'" : ''}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'"
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    devIndicators: false,
    turbopack: { root: appRoot },
    outputFileTracingRoot: appRoot,
    images: { unoptimized: true },
    async headers() {
        return [
            {
                source: '/:path*',
                headers: [
                    { key: 'X-Content-Type-Options', value: 'nosniff' },
                    { key: 'X-Frame-Options', value: 'DENY' },
                    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
                    { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }
                ]
            },
            { source: '/api/:path*', headers: [{ key: 'Content-Security-Policy', value: apiCsp }] }
        ];
    }
};

export default nextConfig;
