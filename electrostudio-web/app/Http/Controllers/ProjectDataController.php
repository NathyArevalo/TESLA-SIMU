<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Support\ProjectBackground;
use App\Support\ProjectSnapshot;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Lo que usa el editor para abrir y guardar un proyecto (misma sesión que la página, con CSRF).
 *
 * Guardar lleva el número de versión que el editor abrió: si otra persona guardó mientras tanto,
 * responde 409 y no se pisa su trabajo.
 */
class ProjectDataController extends Controller
{
    public function show(Project $project): JsonResponse
    {
        $this->authorize('view', $project);

        return response()->json([
            'id' => $project->id,
            'name' => $project->name,
            'clientName' => $project->client_name,
            'address' => $project->address,
            'widthM' => $project->width_m,
            'heightM' => $project->height_m,
            'version' => $project->version,
            'snapshot' => ProjectSnapshot::decode($project->data),
            'backgroundUrl' => ProjectBackground::url($project),
        ]);
    }

    public function update(Request $request, Project $project): JsonResponse
    {
        $this->authorize('update', $project);
        $raw = $request->getContent();
        if (strlen($raw) > ProjectSnapshot::MAX_BYTES) {
            return response()->json(['message' => 'El proyecto pesa más de 20 MB.'], 413);
        }
        // Objetos de PHP (no arreglos) para conservar {} y [] tal cual
        $payload = json_decode($raw);
        if (! is_object($payload) || ! is_int($payload->version ?? null)) {
            return response()->json(['message' => 'Falta la versión del proyecto.'], 422);
        }
        $snapshot = ProjectSnapshot::validate($payload->snapshot ?? null);
        // La imagen de fondo va por su propia ruta; nunca dentro del trabajo
        ProjectSnapshot::extractBackground($snapshot);
        $snapshot->projectId = (string) $project->id;
        $summary = is_object($payload->summary ?? null) ? $payload->summary : new \stdClass;

        // Guardado condicionado a la versión (atómico: dos guardados a la vez no se pisan)
        $updated = Project::query()
            ->whereKey($project->id)
            ->where('version', $payload->version)
            ->update([
                'data' => ProjectSnapshot::encode($snapshot),
                'version' => $payload->version + 1,
                'updated_by' => $request->user()->id,
                'circuits_count' => count($snapshot->circuits),
                'points_count' => ProjectSnapshot::points($snapshot),
                'materials_total' => is_numeric($summary->materialsTotal ?? null) ? round((float) $summary->materialsTotal, 2) : $project->materials_total,
                'width_m' => is_numeric($snapshot->planConfig->widthM ?? null) ? (float) $snapshot->planConfig->widthM : $project->width_m,
                'height_m' => is_numeric($snapshot->planConfig->heightM ?? null) ? (float) $snapshot->planConfig->heightM : $project->height_m,
                'updated_at' => now(),
            ]);

        if ($updated === 0) {
            $project->refresh();

            return response()->json([
                'message' => 'Otra persona guardó este proyecto mientras lo tenías abierto.',
                'version' => $project->version,
                'updatedBy' => $project->editor?->name,
            ], 409);
        }

        return response()->json(['version' => $payload->version + 1, 'savedAt' => now()->toIso8601String()]);
    }

    /** La imagen del plano (privada: solo la ve la empresa dueña del proyecto). */
    public function background(Project $project): BinaryFileResponse
    {
        $this->authorize('view', $project);
        abort_unless($project->background_path && Storage::disk('local')->exists($project->background_path), 404);

        return response()->file(Storage::disk('local')->path($project->background_path), [
            'Cache-Control' => 'private, max-age=31536000, immutable',
        ]);
    }

    /** El editor manda los bytes de la imagen (PNG, JPG, WEBP o GIF) solo cuando cambia. */
    public function storeBackground(Request $request, Project $project): JsonResponse
    {
        $this->authorize('update', $project);
        ProjectBackground::store($project, $request->getContent());

        return response()->json(['backgroundUrl' => ProjectBackground::url($project)]);
    }
}
