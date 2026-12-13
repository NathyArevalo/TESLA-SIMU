@extends('layouts.app')
@section('title', 'Empresa y Tarifas')

@section('content')
    <div class="space-y-6">
        <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
                <h1 class="text-2xl font-black">Empresa, tarifas y criterios de obra</h1>
                <p class="text-sm text-slate-400">
                    Estos valores se comparten con todo el equipo de <b>{{ $company?->name }}</b> al crear proyectos nuevos en el editor.
                </p>
            </div>
            @if ($counter)
                <span class="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-200 font-mono">
                    Última cotización: COT-{{ $counter['year'] }}-{{ str_pad((string) $counter['last'], 4, '0', STR_PAD_LEFT) }}
                </span>
            @endif
        </div>

        @if (! $canManage)
            <div class="rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-sm text-sky-200">
                Estás viendo los valores activos de tu empresa. Solo el dueño de la cuenta o un administrador puede modificarlos.
            </div>
        @endif

        <form method="POST" action="{{ route('company.update') }}" class="grid gap-5 lg:grid-cols-2">
            @csrf
            @method('PUT')

            <!-- Columna 1: Datos de empresa y tarifas de mano de obra -->
            <section class="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
                <div>
                    <h2 class="text-base font-black text-amber-300">💼 Datos de cotización y mano de obra (USD)</h2>
                    <p class="text-xs text-slate-400">Arrancan automáticamente en cada proyecto nuevo de la empresa.</p>
                </div>

                <x-field label="Nombre comercial de la empresa" name="company_name" :value="$quote['companyName']" required :disabled="! $canManage" />

                <div class="grid gap-3 sm:grid-cols-2">
                    <x-field label="Salida de iluminación ($)" name="laborLight" type="number" step="0.5" min="0" :value="$quote['laborLight']" required :disabled="! $canManage" />
                    <x-field label="Tomacorriente 120V / GFCI ($)" name="laborOutlet" type="number" step="0.5" min="0" :value="$quote['laborOutlet']" required :disabled="! $canManage" />
                    <x-field label="Interruptor S / SS / S3 ($)" name="laborSwitch" type="number" step="0.5" min="0" :value="$quote['laborSwitch']" required :disabled="! $canManage" />
                    <x-field label="Salida especial 240V ($)" name="labor240" type="number" step="0.5" min="0" :value="$quote['labor240']" required :disabled="! $canManage" />
                    <x-field label="Tablero + acometida + tierra ($)" name="laborPanel" type="number" step="1" min="0" :value="$quote['laborPanel']" required :disabled="! $canManage" />
                    <x-field label="Validez de cotización (días)" name="validityDays" type="number" step="1" min="1" :value="$quote['validityDays']" required :disabled="! $canManage" />
                </div>

                <div class="grid gap-3 sm:grid-cols-3">
                    <x-field label="Imprevistos (%)" name="contingencyPct" type="number" step="1" min="0" :value="$quote['contingencyPct']" required :disabled="! $canManage" />
                    <x-field label="Utilidad (%)" name="profitPct" type="number" step="1" min="0" :value="$quote['profitPct']" required :disabled="! $canManage" />
                    <x-field label="Anticipo (%)" name="advancePct" type="number" step="5" min="0" max="100" :value="$quote['advancePct']" required :disabled="! $canManage" />
                </div>

                <label class="flex items-center gap-2 text-sm font-semibold cursor-pointer pt-1">
                    <input type="checkbox" name="ivaOn" value="1" @checked(! empty($quote['ivaOn'])) @disabled(! $canManage) class="rounded accent-emerald-500">
                    <span>Aplicar IVA 13% por defecto en las cotizaciones</span>
                </label>
            </section>

            <!-- Columna 2: Criterios eléctricos por defecto (El Salvador / NEC) -->
            <section class="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 flex flex-col justify-between">
                <div class="space-y-4">
                    <div>
                        <h2 class="text-base font-black text-cyan-300">🇸🇻 Criterios eléctricos por defecto (El Salvador / NEC)</h2>
                        <p class="text-xs text-slate-400">Cada proyecto puede cambiarlos después dentro del editor según la obra.</p>
                    </div>

                    <label class="block space-y-1 text-sm">
                        <span class="font-semibold text-slate-300">Criterio de conductor de tierra física (GND)</span>
                        <select name="groundMode" @disabled(! $canManage) class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-emerald-300">
                            <option value="sv_12" @selected($install['groundMode'] === 'sv_12')>#12 AWG en tomas 120V; #10+ en fuerza ≥30A (Práctica El Salvador)</option>
                            <option value="nec_upsize" @selected($install['groundMode'] === 'nec_upsize')>Subir tierra igual que la troncal #10 (NEC 250.122B)</option>
                            <option value="all_12" @selected($install['groundMode'] === 'all_12')>Toda la red ramal en #12 AWG</option>
                            <option value="all_10" @selected($install['groundMode'] === 'all_10')>Troncales en #10 AWG y bajadas en #12 AWG</option>
                        </select>
                    </label>

                    <div class="grid gap-3 sm:grid-cols-3 text-sm">
                        <label class="block space-y-1">
                            <span class="font-semibold text-slate-300">Troncal a cajas</span>
                            <select name="trunkMinAwg" @disabled(! $canManage) class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono font-bold">
                                <option value="10" @selected($install['trunkMinAwg'] === '10')>#10 AWG mín.</option>
                                <option value="12" @selected($install['trunkMinAwg'] === '12')>#12 AWG mín.</option>
                                <option value="nec" @selected($install['trunkMinAwg'] === 'nec')>Según NEC</option>
                            </select>
                        </label>
                        <label class="block space-y-1">
                            <span class="font-semibold text-slate-300">Bajada a tomas</span>
                            <select name="outletDropAwg" @disabled(! $canManage) class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono font-bold">
                                <option value="12" @selected($install['outletDropAwg'] === '12')>#12 AWG</option>
                                <option value="10" @selected($install['outletDropAwg'] === '10')>#10 AWG</option>
                                <option value="nec" @selected($install['outletDropAwg'] === 'nec')>Según NEC</option>
                            </select>
                        </label>
                        <label class="block space-y-1">
                            <span class="font-semibold text-slate-300">Bajada a luces</span>
                            <select name="lightingDropAwg" @disabled(! $canManage) class="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono font-bold">
                                <option value="14" @selected($install['lightingDropAwg'] === '14')>#14 AWG</option>
                                <option value="12" @selected($install['lightingDropAwg'] === '12')>#12 AWG</option>
                                <option value="nec" @selected($install['lightingDropAwg'] === 'nec')>Según NEC</option>
                            </select>
                        </label>
                    </div>

                    <div class="space-y-2 pt-1 text-sm">
                        <label class="flex items-center gap-2 cursor-pointer font-semibold text-amber-200">
                            <input type="checkbox" name="hasMainBreaker" value="1" @checked(! empty($install['hasMainBreaker'])) @disabled(! $canManage) class="rounded accent-amber-500">
                            <span>Instalar Dado Térmico Main por defecto (desactivado = Zapatas directas / Sin Main)</span>
                        </label>
                        <label class="flex items-center gap-2 cursor-pointer text-slate-300">
                            <input type="checkbox" name="groundToLighting" value="1" @checked(! empty($install['groundToLighting'])) @disabled(! $canManage) class="rounded accent-emerald-500">
                            <span>Llevar tierra física a luminarias de techo</span>
                        </label>
                        <label class="flex items-center gap-2 cursor-pointer text-slate-300">
                            <input type="checkbox" name="groundToSwitches" value="1" @checked(! empty($install['groundToSwitches'])) @disabled(! $canManage) class="rounded accent-emerald-500">
                            <span>Llevar tierra física a cajas de apagadores</span>
                        </label>
                    </div>
                </div>

                @if ($canManage)
                    <button class="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-sm font-black transition">
                        💾 Guardar configuración de la empresa
                    </button>
                @endif
            </section>
        </form>

        <!-- Lista compartida de precios propios Freund / Vidrí -->
        <section class="rounded-2xl border border-slate-800 bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
            <div class="space-y-1">
                <h2 class="text-base font-black text-emerald-300">🏪 Lista de precios propios de la empresa (Freund / Vidrí)</h2>
                <p class="text-sm text-slate-400">
                    Actualmente hay <b class="text-white font-mono">{{ $pricesCount }}</b> artículo(s) con precio personalizado guardado.
                    Cuando editas un precio en la tabla de materiales del editor, se actualiza aquí automáticamente.
                </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <a href="{{ route('company.prices.export') }}" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold">
                    📤 Descargar precios (.json)
                </a>
                @if ($canManage)
                    <form method="POST" action="{{ route('company.prices.import') }}" enctype="multipart/form-data">
                        @csrf
                        <label class="cursor-pointer px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-bold inline-block">
                            📥 Importar precios (.json)
                            <input type="file" name="file" accept=".json,application/json" class="hidden" data-autosubmit>
                        </label>
                    </form>
                    @if ($pricesCount > 0)
                        <form method="POST" action="{{ route('company.prices.reset') }}" data-confirm="¿Restaurar todos los precios del catálogo original para toda la empresa?">
                            @csrf
                            @method('DELETE')
                            <button class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-700 text-sm font-semibold">
                                ↺ Volver a catálogo
                            </button>
                        </form>
                    @endif
                @endif
            </div>
        </section>
    </div>
@endsection
