@extends('layouts.app')
@section('title', 'Mi cuenta')

@section('content')
    <h1 class="text-2xl font-black">Mi cuenta</h1>

    @if (session('status') === 'profile-information-updated')
        <div class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">Datos actualizados.</div>
    @elseif (session('status') === 'password-updated')
        <div class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">Contraseña cambiada.</div>
    @endif

    <div class="grid gap-5 lg:grid-cols-2">
        <form method="POST" action="{{ route('user-profile-information.update') }}" class="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            @csrf
            @method('PUT')
            <h2 class="font-black">Mis datos</h2>
            @foreach ($errors->updateProfileInformation->all() as $error)
                <p class="text-sm text-rose-300">{{ $error }}</p>
            @endforeach
            <x-field label="Nombre" name="name" :value="auth()->user()->name" required autocomplete="name" />
            <x-field label="Correo" name="email" type="email" :value="auth()->user()->email" required autocomplete="username" />
            <p class="text-sm text-slate-400">Empresa: <b class="text-slate-200">{{ auth()->user()->company?->name }}</b> · Rol: <b class="text-slate-200">{{ auth()->user()->roleLabel() }}</b></p>
            <button class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 font-black">Guardar</button>
        </form>

        <form method="POST" action="{{ route('user-password.update') }}" class="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            @csrf
            @method('PUT')
            <h2 class="font-black">Cambiar contraseña</h2>
            @foreach ($errors->updatePassword->all() as $error)
                <p class="text-sm text-rose-300">{{ $error }}</p>
            @endforeach
            <x-field label="Contraseña actual" name="current_password" type="password" required autocomplete="current-password" />
            <x-field label="Contraseña nueva" name="password" type="password" required autocomplete="new-password" hint="Mínimo 8 caracteres." />
            <x-field label="Repite la contraseña nueva" name="password_confirmation" type="password" required autocomplete="new-password" />
            <button class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 font-black">Cambiar contraseña</button>
        </form>
    </div>
@endsection
