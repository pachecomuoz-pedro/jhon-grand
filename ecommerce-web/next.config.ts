import type { NextConfig } from "next";

const config: NextConfig = {
  // Genera un servidor mínimo y autónomo (lo usa la imagen de Docker).
  output: "standalone",
  outputFileTracingRoot: process.cwd(),
};

export default config;
