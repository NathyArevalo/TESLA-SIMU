@extends('layouts.guest')
@section('title', 'Crear cuenta')

@section('content')
    <form method="POST" action="{{ route('register') }}" class="space-y-4">
        @csrf
        <x-field label="Tu nombre" name="name" required autofocus autocomplete="name" />
        <x-field label="Empresa" name="company" required hint="Si trabajas por tu cuenta, pon tu nombre o el de tu negocio. Después puedes agregar a tu equipo." />
        <x-field label="Correo" name="email" type="email" required autocomplete="username" />
        <x-field label="Contraseña" name="password" type="password" required autocomplete="new-password" hint="Mínimo 8 caracteres." />
        <x-field label="Repite la contraseña" name="password_confirmation" type="password" required autocomplete="new-password" />
        <button class="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 font-black">Crear cuenta</button>
    </form>
    <p class="text-sm text-slate-400">¿Ya tienes cuenta? <a href="{{ route('login') }}" class="text-blue-400 hover:text-blue-300 font-semibold">Entrar</a></p>
@endsection
