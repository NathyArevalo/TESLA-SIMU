@extends('layouts.app')
@section('title', 'Proyecto nuevo')

@section('content')
    <div class="max-w-xl space-y-4">
        <a href="{{ route('projects.index') }}" class="text-sm text-slate-400 hover:text-white">← Proyectos</a>
        <h1 class="text-2xl font-black">Proyecto nuevo</h1>
        <form method="POST" action="{{ route('projects.store') }}" class="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            @csrf
            <x-field label="Nombre del proyecto" name="name" required autofocus placeholder="Casa Familia López – Santa Tecla" />
            <div class="grid gap-4 sm:grid-cols-2">
                <x-field label="Cliente (opcional)" name="client_name" />
                <x-field label="Dirección (opcional)" name="address" />
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
                <x-field label="Ancho de la construcción (m)" name="width_m" type="number" step="0.05" min="2" max="500" value="10" required />
                <x-field label="Largo de la construcción (m)" name="height_m" type="number" step="0.05" min="2" max="500" value="12" required />
            </div>
            <label class="block text-sm">
                <span class="block mb-1 font-semibold text-slate-300">Criterio eléctrico inicial</span>
                <select name="initial_profile" class="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:outline-none focus:border-blue-500">
                    <option value="sv_std">🇸🇻 Estándar El Salvador (#10 a cajas, tierra #12 en tomas, sin dado Main)</option>
                    <option value="liviano_12">🏡 Residencial Liviano (#12 a cajas, tierra #12, sin dado Main)</option>
                    <option value="con_main">🏛️ Residencia Grande / Alta Carga (con Dado Térmico Main)</option>
                    <option value="nec_estricto">📘 Norma NEC Estricta (tierra en todo + NEC 250.122B + Dado Main)</option>
                </select>
            </label>
            <p class="text-xs text-slate-400">Las medidas y los criterios eléctricos se pueden cambiar en cualquier momento dentro del editor.</p>
            <button class="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 font-black">Crear y abrir el editor</button>
        </form>
    </div>
@endsection
