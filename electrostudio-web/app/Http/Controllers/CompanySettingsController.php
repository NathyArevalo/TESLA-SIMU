<?php

namespace App\Http\Controllers;

use App\Models\Company;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

/**
 * Configuración compartida de la empresa: nombre comercial, tarifas por defecto de mano de obra,
 * criterios de instalación eléctrica (práctica de El Salvador vs NEC), correlativo de cotizaciones
 * y lista de precios propios de Ferretería Freund / Vidrí compartida por todo el equipo.
 */
class CompanySettingsController extends Controller
{
    public const DEFAULTS = [
        'quoteDefaults' => [
            'laborLight' => 12.0,
            'laborOutlet' => 12.0,
            'laborSwitch' => 8.0,
            'labor240' => 28.0,
            'laborPanel' => 85.0,
            'contingencyPct' => 5.0,
            'profitPct' => 20.0,
            'ivaOn' => true,
            'validityDays' => 15,
            'advancePct' => 50,
        ],
        'installDefaults' => [
            'trunkMinAwg' => '10',
            'outletDropAwg' => '12',
            'lightingDropAwg' => '14',
            'groundMode' => 'sv_12',
            'groundToLighting' => false,
            'groundToSwitches' => false,
            'hasMainBreaker' => false,
        ],
    ];

    public function edit(Request $request): View
    {
        $user = $request->user();
        $company = $user->company;
        $stored = is_array($company?->settings) ? $company->settings : [];
        $quote = array_merge(self::DEFAULTS['quoteDefaults'], ['companyName' => $company?->name ?? ''], is_array($stored['quoteDefaults'] ?? null) ? $stored['quoteDefaults'] : []);
        $install = array_merge(self::DEFAULTS['installDefaults'], is_array($stored['installDefaults'] ?? null) ? $stored['installDefaults'] : []);
        $prices = is_array($company?->prices) ? $company->prices : [];
        $counter = is_array($stored['quoteCounter'] ?? null) ? $stored['quoteCounter'] : null;

        return view('company.edit', [
            'company' => $company,
            'canManage' => $user->managesCompany(),
            'quote' => $quote,
            'install' => $install,
            'pricesCount' => count($prices),
            'counter' => $counter,
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->managesCompany() && $user->company, 403);

        $data = $request->validate([
            'company_name' => ['required', 'string', 'max:150'],
            'laborLight' => ['required', 'numeric', 'min:0', 'max:5000'],
            'laborOutlet' => ['required', 'numeric', 'min:0', 'max:5000'],
            'laborSwitch' => ['required', 'numeric', 'min:0', 'max:5000'],
            'labor240' => ['required', 'numeric', 'min:0', 'max:5000'],
            'laborPanel' => ['required', 'numeric', 'min:0', 'max:10000'],
            'contingencyPct' => ['required', 'numeric', 'min:0', 'max:100'],
            'profitPct' => ['required', 'numeric', 'min:0', 'max:200'],
            'ivaOn' => ['nullable', 'boolean'],
            'validityDays' => ['required', 'integer', 'min:1', 'max:365'],
            'advancePct' => ['required', 'numeric', 'min:0', 'max:100'],
            'trunkMinAwg' => ['required', 'in:10,12,nec'],
            'outletDropAwg' => ['required', 'in:12,10,nec'],
            'lightingDropAwg' => ['required', 'in:14,12,nec'],
            'groundMode' => ['required', 'in:sv_12,nec_upsize,all_12,all_10'],
            'groundToLighting' => ['nullable', 'boolean'],
            'groundToSwitches' => ['nullable', 'boolean'],
            'hasMainBreaker' => ['nullable', 'boolean'],
        ], [], [
            'company_name' => 'nombre de la empresa',
            'validityDays' => 'validez de cotización',
        ]);

        $company = $user->company;
        $stored = is_array($company->settings) ? $company->settings : [];
        $stored['quoteDefaults'] = [
            'companyName' => $data['company_name'],
            'laborLight' => (float) $data['laborLight'],
            'laborOutlet' => (float) $data['laborOutlet'],
            'laborSwitch' => (float) $data['laborSwitch'],
            'labor240' => (float) $data['labor240'],
            'laborPanel' => (float) $data['laborPanel'],
            'contingencyPct' => (float) $data['contingencyPct'],
            'profitPct' => (float) $data['profitPct'],
            'ivaOn' => $request->boolean('ivaOn'),
            'validityDays' => (int) $data['validityDays'],
            'advancePct' => (float) $data['advancePct'],
        ];
        $stored['installDefaults'] = [
            'trunkMinAwg' => $data['trunkMinAwg'],
            'outletDropAwg' => $data['outletDropAwg'],
            'lightingDropAwg' => $data['lightingDropAwg'],
            'groundMode' => $data['groundMode'],
            'groundToLighting' => $request->boolean('groundToLighting'),
            'groundToSwitches' => $request->boolean('groundToSwitches'),
            'hasMainBreaker' => $request->boolean('hasMainBreaker'),
        ];

        $company->update([
            'name' => $data['company_name'],
            'settings' => $stored,
        ]);

        return back()->with('status', 'Se guardaron las tarifas y criterios eléctricos de la empresa.');
    }

    /** Exporta la lista de precios propios de la empresa en el mismo formato que el editor de escritorio. */
    public function exportPrices(Request $request): Response
    {
        $company = $request->user()->company;
        abort_unless($company !== null, 404);
        $prices = is_array($company->prices) ? $company->prices : [];
        $payload = json_encode(['version' => 1, 'prices' => (object) $prices], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        $slug = Str::slug($company->name, '_') ?: 'empresa';

        return response((string) $payload, 200, [
            'Content-Type' => 'application/json',
            'Content-Disposition' => 'attachment; filename="precios_'.$slug.'.electrostudio.json"',
        ]);
    }

    /** Importa un archivo mis-precios.electrostudio.json en la lista compartida de la empresa. */
    public function importPrices(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->managesCompany() && $user->company, 403);
        $request->validate(['file' => ['required', 'file', 'max:2048']], [], ['file' => 'archivo de precios']);

        $decoded = json_decode((string) $request->file('file')->get(), true);
        if (! is_array($decoded) || ($decoded['version'] ?? null) !== 1 || ! is_array($decoded['prices'] ?? null)) {
            throw ValidationException::withMessages(['file' => 'El archivo no es una lista de precios válida de ElectroStudio.']);
        }
        $clean = self::sanitizePrices($decoded['prices']);
        $user->company->update(['prices' => $clean]);

        return back()->with('status', 'Se importaron '.count($clean).' precio(s) propio(s) para toda la empresa.');
    }

    public function resetPrices(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->managesCompany() && $user->company, 403);
        $user->company->update(['prices' => []]);

        return back()->with('status', 'Se restauraron los precios originales del catálogo Freund / Vidrí.');
    }

    /** Sincronización en vivo desde el editor: precios propios (solo dueño o administrador). */
    public function syncPrices(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->managesCompany() && $user->company, 403);
        $raw = $request->input('prices', []);
        if (! is_array($raw)) {
            return response()->json(['message' => 'Formato de precios inválido.'], 422);
        }
        $clean = self::sanitizePrices($raw);
        $user->company->update(['prices' => $clean]);

        return response()->json(['count' => count($clean)]);
    }

    /** Sincronización en vivo desde el editor: correlativo de cotización (todos) y tarifas/criterios (dueño/admin). */
    public function syncSettings(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->company_id !== null, 403);

        DB::transaction(function () use ($request, $user) {
            $company = Company::query()->whereKey($user->company_id)->lockForUpdate()->firstOrFail();
            $stored = is_array($company->settings) ? $company->settings : [];

            // El correlativo solo avanza hacia adelante para no repetir números entre miembros del equipo
            $counter = $request->input('quoteCounter');
            if (is_array($counter) && isset($counter['year'], $counter['last']) && is_numeric($counter['year']) && is_numeric($counter['last'])) {
                $year = (int) $counter['year'];
                $last = max(0, (int) $counter['last']);
                $curYear = (int) ($stored['quoteCounter']['year'] ?? 0);
                $curLast = (int) ($stored['quoteCounter']['last'] ?? 0);
                if ($year > $curYear || ($year === $curYear && $last > $curLast)) {
                    $stored['quoteCounter'] = ['year' => $year, 'last' => $last];
                }
            }

            if ($user->managesCompany()) {
                $qd = $request->input('quoteDefaults');
                if (is_array($qd)) {
                    $curQ = is_array($stored['quoteDefaults'] ?? null) ? $stored['quoteDefaults'] : [];
                    foreach (['laborLight', 'laborOutlet', 'laborSwitch', 'labor240', 'laborPanel', 'contingencyPct', 'profitPct', 'validityDays', 'advancePct'] as $numField) {
                        if (isset($qd[$numField]) && is_numeric($qd[$numField]) && $qd[$numField] >= 0) {
                            $curQ[$numField] = $numField === 'validityDays' ? (int) $qd[$numField] : (float) $qd[$numField];
                        }
                    }
                    if (isset($qd['ivaOn']) && is_bool($qd['ivaOn'])) {
                        $curQ['ivaOn'] = $qd['ivaOn'];
                    }
                    if (isset($qd['companyName']) && is_string($qd['companyName']) && trim($qd['companyName']) !== '') {
                        $curQ['companyName'] = Str::limit(trim($qd['companyName']), 150, '');
                    }
                    $stored['quoteDefaults'] = $curQ;
                }

                $id = $request->input('installDefaults');
                if (is_array($id)) {
                    $curI = is_array($stored['installDefaults'] ?? null) ? $stored['installDefaults'] : [];
                    if (isset($id['trunkMinAwg']) && in_array($id['trunkMinAwg'], ['10', '12', 'nec'], true)) {
                        $curI['trunkMinAwg'] = $id['trunkMinAwg'];
                    }
                    if (isset($id['outletDropAwg']) && in_array($id['outletDropAwg'], ['12', '10', 'nec'], true)) {
                        $curI['outletDropAwg'] = $id['outletDropAwg'];
                    }
                    if (isset($id['lightingDropAwg']) && in_array($id['lightingDropAwg'], ['14', '12', 'nec'], true)) {
                        $curI['lightingDropAwg'] = $id['lightingDropAwg'];
                    }
                    if (isset($id['groundMode']) && in_array($id['groundMode'], ['sv_12', 'nec_upsize', 'all_12', 'all_10'], true)) {
                        $curI['groundMode'] = $id['groundMode'];
                    }
                    foreach (['groundToLighting', 'groundToSwitches', 'hasMainBreaker'] as $boolField) {
                        if (isset($id[$boolField]) && is_bool($id[$boolField])) {
                            $curI[$boolField] = $id[$boolField];
                        }
                    }
                    $stored['installDefaults'] = $curI;
                }
            }

            $company->update(['settings' => $stored]);
        });

        return response()->json(['ok' => true]);
    }

    /**
     * @param  array<mixed>  $raw
     * @return array<string, array<string, float|string>>
     */
    public static function sanitizePrices(array $raw): array
    {
        $clean = [];
        foreach ($raw as $key => $entry) {
            if (! is_string($key) || $key === '' || strlen($key) > 80 || ! is_array($entry)) {
                continue;
            }
            $row = [];
            if (isset($entry['priceF']) && is_numeric($entry['priceF']) && (float) $entry['priceF'] >= 0) {
                $row['priceF'] = round((float) $entry['priceF'], 4);
            }
            if (isset($entry['priceV']) && is_numeric($entry['priceV']) && (float) $entry['priceV'] >= 0) {
                $row['priceV'] = round((float) $entry['priceV'], 4);
            }
            if ($row !== []) {
                $row['updatedAt'] = isset($entry['updatedAt']) && is_string($entry['updatedAt']) ? Str::limit($entry['updatedAt'], 40, '') : now()->toIso8601String();
                $clean[$key] = $row;
            }
        }

        return $clean;
    }
}
