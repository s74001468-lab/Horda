import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components выключены намеренно: прототип читает живые данные через /api,
  // экраны клиентские. Не включайте без необходимости, иначе появятся требования к Suspense и "use cache".
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
