<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Tarifas, criterios eléctricos de El Salvador, precios propios compartidos y duplicación de proyectos. */
class EmpresaAjustesTest extends TestCase
{
    use RefreshDatabase;

    public function test_el_dueno_configura_tarifas_y_criterios_electricos_de_la_empresa(): void
    {
        $owner = User::factory()->create();
        $electrician = User::factory()->electrician($owner->company)->create();

        $this->actingAs($owner)->get('/empresa')->assertOk()->assertSee('Criterios eléctricos por defecto');

        $payload = [
            'company_name' => 'ElectroSalva S.A. de C.V.',
            'laborLight' => 14.5,
            'laborOutlet' => 15.0,
            'laborSwitch' => 9.0,
            'labor240' => 35.0,
            'laborPanel' => 110.0,
            'contingencyPct' => 6,
            'profitPct' => 22,
            'ivaOn' => '1',
            'validityDays' => 20,
            'advancePct' => 50,
            'trunkMinAwg' => '10',
            'outletDropAwg' => '12',
            'lightingDropAwg' => '14',
            'groundMode' => 'sv_12',
            'hasMainBreaker' => '1',
        ];

        // Un electricista puede ver /empresa pero no modificar la configuración global
        $this->actingAs($electrician)->get('/empresa')->assertOk();
        $this->actingAs($electrician)->put('/empresa', $payload)->assertForbidden();

        // El dueño guarda y queda compartido en la empresa
        $this->actingAs($owner)->put('/empresa', $payload)->assertSessionHas('status');
        $company = $owner->company->fresh();
        $this->assertSame('ElectroSalva S.A. de C.V.', $company->name);
        $this->assertSame('sv_12', $company->settings['installDefaults']['groundMode']);
        $this->assertTrue($company->settings['installDefaults']['hasMainBreaker']);
        $this->assertEquals(15.0, $company->settings['quoteDefaults']['laborOutlet']);
        $this->assertEquals(14.5, $company->settings['quoteDefaults']['laborLight']);
    }

    public function test_precios_propios_compartidos_importar_exportar_y_sincronizar_desde_editor(): void
    {
        $owner = User::factory()->create();
        $electrician = User::factory()->electrician($owner->company)->create();

        // Sincronización en vivo desde la tabla de materiales del editor
        $this->actingAs($owner)->putJson('/api/empresa/precios', [
            'prices' => [
                'box_oct' => ['priceF' => 1.35, 'priceV' => 0.95],
                'invalido' => ['priceF' => -5],
            ],
        ])->assertOk()->assertJson(['count' => 1]);

        $this->actingAs($electrician)->putJson('/api/empresa/precios', ['prices' => []])->assertForbidden();

        // Exportar devuelve JSON compatible con el editor
        $exported = $this->actingAs($electrician)->get('/empresa/precios/exportar')->assertOk()->getContent();
        $this->assertStringContainsString('"box_oct"', $exported);

        // Importar archivo .json válido y limpiar
        $file = UploadedFile::fake()->createWithContent('precios.json', json_encode([
            'version' => 1,
            'prices' => ['toma_120' => ['priceF' => 0.95], 'tec_12' => ['priceV' => 0.48]],
        ]));
        $this->actingAs($owner)->post('/empresa/precios/importar', ['file' => $file])->assertSessionHas('status');
        $this->assertCount(2, $owner->company->fresh()->prices);

        $this->actingAs($owner)->delete('/empresa/precios')->assertSessionHas('status');
        $this->assertSame([], $owner->company->fresh()->prices);
    }

    public function test_correlativo_de_cotizacion_avanza_sin_retroceder_y_editor_recibe_ajustes(): void
    {
        $owner = User::factory()->create();
        $electrician = User::factory()->electrician($owner->company)->create();

        // Un electricista imprime COT-2026-0005 y el servidor registra el correlativo
        $this->actingAs($electrician)->putJson('/api/empresa/ajustes', [
            'quoteCounter' => ['year' => 2026, 'last' => 5],
        ])->assertOk();
        // Otra pestaña atrasada manda last=3: no retrocede
        $this->actingAs($owner)->putJson('/api/empresa/ajustes', [
            'quoteCounter' => ['year' => 2026, 'last' => 3],
        ])->assertOk();
        $this->assertSame(5, $owner->company->fresh()->settings['quoteCounter']['last']);

        // Al abrir el editor se inyectan precios, ajustes y perfil inicial
        $index = storage_path('framework/testing/editor-ajustes.html');
        @mkdir(dirname($index), 0777, true);
        file_put_contents($index, '<!DOCTYPE html><html><head><title>ElectroStudio</title></head><body>ok</body></html>');
        config(['electrostudio.editor_index' => $index]);

        $this->actingAs($owner)->post('/proyectos', [
            'name' => 'Residencia Escalón',
            'width_m' => 14,
            'height_m' => 18,
            'initial_profile' => 'con_main',
        ])->assertRedirect();

        $project = Project::firstWhere('name', 'Residencia Escalón');
        $this->assertSame('con_main', $project->initial_profile);

        $html = $this->actingAs($owner)->get("/proyectos/{$project->id}/editor")->assertOk()->getContent();
        $this->assertStringContainsString('companySettings', $html);
        $this->assertStringContainsString('con_main', $html);
        @unlink($index);
    }

    public function test_duplicar_proyecto_copia_datos_e_imagen_privada(): void
    {
        Storage::fake('local');
        $owner = User::factory()->create();
        $original = Project::factory()->create([
            'company_id' => $owner->company_id,
            'name' => 'Casa Modelo SV',
            'client_name' => 'Cliente Uno',
            'circuits_count' => 6,
            'points_count' => 24,
            'materials_total' => 980.50,
            'data' => json_encode([
                'format' => 'electrostudio-project',
                'version' => 1,
                'projectId' => '1',
                'projectName' => 'Casa Modelo SV',
                'planConfig' => ['widthM' => 7, 'heightM' => 13],
                'circuits' => [['id' => 'C-1', 'watts' => 300]],
            ]),
            'version' => 3,
            'background_path' => 'projects/1/fondo.png',
            'background_hash' => 'hash123',
        ]);
        Storage::disk('local')->put('projects/1/fondo.png', 'PNGDATA');

        $this->actingAs($owner)->post("/proyectos/{$original->id}/duplicar")->assertRedirect('/proyectos');

        $copy = Project::firstWhere('name', 'Casa Modelo SV (Copia)');
        $this->assertNotNull($copy);
        $this->assertSame(1, $copy->version);
        $this->assertSame(980.50, $copy->materials_total);
        $this->assertNotSame($original->background_path, $copy->background_path);
        Storage::disk('local')->assertExists($copy->background_path);
        $this->assertStringContainsString('"projectId":"'.$copy->id.'"', $copy->data);
    }
}
