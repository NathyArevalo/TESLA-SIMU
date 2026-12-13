<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Registro, entrada, equipo de la empresa y quién ve qué. */
class CuentasTest extends TestCase
{
    use RefreshDatabase;

    public function test_registrarse_crea_la_empresa_y_su_dueno(): void
    {
        $this->post('/register', [
            'name' => 'Ana Pérez',
            'company' => 'Instalaciones Pérez',
            'email' => 'ana@example.com',
            'password' => 'clave-segura-1',
            'password_confirmation' => 'clave-segura-1',
        ])->assertRedirect('/proyectos');

        $user = User::firstWhere('email', 'ana@example.com');
        $this->assertAuthenticatedAs($user);
        $this->assertSame(User::ROLE_OWNER, $user->role);
        $this->assertSame('Instalaciones Pérez', $user->company->name);
    }

    public function test_registrarse_sin_empresa_no_se_puede(): void
    {
        $this->post('/register', [
            'name' => 'Ana', 'email' => 'ana@example.com', 'password' => 'clave-segura-1', 'password_confirmation' => 'clave-segura-1',
        ])->assertSessionHasErrors('company');
        $this->assertSame(0, Company::count());
    }

    public function test_las_paginas_piden_entrar_y_los_mensajes_estan_en_espanol(): void
    {
        $this->get('/proyectos')->assertRedirect('/login');
        $this->get('/login')->assertOk()->assertSee('Entrar')->assertSee('¿Olvidaste tu contraseña?');
        $this->get('/register')->assertOk()->assertSee('Empresa');

        $user = User::factory()->create();
        $this->post('/login', ['email' => $user->email, 'password' => 'otra-cosa'])
            ->assertSessionHasErrors(['email' => 'El correo o la contraseña no son correctos.']);
    }

    public function test_entrar_lleva_a_los_proyectos_de_la_empresa(): void
    {
        $user = User::factory()->create();
        Project::factory()->create(['company_id' => $user->company_id, 'name' => 'Casa Mía']);
        Project::factory()->create(['name' => 'Casa de Otra Empresa']);

        $this->post('/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/proyectos');
        $this->get('/proyectos')->assertOk()->assertSee('Casa Mía')->assertDontSee('Casa de Otra Empresa');
        $this->get('/')->assertRedirect('/proyectos');
    }

    public function test_el_dueno_agrega_y_quita_electricistas(): void
    {
        $owner = User::factory()->create();
        $this->actingAs($owner)->post('/equipo', [
            'name' => 'Luis Gómez', 'email' => 'luis@example.com', 'role' => 'electricista', 'password' => 'inicial-123',
        ])->assertSessionHas('status');

        $luis = User::firstWhere('email', 'luis@example.com');
        $this->assertSame($owner->company_id, $luis->company_id);
        $this->assertSame(User::ROLE_ELECTRICIAN, $luis->role);
        $this->get('/equipo')->assertSee('Luis Gómez')->assertSee('Electricista');

        // Luis entra con la contraseña inicial y ve los proyectos de la empresa
        $p = Project::factory()->create(['company_id' => $owner->company_id, 'name' => 'Casa del Equipo']);
        $this->post('/logout');
        $this->post('/login', ['email' => 'luis@example.com', 'password' => 'inicial-123'])->assertRedirect('/proyectos');
        $this->get('/proyectos')->assertSee('Casa del Equipo');

        // Un electricista no maneja el equipo
        $this->post('/equipo', ['name' => 'X', 'email' => 'x@example.com', 'role' => 'admin', 'password' => 'inicial-123'])->assertForbidden();
        $this->delete("/equipo/{$owner->id}")->assertForbidden();

        // El dueño lo quita; sus proyectos quedan
        $this->actingAs($owner)->delete("/equipo/{$luis->id}")->assertSessionHas('status');
        $this->assertNull(User::find($luis->id));
        $this->assertNotNull($p->fresh());
    }

    public function test_no_se_puede_quitar_al_dueno_ni_a_gente_de_otra_empresa(): void
    {
        $owner = User::factory()->create();
        $admin = User::factory()->create(['company_id' => $owner->company_id, 'role' => User::ROLE_ADMIN]);
        $ajeno = User::factory()->create();

        $this->actingAs($admin)->delete("/equipo/{$owner->id}")->assertSessionHasErrors('member');
        $this->actingAs($admin)->delete("/equipo/{$ajeno->id}")->assertForbidden();
        $this->assertNotNull($owner->fresh());
        $this->assertNotNull($ajeno->fresh());
    }

    public function test_mi_cuenta_cambia_nombre_y_contrasena(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->get('/mi-cuenta')->assertOk()->assertSee('Cambiar contraseña');
        $this->put('/user/profile-information', ['name' => 'Nombre Nuevo', 'email' => $user->email])->assertSessionHasNoErrors();
        $this->put('/user/password', ['current_password' => 'password', 'password' => 'nueva-clave-9', 'password_confirmation' => 'nueva-clave-9'])->assertSessionHasNoErrors();
        $this->assertSame('Nombre Nuevo', $user->fresh()->name);
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('nueva-clave-9', $user->fresh()->password));
    }
}
