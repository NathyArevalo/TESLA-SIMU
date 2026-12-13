<?php

namespace App\Models;

use Database\Factories\ProjectFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Proyecto de instalación eléctrica. `data` es el mismo "snapshot" que el editor guarda en el
 * navegador o exporta a .json (plano, circuitos, cajas, presupuesto…), sin la imagen de fondo,
 * que se guarda como archivo aparte (background_path).
 */
#[Fillable(['company_id', 'user_id', 'updated_by', 'name', 'client_name', 'address', 'width_m', 'height_m', 'initial_profile', 'data', 'version', 'circuits_count', 'points_count', 'materials_total'])]
#[Hidden(['data', 'background_path'])]
class Project extends Model
{
    /** @use HasFactory<ProjectFactory> */
    use HasFactory, SoftDeletes;

    protected function casts(): array
    {
        // `data` queda como texto JSON tal cual (ver App\Support\ProjectSnapshot)
        return [
            'width_m' => 'float',
            'height_m' => 'float',
            'materials_total' => 'float',
            'version' => 'integer',
        ];
    }

    /** @return BelongsTo<Company, $this> */
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    /** Quien creó el proyecto. @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** Quien guardó la última vez. @return BelongsTo<User, $this> */
    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
