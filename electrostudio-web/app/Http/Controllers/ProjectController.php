<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Support\ProjectBackground;
use App\Support\ProjectSnapshot;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

/** Lista de proyectos de la empresa: crear, importar un .json, renombrar, descargar y borrar. */
class ProjectController extends Controller
{
    public function index(Request $request): View
    {
        $user = $request->user();
        $q = trim((string) $request->query('q', ''));
        $projects = Project::query()
            ->where('company_id', $user->company_id)
            ->when($q !== '', fn ($query) => $query->where(fn ($w) => $w
                ->where('name', 'like', "%{$q}%")
                ->orWhere('client_name', 'like', "%{$q}%")
                ->orWhere('address', 'like', "%{$q}%")))
            ->with(['author:id,name', 'editor:id,name'])
            ->latest('updated_at')
            ->paginate(24)
            ->withQueryString();

        return view('projects.index', ['projects' => $projects, 'q' => $q]);
    }

    public function create(): View
    {
        return view('projects.create');
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'client_name' => ['nullable', 'string', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
            'width_m' => ['required', 'numeric', 'min:2', 'max:500'],
            'height_m' => ['required', 'numeric', 'min:2', 'max:500'],
            'initial_profile' => ['nullable', 'string', 'in:sv_std,liviano_12,con_main,nec_estricto'],
        ], [], self::ATTRIBUTES);

        $project = Project::create($data + [
            'company_id' => $request->user()->company_id,
            'user_id' => $request->user()->id,
            'updated_by' => $request->user()->id,
        ]);

        return redirect()->route('projects.editor', $project);
    }

    /** Crea una copia completa de un proyecto (incluyendo su plano de fondo, si tiene). */
    public function duplicate(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('view', $project);
        $user = $request->user();

        $copy = DB::transaction(function () use ($user, $project) {
            $name = Str::limit($project->name.' (Copia)', 150, '');
            $copy = Project::create([
                'company_id' => $user->company_id,
                'user_id' => $user->id,
                'updated_by' => $user->id,
                'name' => $name,
                'client_name' => $project->client_name,
                'address' => $project->address,
                'width_m' => $project->width_m,
                'height_m' => $project->height_m,
                'initial_profile' => $project->initial_profile,
                'circuits_count' => $project->circuits_count,
                'points_count' => $project->points_count,
                'materials_total' => $project->materials_total,
            ]);

            $snapshot = ProjectSnapshot::decode($project->data);
            if ($snapshot !== null) {
                $snapshot->projectId = (string) $copy->id;
                $snapshot->projectName = $copy->name;
                $copy->forceFill(['data' => ProjectSnapshot::encode($snapshot), 'version' => 1])->save();
            }

            if ($project->background_path && Storage::disk('local')->exists($project->background_path)) {
                $ext = pathinfo($project->background_path, PATHINFO_EXTENSION) ?: 'png';
                $dest = "projects/{$copy->id}/fondo.{$ext}";
                Storage::disk('local')->copy($project->background_path, $dest);
                $copy->forceFill([
                    'background_path' => $dest,
                    'background_hash' => $project->background_hash,
                ])->save();
            }

            return $copy;
        });

        return redirect()->route('projects.index')->with('status', "Se creó la copia «{$copy->name}».");
    }

    /** Proyecto exportado desde el editor (archivo .electrostudio.json), con o sin imagen de fondo. */
    public function import(Request $request): RedirectResponse
    {
        $request->validate(['file' => ['required', 'file', 'max:'.(ProjectSnapshot::MAX_BYTES / 1024)]], [], ['file' => 'archivo']);
        $snapshot = ProjectSnapshot::validate(json_decode((string) $request->file('file')->get()));
        $background = ProjectSnapshot::extractBackground($snapshot);
        $plan = $snapshot->planConfig;
        $name = is_string($snapshot->projectName ?? null) && trim($snapshot->projectName) !== ''
            ? Str::limit(trim($snapshot->projectName), 150, '')
            : Str::limit(preg_replace('/\.electrostudio\.json$|\.json$/i', '', $request->file('file')->getClientOriginalName()), 150, '');
        $quote = $plan->quote ?? null;

        $project = DB::transaction(function () use ($request, $snapshot, $background, $plan, $name, $quote) {
            $project = Project::create([
                'company_id' => $request->user()->company_id,
                'user_id' => $request->user()->id,
                'updated_by' => $request->user()->id,
                'name' => $name ?: 'Proyecto importado',
                'client_name' => is_string($quote->clientName ?? null) && $quote->clientName !== '' ? Str::limit($quote->clientName, 150, '') : null,
                'address' => is_string($quote->address ?? null) && $quote->address !== '' ? Str::limit($quote->address, 255, '') : null,
                'width_m' => is_numeric($plan->widthM ?? null) ? (float) $plan->widthM : 10,
                'height_m' => is_numeric($plan->heightM ?? null) ? (float) $plan->heightM : 10,
                'circuits_count' => count($snapshot->circuits),
                'points_count' => ProjectSnapshot::points($snapshot),
            ]);
            $snapshot->projectId = (string) $project->id;
            $project->forceFill(['data' => ProjectSnapshot::encode($snapshot), 'version' => 1])->save();
            if ($background !== null) {
                ProjectBackground::storeDataUrl($project, $background);
            }

            return $project;
        });

        return redirect()->route('projects.index')->with('status', "Se importó «{$project->name}».");
    }

    public function update(Request $request, Project $project): RedirectResponse
    {
        $this->authorize('update', $project);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'client_name' => ['nullable', 'string', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
        ], [], self::ATTRIBUTES);
        $project->update($data);

        return back()->with('status', 'Datos del proyecto actualizados.');
    }

    /** Descargar el proyecto como .json (con la imagen de fondo incrustada), igual que "Exportar" en el editor. */
    public function download(Request $request, Project $project): Response
    {
        $this->authorize('view', $project);
        $snapshot = ProjectSnapshot::decode($project->data);
        if ($snapshot === null) {
            throw ValidationException::withMessages(['project' => 'Este proyecto todavía no tiene trabajo guardado.']);
        }
        $snapshot->projectName = $project->name;
        if ($project->background_path && isset($snapshot->bg) && $snapshot->bg instanceof \stdClass) {
            $disk = Storage::disk('local');
            $mime = $disk->mimeType($project->background_path) ?: 'image/png';
            $snapshot->bg->src = 'data:'.$mime.';base64,'.base64_encode($disk->get($project->background_path));
        }
        $filename = Str::slug($project->name, '_') ?: 'proyecto';

        return response(ProjectSnapshot::encode($snapshot), 200, [
            'Content-Type' => 'application/json',
            'Content-Disposition' => 'attachment; filename="'.$filename.'.electrostudio.json"',
        ]);
    }

    public function destroy(Project $project): RedirectResponse
    {
        $this->authorize('delete', $project);
        $project->delete();

        return redirect()->route('projects.index')->with('status', "Se eliminó «{$project->name}».");
    }

    private const ATTRIBUTES = [
        'name' => 'nombre del proyecto',
        'client_name' => 'cliente',
        'address' => 'dirección',
        'width_m' => 'ancho',
        'height_m' => 'largo',
    ];
}
