@extends('layouts.guest')
@section('title', 'Entrar')

@section('content')
    <form method="POST" action="{{ route('login') }}" class="space-y-4">
        @csrf
        <x-field label="Correo" name="email" type="email" required autofocus autocomplete="username" />
        <x-field label="Contraseña" name="password" type="password" required autocomplete="current-password" />
        <label class="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" name="remember" class="rounded border-slate-600 bg-slate-950"> Recordarme en esta computadora
        </label>
        <button class="w-full rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 font-black">Entrar</button>
    </form>
    <div class="flex justify-between text-sm">
        <a href="{{ route('password.request') }}" class="text-slate-400 hover:text-white">¿Olvidaste tu contraseña?</a>
        <a href="{{ route('register') }}" class="text-blue-400 hover:text-blue-300 font-semibold">Crear cuenta</a>
    </div>
@endsection
