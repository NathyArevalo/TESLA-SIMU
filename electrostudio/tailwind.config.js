/** @type {import('tailwindcss').Config} */
export default {
  // Tailwind genera solo las clases que encuentra escritas en estos archivos.
  // El código legado arma HTML dentro de strings de JS, por eso también se escanea src/legacy.
  content: ['./index.html', './src/**/*.{ts,js}'],
  theme: { extend: {} },
  plugins: [],
};
