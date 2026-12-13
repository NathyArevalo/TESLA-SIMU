<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Ajustes compartidos de la empresa (tarifas de mano de obra, criterios de instalación El Salvador / NEC,
 * correlativo de cotizaciones y lista de precios propios Freund / Vidrí) y perfil eléctrico inicial
 * opcional al crear un proyecto nuevo.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->json('settings')->nullable()->after('plan');
            $table->json('prices')->nullable()->after('settings');
        });

        Schema::table('projects', function (Blueprint $table) {
            $table->string('initial_profile', 40)->nullable()->after('height_m');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->dropColumn('initial_profile');
        });

        Schema::table('companies', function (Blueprint $table) {
            $table->dropColumn(['settings', 'prices']);
        });
    }
};
