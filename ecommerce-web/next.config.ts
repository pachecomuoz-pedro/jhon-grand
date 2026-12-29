import type { NextConfig } from "next";

const config: NextConfig = {
  // Genera un servidor mínimo y autónomo (lo usa la imagen de Docker).
  output: "standalone",
  poweredByHeader: false, // no anunciar la tecnología (JG-08)
  outputFileTracingRoot: process.cwd(),
};

export default config;
