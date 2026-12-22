export default {
  outputFileTracingRoot: process.cwd(),
  async rewrites() {
    return [
      {
        source: "/api/:p*",
        destination:
          (process.env.API_URL || "http://localhost:8000") + "/api/:p*",
      },
    ];
  },
};
