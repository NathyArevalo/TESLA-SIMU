/**
 * Cálculo NEC de cada circuito con el contexto actual de la pantalla (antes src/legacy/04).
 * El cálculo en sí vive en src/core/nec/branch.ts; aquí solo se arma el contexto: sistema
 * eléctrico, posición del tablero, alturas del plano, temperatura y estado de la simulación.
 */
import { toNetworkRules, type GroundMode, type NetworkRules } from '../core/bom/network.ts';
import { sizeBranchCircuit, type BranchContext, type BranchResult } from '../core/nec/branch.ts';
import { SYSTEM_CONFIGS, type SystemConfig } from '../core/nec/tables.ts';
import type { Circuit, InstallRules } from '../state/schema.ts';
import { userSettings } from '../state/settings.ts';
import { fieldValue } from './dom.ts';
import { plan, project } from './state.ts';

export const DEFAULT_SYSTEM_KEY = '120/240-2';

export const DEFAULT_INSTALL_RULES: Required<Pick<InstallRules, 'trunkMinAwg' | 'outletDropAwg' | 'lightingDropAwg' | 'groundMode' | 'groundToLighting' | 'groundToSwitches'>> = {
  trunkMinAwg: '10',
  outletDropAwg: '12',
  lightingDropAwg: '14',
  groundMode: 'sv_12' as GroundMode,
  groundToLighting: false,
  groundToSwitches: false,
};

/** Criterios de obra vigentes en el proyecto actual (base El Salvador < preferencias < proyecto). */
export function activeInstallRules() {
  const p = plan();
  p.installRules = { ...DEFAULT_INSTALL_RULES, ...userSettings.installDefaults(), ...(p.installRules ?? {}) };
  return p.installRules as typeof DEFAULT_INSTALL_RULES;
}

/** Reglas del motor de red equivalentes a los criterios de obra del proyecto actual. */
export function activeNetworkRules(): Partial<NetworkRules> {
  return toNetworkRules(activeInstallRules());
}

/** Sistema eléctrico del proyecto (120/240 V bifásico, 120/208 V trifásico…). */
export function currentSystem(): SystemConfig {
  return SYSTEM_CONFIGS[project().currentSystemKey] ?? SYSTEM_CONFIGS[DEFAULT_SYSTEM_KEY]!;
}

/** Factor de temperatura ambiente (columna 75 °C) elegido en el cuadro de balanceo. */
export function ambientFactor75(): number {
  return parseFloat(fieldValue('balanceo-temp-select') ?? '') || 0.94;
}

/** Contexto para dimensionar circuitos SIN la simulación (presupuesto y red de tuberías). */
export function designContext(): BranchContext {
  return {
    system: currentSystem(),
    panel: project().panelBoard,
    plan: plan(),
    ambientFactor75: ambientFactor75(),
    globalFault: 'none',
    energized: false,
  };
}

/** Circuito dimensionado según la NEC con el estado de los breakers del tablero. */
export function computeCircuitNEC(c: Circuit): BranchResult {
  const { panelBoard } = project();
  return sizeBranchCircuit(c, {
    ...designContext(),
    globalFault: 'none',
    energized: panelBoard.mainBreakerOn && c.breakerOn && !c.tripped,
  });
}
