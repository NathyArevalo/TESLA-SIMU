<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Crear, abrir, guardar (con control de versión), imagen de fondo, importar y descargar proyectos. */
class ProyectosTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->user = User::factory()->create();
    }

    private function guardar(string $url, array $body)
    {
        return $this->actingAs($this->user)->call('PUT', $url, [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], json_encode($body));
    }

    public function test_crear_un_proyecto_abre_el_editor(): void
    {
        $res = $this->actingAs($this->user)->post('/proyectos', [
            'name' => 'Casa López', 'client_name' => 'Familia López', 'width_m' => 8.5, 'height_m' => 14,
        ]);
        $project = Project::firstWhere('name', 'Casa López');
        $res->assertRedirect("/proyectos/{$project->id}/editor");
        $this->assertSame($this->user->company_id, $project->company_id);
        $this->assertSame(0, $project->version);
        $this->assertSame(8.5, $project->width_m);
    }

    public function test_el_editor_recibe_a_donde_cargar_y_guardar(): void
    {
        $index = storage_path('framework/testing/editor-index.html');
        @mkdir(dirname($index), 0777, true);
        file_put_contents($index, '<!DOCTYPE html><html><head><title>ElectroStudio</title></head><body>editor</body></html>');
        config(['electrostudio.editor_index' => $index]);
        $project = Project::factory()->create(['company_id' => $this->user->company_id, 'name' => 'Casa </script> Rara']);

        $html = $this->actingAs($this->user)->get("/proyectos/{$project->id}/editor")->assertOk()->getContent();
        $this->assertStringContainsString('window.ES_SERVER', $html);
        $this->assertStringContainsString('csrf-token', $html);
        $this->assertStringContainsString('<title>Casa &lt;/script&gt; Rara · ElectroStudio</title>', $html);
        // El nombre no puede cerrar la etiqueta <script> (va como JSON escapado)
        $this->assertSame(1, substr_count($html, '</script>'));
        @unlink($index);
    }

    public function test_sin_editor_compilado_lo_dice(): void
    {
        config(['electrostudio.editor_index' => storage_path('no-existe.html')]);
        $project = Project::factory()->create(['company_id' => $this->user->company_id]);
        $this->actingAs($this->user)->get("/proyectos/{$project->id}/editor")->assertStatus(503);
    }

    public function test_otra_empresa_no_ve_ni_guarda_el_proyecto(): void
    {
        $ajeno = Project::factory()->create();
        $this->actingAs($this->user)->get("/proyectos/{$ajeno->id}/editor")->assertForbidden();
        $this->actingAs($this->user)->getJson("/api/proyectos/{$ajeno->id}")->assertForbidden();
        $this->guardar("/api/proyectos/{$ajeno->id}", ['version' => 0, 'snapshot' => $this->snapshot()])->assertForbidden();
        $this->actingAs($this->user)->get("/proyectos/{$ajeno->id}/descargar")->assertForbidden();
        $this->actingAs($this->user)->delete("/proyectos/{$ajeno->id}")->assertForbidden();
    }

    public function test_guardar_sube_la_version_y_conserva_objetos_vacios(): void
    {
        $project = Project::factory()->create(['company_id' => $this->user->company_id]);

        $this->guardar("/api/proyectos/{$project->id}", ['version' => 0, 'snapshot' => $this->snapshot(), 'summary' => ['materialsTotal' => 1764.954]])
            ->assertOk()->assertJson(['version' => 1]);

        $project->refresh();
        $this->assertSame(1, $project->version);
        $this->assertSame(2, $project->circuits_count);
        $this->assertSame(4, $project->points_count); // C-1 + 2 salidas, C-2
        $this->assertSame(1764.95, $project->materials_total);
        $this->assertSame($this->user->id, $project->updated_by);

        // {} sigue siendo {} (no [] ): el editor lo valida así
        $raw = $this->actingAs($this->user)->getJson("/api/proyectos/{$project->id}")->assertOk()->getContent();
        $this->assertStringContainsString('"bomQtyOverrides":{}', $raw);
        $this->assertStringContainsString('"segmentWireOverrides":{}', $raw);
        $this->assertStringContainsString('"projectId":"'.$project->id.'"', $raw);
    }

    public function test_si_otra_persona_guardo_antes_no_se_pisa_su_trabajo(): void
    {
        $project = Project::factory()->create(['company_id' => $this->user->company_id]);
        $this->guardar("/api/proyectos/{$project->id}", ['version' => 0, 'snapshot' => $this->snapshot(['projectName' => 'primero'])])->assertOk();

        // Otro editor abierto con la versión 0 intenta guardar
        $this->guardar("/api/proyectos/{$project->id}", ['version' => 0, 'snapshot' => $this->snapshot(['projectName' => 'segundo'])])
            ->assertStatus(409)->assertJson(['version' => 1]);
        $this->assertStringContainsString('primero', $project->fresh()->data);
    }

    public function test_guardar_rechaza_lo_que_no_es_un_proyecto(): void
    {
        $project = Project::factory()->create(['company_id' => $this->user->company_id]);
        $this->guardar("/api/proyectos/{$project->id}", ['version' => 0, 'snapshot' => ['format' => 'otra-cosa']])->assertStatus(422);
        $this->guardar("/api/proyectos/{$project->id}", ['snapshot' => $this->snapshot()])->assertStatus(422);
        $this->assertSame(0, $project->fresh()->version);
    }

    public function test_la_imagen_del_plano_va_aparte_y_es_privada(): void
    {
        $project = Project::factory()->create(['company_id' => $this->user->company_id]);
        $this->actingAs($this->user)->call('PUT', "/api/proyectos/{$project->id}/fondo", [], [], [], ['CONTENT_TYPE' => 'image/png', 'HTTP_ACCEPT' => 'application/json'], $this->tinyPng())
            ->assertOk()->assertJsonStructure(['backgroundUrl']);
        $project->refresh();
        Storage::disk('local')->assertExists($project->background_path);

        // Si el snapshot trae la imagen incrustada, no se guarda en la base de datos
        $this->guardar("/api/proyectos/{$project->id}", ['version' => 0, 'snapshot' => $this->snapshot(['bg' => ['loaded' => true, 'src' => 'data:image/png;base64,AAAA']])])->assertOk();
        $this->assertStringNotContainsString('data:image', $project->fresh()->data);

        $url = $this->actingAs($this->user)->getJson("/api/proyectos/{$project->id}")->json('backgroundUrl');
        $this->assertStringContainsString("/api/proyectos/{$project->id}/fondo?v=", $url);
        $this->actingAs($this->user)->get($url)->assertOk();
        $this->actingAs(User::factory()->create())->get($url)->assertForbidden();

        // Un archivo que no es imagen se rechaza
        $this->actingAs($this->user)->call('PUT', "/api/proyectos/{$project->id}/fondo", [], [], [], ['CONTENT_TYPE' => 'image/png', 'HTTP_ACCEPT' => 'application/json'], 'no soy una imagen')
            ->assertStatus(422);
    }

    public function test_importar_y_descargar_un_json_del_editor(): void
    {
        $snap = $this->snapshot([
            'projectName' => 'Casa 7x13 importada',
            'planConfig' => ['quote' => ['clientName' => 'Don Carlos', 'address' => 'Soyapango']],
            'bg' => ['loaded' => true, 'src' => 'data:image/png;base64,'.base64_encode($this->tinyPng())],
        ]);
        $file = UploadedFile::fake()->createWithContent('casa.electrostudio.json', json_encode($snap));
        $this->actingAs($this->user)->post('/proyectos/importar', ['file' => $file])->assertRedirect('/proyectos');

        $project = Project::firstWhere('name', 'Casa 7x13 importada');
        $this->assertSame('Don Carlos', $project->client_name);
        $this->assertSame('Soyapango', $project->address);
        $this->assertSame(1, $project->version);
        $this->assertNotNull($project->background_path);
        $this->assertStringNotContainsString('data:image', $project->data);

        // Descargar devuelve el .json con la imagen incrustada otra vez
        $json = $this->actingAs($this->user)->get("/proyectos/{$project->id}/descargar")->assertOk()
            ->assertHeader('Content-Disposition', 'attachment; filename="casa_7x13_importada.electrostudio.json"')->getContent();
        $this->assertStringContainsString('"src":"data:image/png;base64,', $json);

        $bad = UploadedFile::fake()->createWithContent('otro.json', '{"hola":1}');
        $this->actingAs($this->user)->post('/proyectos/importar', ['file' => $bad])->assertSessionHasErrors('snapshot');
    }

    public function test_borrar_solo_quien_lo_creo_o_el_dueno(): void
    {
        $electricista = User::factory()->electrician($this->user->company)->create();
        $delDueno = Project::factory()->create(['company_id' => $this->user->company_id, 'user_id' => $this->user->id]);
        $delElectricista = Project::factory()->create(['company_id' => $this->user->company_id, 'user_id' => $electricista->id]);

        $this->actingAs($electricista)->delete("/proyectos/{$delDueno->id}")->assertForbidden();
        $this->actingAs($electricista)->delete("/proyectos/{$delElectricista->id}")->assertRedirect('/proyectos');
        $this->actingAs($this->user)->delete("/proyectos/{$delDueno->id}")->assertRedirect('/proyectos');
        $this->assertSoftDeleted($delDueno);
        $this->assertSoftDeleted($delElectricista);
    }

    public function test_buscar_y_renombrar(): void
    {
        $p = Project::factory()->create(['company_id' => $this->user->company_id, 'name' => 'Casa Rivas', 'client_name' => 'Marta Rivas']);
        Project::factory()->create(['company_id' => $this->user->company_id, 'name' => 'Bodega Norte']);
        $this->actingAs($this->user)->get('/proyectos?q=Marta')->assertSee('Casa Rivas')->assertDontSee('Bodega Norte');
        $this->patch("/proyectos/{$p->id}", ['name' => 'Casa Rivas (2.ª etapa)', 'client_name' => 'Marta Rivas'])->assertSessionHas('status');
        $this->assertSame('Casa Rivas (2.ª etapa)', $p->fresh()->name);
    }
}
