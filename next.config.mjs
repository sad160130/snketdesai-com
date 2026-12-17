/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/ai-search-measurement-kit/weekly-seo-scorecard-template.csv",
        headers: [
          {
            key: "Content-Disposition",
            value:
              'attachment; filename="weekly-seo-scorecard-template.csv"',
          },
        ],
      },
      {
        source:
          "/ai-search-measurement-kit/weekly-seo-scorecard-wide-template.csv",
        headers: [
          {
            key: "Content-Disposition",
            value:
              'attachment; filename="weekly-seo-scorecard-wide-template.csv"',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
