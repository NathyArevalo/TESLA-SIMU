<?php

namespace App\Support;

use Illuminate\Validation\ValidationException;
use stdClass;

/**
 * El trabajo del editor (snapshot) tal como lo guarda el navegador o lo exporta a .json.
 *
 * Se maneja como objetos de PHP (json_decode sin "true") y se guarda como texto JSON, para no
 * convertir {} en [] (el editor valida el formato y un objeto vacío convertido en lista lo rompe).
 */
class ProjectSnapshot
{
    public const FORMAT = 'electrostudio-project';

    public const MAX_BYTES = 20 * 1024 * 1024;

    /** Revisa que sea un proyecto de ElectroStudio. Devuelve el snapshot sin la imagen de fondo. */
    public static function validate(mixed $snapshot): stdClass
    {
        if (! $snapshot instanceof stdClass
            || ($snapshot->format ?? null) !== self::FORMAT
            || ! is_int($snapshot->version ?? null)
            || ! ($snapshot->planConfig ?? null) instanceof stdClass
            || ! is_array($snapshot->circuits ?? null)) {
            throw ValidationException::withMessages(['snapshot' => 'El archivo no es un proyecto de ElectroStudio.']);
        }

        return $snapshot;
    }

    /** Saca la imagen de fondo del snapshot (si viene incrustada) y la devuelve aparte. */
    public static function extractBackground(stdClass $snapshot): ?string
    {
        $src = $snapshot->bg->src ?? null;
        if (isset($snapshot->bg) && $snapshot->bg instanceof stdClass) {
            $snapshot->bg->src = null;
        }

        return is_string($src) && str_starts_with($src, 'data:') ? $src : null;
    }

    public static function encode(stdClass $snapshot): string
    {
        return json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);
    }

    public static function decode(?string $json): ?stdClass
    {
        if ($json === null || $json === '') {
            return null;
        }
        $value = json_decode($json);

        return $value instanceof stdClass ? $value : null;
    }

    /** Número de salidas (puntos) del snapshot: cada circuito y sus sub-dispositivos. */
    public static function points(stdClass $snapshot): int
    {
        $n = 0;
        foreach ($snapshot->circuits ?? [] as $c) {
            $n += 1 + (is_array($c->subDevices ?? null) ? count($c->subDevices) : 0);
        }

        return $n;
    }
}
