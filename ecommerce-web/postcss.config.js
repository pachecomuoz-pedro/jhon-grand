// Configuración propia y vacía: evita que Next use un postcss.config de una carpeta superior.
// (MUI usa Emotion, no necesita plugins de PostCSS.)
module.exports = { plugins: {} };