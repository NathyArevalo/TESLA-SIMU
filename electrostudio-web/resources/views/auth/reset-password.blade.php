@extends('layouts.guest')
@section('title', 'Contraseña nueva')

@section('content')
    <form method="POST" action="{{ route('password.update') }}" class="space-y-4">
        @csrf
        <input type="hidden" name="token" value="{{ $request->route('token') }}">
        <x-field label="Correo" name="email" type="email" :value="$request->email" required autocomplete="username" />
        <x-field label="Contraseña nueva" name="password" type="password" required autocomplete="new-password" hint="Mínimo 8 caracteres." />
        <x-field label="Repite la contraseña" name="password_confirmation" type="password" required autocomplete="new-password" />
        <button class="w-full rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 font-black">Guardar contraseña</button>
    </form>
@endsection
