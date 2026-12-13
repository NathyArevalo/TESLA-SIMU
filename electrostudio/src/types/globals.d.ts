import type { DEBUG_HANDLE } from '../boot.ts';

declare global {
  interface Window {
    /** Acceso de depuración desde la consola del navegador (ver src/boot.ts). */
    ElectroStudio: typeof DEBUG_HANDLE;
  }
}

export {};
