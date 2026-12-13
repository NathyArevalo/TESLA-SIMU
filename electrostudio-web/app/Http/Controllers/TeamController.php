<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\View\View;

/**
 * Equipo de la empresa: el dueño y los administradores agregan electricistas o administradores
 * con una contraseña inicial (cada quien la cambia después en "Mi cuenta").
 */
class TeamController extends Controller
{
    public function index(Request $request): View
    {
        $members = User::query()
            ->where('company_id', $request->user()->company_id)
            ->orderByRaw("case role when 'owner' then 0 when 'admin' then 1 else 2 end")
            ->orderBy('name')
            ->get();

        return view('team.index', ['members' => $members, 'canManage' => $request->user()->managesCompany()]);
    }

    public function store(Request $request): RedirectResponse
    {
        abort_unless($request->user()->managesCompany(), 403);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique(User::class)],
            'role' => ['required', Rule::in([User::ROLE_ADMIN, User::ROLE_ELECTRICIAN])],
            'password' => ['required', 'string', Password::default()],
        ], [], ['name' => 'nombre', 'email' => 'correo', 'role' => 'rol', 'password' => 'contraseña inicial']);

        $member = User::create($data + ['company_id' => $request->user()->company_id]);

        return back()->with('status', "Se agregó a {$member->name}. Pásale su correo y la contraseña inicial; la puede cambiar en «Mi cuenta».");
    }

    public function destroy(Request $request, User $member): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->managesCompany() && $member->company_id === $user->company_id, 403);
        if ($member->id === $user->id || $member->role === User::ROLE_OWNER) {
            return back()->withErrors(['member' => 'No se puede quitar al dueño de la cuenta ni a uno mismo.']);
        }
        $member->delete();

        return back()->with('status', "Se quitó a {$member->name} del equipo. Sus proyectos quedan en la empresa.");
    }
}
