@extends('layouts.guest')
@section('title', 'Recuperar contraseña')

@section('content')
    <p class="text-sm text-slate-300">Escribe tu correo y te mandamos un enlace para poner una contraseña nueva.</p>
    <form method="POST" action="{{ route('password.email') }}" class="space-y-4">
        @csrf
        <x-field label="Correo" name="email" type="email" required autofocus autocomplete="username" />
        <button class="w-full rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 font-black">Enviar enlace</button>
    </form>
    <a href="{{ route('login') }}" class="text-sm text-slate-400 hover:text-white">← Volver a entrar</a>
@endsection
