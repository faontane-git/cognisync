import type { NextConfig } from "next";

// HINT (Estudiantes): `output: "export"` genera archivos estáticos HTML/JS/CSS en `apps/web/out/`
// para que Nginx pueda servir el frontend directamente en el VPS sin correr Node.js en producción.
// Consecuencia importante: eviten rutas dinámicas `[id]` sin `generateStaticParams`; usen query
// params (ej. `/notes?patientId=...`) para vistas dependientes de un UUID.
const nextConfig: NextConfig = {
  devIndicators: false,
  output: "export",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
