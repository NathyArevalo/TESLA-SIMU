<?php

namespace App\Support;

use App\Models\Project;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Imagen de fondo (calco) de cada proyecto. Se guarda como archivo privado en storage/app/private,
 * no dentro de la base de datos, porque puede pesar varios MB y no cambia en cada autoguardado.
 */
class ProjectBackground
{
    public const MAX_BYTES = 25 * 1024 * 1024;

    private const EXTENSIONS = [
        'image/png' => 'png',
        'image/jpeg' => 'jpg',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    /** Guarda la imagen (bytes) si de verdad es PNG, JPG, WEBP o GIF. */
    public static function store(Project $project, string $bytes): void
    {
        if ($bytes === '' || strlen($bytes) > self::MAX_BYTES) {
            throw ValidationException::withMessages(['image' => 'La imagen del plano está vacía o pesa más de 25 MB.']);
        }
        $info = @getimagesizefromstring($bytes);
        $ext = $info ? (self::EXTENSIONS[$info['mime']] ?? null) : null;
        if ($ext === null) {
            throw ValidationException::withMessages(['image' => 'La imagen del plano debe ser PNG, JPG, WEBP o GIF.']);
        }

        $disk = Storage::disk('local');
        $path = "projects/{$project->id}/fondo.{$ext}";
        if ($project->background_path && $project->background_path !== $path) {
            $disk->delete($project->background_path);
        }
        $disk->put($path, $bytes);
        $project->forceFill(['background_path' => $path, 'background_hash' => hash('sha256', $bytes)])->save();
    }

    /** Igual que store(), a partir de "data:image/png;base64,…" (así viene en los .json exportados). */
    public static function storeDataUrl(Project $project, string $dataUrl): void
    {
        if (! preg_match('#^data:image/[a-z0-9.+-]+;base64,#i', $dataUrl, $m)) {
            throw ValidationException::withMessages(['image' => 'La imagen del plano no tiene un formato válido.']);
        }
        $bytes = base64_decode(substr($dataUrl, strlen($m[0])), true);
        if ($bytes === false) {
            throw ValidationException::withMessages(['image' => 'La imagen del plano está dañada.']);
        }
        self::store($project, $bytes);
    }

    /** Dirección para que el editor cargue la imagen (cambia cuando cambia la imagen). */
    public static function url(Project $project): ?string
    {
        if (! $project->background_path) {
            return null;
        }

        return route('api.projects.background', ['project' => $project, 'v' => substr((string) $project->background_hash, 0, 12)]);
    }

    public static function delete(Project $project): void
    {
        if ($project->background_path) {
            Storage::disk('local')->delete($project->background_path);
        }
    }
}
