<?php

namespace App\Http\Controllers;

use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Js;

/**
 * Abre el editor de ElectroStudio (el mismo de siempre, compilado con `npm run build:web`) para un
 * proyecto. Le pasa en window.ES_SERVER a dónde cargar y guardar; con eso el editor deja de usar el
 * almacenamiento del navegador y guarda en el servidor.
 */
class EditorController extends Controller
{
    public function show(Request $request, Project $project): Response
    {
        $this->authorize('update', $project);
        $index = config('electrostudio.editor_index');
        if (! is_string($index) || ! is_file($index)) {
            abort(503, 'El editor no está compilado. En la carpeta electrostudio corre: npm run build:web');
        }

        $user = $request->user();
        $company = $user->company;
        $storedSettings = is_array($company?->settings) ? $company->settings : [];
        if ($company && empty($storedSettings['quoteDefaults']['companyName'])) {
            $storedSettings['quoteDefaults'] = array_merge(
                is_array($storedSettings['quoteDefaults'] ?? null) ? $storedSettings['quoteDefaults'] : [],
                ['companyName' => $company->name],
            );
        }
        $config = [
            'projectId' => $project->id,
            'projectName' => $project->name,
            'clientName' => $project->client_name,
            'address' => $project->address,
            'widthM' => $project->width_m,
            'heightM' => $project->height_m,
            'initialProfile' => $project->initial_profile,
            'loadUrl' => route('api.projects.show', $project),
            'saveUrl' => route('api.projects.save', $project),
            'backgroundUploadUrl' => route('api.projects.background.save', $project),
            'backUrl' => route('projects.index'),
            'csrfToken' => csrf_token(),
            'userName' => $user->name,
            'companyName' => $company?->name,
            'companyPrices' => (object) (is_array($company?->prices) ? $company->prices : []),
            'companySettings' => (object) $storedSettings,
            'companySavePricesUrl' => $user->managesCompany() ? route('api.company.prices') : null,
            'companySaveSettingsUrl' => route('api.company.settings'),
        ];

        $html = (string) file_get_contents($index);
        $inject = '<meta name="csrf-token" content="'.e(csrf_token()).'">'
            .'<script>window.ES_SERVER = '.Js::from($config).';</script>';
        $html = preg_replace('#<title>.*?</title>#s', '<title>'.e($project->name).' · ElectroStudio</title>', $html, 1) ?? $html;
        $html = str_replace('</head>', $inject."\n</head>", $html);

        return response($html)->header('Cache-Control', 'no-store');
    }
}
