<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Empresas (cada cuenta que se registra crea la suya), los usuarios dentro de una empresa con su rol
 * y los proyectos de instalación eléctrica de la empresa.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('companies', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            // Plan de suscripción (para la venta, Fase 4): prueba, basico, profesional…
            $table->string('plan')->default('prueba');
            $table->timestamps();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('company_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            // owner (dueño de la cuenta) · admin · electricista
            $table->string('role')->default('electricista')->after('company_id');
        });

        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name');
            $table->string('client_name')->nullable();
            $table->string('address')->nullable();
            $table->decimal('width_m', 8, 2)->default(10);
            $table->decimal('height_m', 8, 2)->default(10);
            // Todo el trabajo del editor (plano, circuitos, cajas, presupuesto) sin la imagen de fondo
            $table->json('data')->nullable();
            // Imagen del plano (se guarda aparte: puede pesar varios MB)
            $table->string('background_path')->nullable();
            $table->string('background_hash', 64)->nullable();
            // Sube en 1 con cada guardado: evita que dos personas se pisen el trabajo
            $table->unsignedInteger('version')->default(0);
            // Resumen para la lista de proyectos
            $table->unsignedInteger('circuits_count')->default(0);
            $table->unsignedInteger('points_count')->default(0);
            $table->decimal('materials_total', 12, 2)->default(0);
            $table->timestamps();
            $table->softDeletes();
            $table->index(['company_id', 'updated_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('projects');
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('company_id');
            $table->dropColumn('role');
        });
        Schema::dropIfExists('companies');
    }
};
