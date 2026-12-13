@extends('layouts.app')
@section('title', 'Equipo')

@section('content')
    <div>
        <h1 class="text-2xl font-black">Equipo</h1>
        <p class="text-sm text-slate-400">Todas estas personas ven y editan los proyectos de {{ auth()->user()->company?->name }}.</p>
    </div>

    <div class="rounded-2xl border border-slate-800 bg-slate-900 divide-y divide-slate-800">
        @foreach ($members as $member)
            <div class="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                    <p class="font-semibold">{{ $member->name }} @if ($member->id === auth()->id())<span class="text-xs text-slate-400">(tú)</span>@endif</p>
                    <p class="text-sm text-slate-400">{{ $member->email }}</p>
                </div>
                <div class="flex items-center gap-3">
                    <span class="text-xs font-bold px-2 py-1 rounded-lg bg-slate-800 border border-slate-700">{{ $member->roleLabel() }}</span>
                    @if ($canManage && $member->id !== auth()->id() && $member->role !== \App\Models\User::ROLE_OWNER)
                        <form method="POST" action="{{ route('team.destroy', $member) }}" data-confirm="¿Quitar a {{ $member->name }} del equipo? Sus proyectos quedan en la empresa.">
                            @csrf
                            @method('DELETE')
                            <button class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-700 text-sm">Quitar</button>
                        </form>
                    @endif
                </div>
            </div>
        @endforeach
    </div>

    @if ($canManage)
        <form method="POST" action="{{ route('team.store') }}" class="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 max-w-2xl">
            @csrf
            <h2 class="font-black">Agregar a alguien</h2>
            <div class="grid gap-4 sm:grid-cols-2">
                <x-field label="Nombre" name="name" required />
                <x-field label="Correo" name="email" type="email" required />
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
                <label class="block text-sm">
                    <span class="block mb-1 font-semibold text-slate-300">Rol</span>
                    <select name="role" class="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white">
                        <option value="electricista" @selected(old('role') !== 'admin')>Electricista (ve y edita proyectos)</option>
                        <option value="admin" @selected(old('role') === 'admin')>Administrador (además maneja el equipo)</option>
                    </select>
                </label>
                <x-field label="Contraseña inicial" name="password" type="password" required autocomplete="new-password" hint="Mínimo 8 caracteres. La persona la cambia en «Mi cuenta»." />
            </div>
            <button class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-black">Agregar al equipo</button>
        </form>
    @endif
@endsection
