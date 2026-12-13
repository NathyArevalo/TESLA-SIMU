@extends('layouts.app')
@section('title', 'Proyectos')

@section('content')
    <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
            <h1 class="text-2xl font-black">Proyectos</h1>
            <p class="text-sm text-slate-400">Todos los proyectos de {{ auth()->user()->company?->name }}. Se guardan solos mientras trabajas.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
            <form method="POST" action="{{ route('projects.import') }}" enctype="multipart/form-data" class="flex items-center gap-2" id="import-form">
                @csrf
                <label class="cursor-pointer px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold" title="Abrir un proyecto exportado desde el editor (.json)">
                    📥 Importar .json
                    <input type="file" name="file" accept=".json,application/json" class="hidden" data-autosubmit>
                </label>
            </form>
            <a href="{{ route('projects.create') }}" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-black">+ Proyecto nuevo</a>
        </div>
    </div>

    <form method="GET" action="{{ route('projects.index') }}">
        <input type="search" name="q" value="{{ $q }}" placeholder="🔎 Buscar por nombre, cliente o dirección…"
            class="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500">
    </form>

    @if ($projects->isEmpty())
        <div class="rounded-2xl border border-dashed border-slate-700 p-10 text-center space-y-3">
            <p class="text-lg font-black">{{ $q !== '' ? 'No hay proyectos que coincidan con la búsqueda.' : 'Todavía no hay proyectos.' }}</p>
            @if ($q === '')
                <p class="text-slate-400 text-sm">Crea uno nuevo con las medidas de la casa, o importa un .json que hayas exportado del ElectroStudio de escritorio.</p>
                <a href="{{ route('projects.create') }}" class="inline-block px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-black">+ Proyecto nuevo</a>
            @endif
        </div>
    @else
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @foreach ($projects as $project)
                <article class="rounded-2xl border border-slate-800 bg-slate-900 p-4 flex flex-col gap-3">
                    <div class="space-y-0.5">
                        <h2 class="font-black leading-tight">{{ $project->name }}</h2>
                        <p class="text-sm text-slate-400">
                            {{ $project->client_name ?: 'Sin cliente' }}@if ($project->address) · {{ $project->address }}@endif
                        </p>
                    </div>
                    <dl class="grid grid-cols-3 gap-2 text-center text-xs">
                        <div class="rounded-lg bg-slate-950 border border-slate-800 p-2">
                            <dt class="text-slate-400">Medidas</dt>
                            <dd class="font-mono font-bold">{{ rtrim(rtrim(number_format($project->width_m, 2), '0'), '.') }}×{{ rtrim(rtrim(number_format($project->height_m, 2), '0'), '.') }} m</dd>
                        </div>
                        <div class="rounded-lg bg-slate-950 border border-slate-800 p-2">
                            <dt class="text-slate-400">Circuitos</dt>
                            <dd class="font-mono font-bold">{{ $project->circuits_count }} · {{ $project->points_count }} pts</dd>
                        </div>
                        <div class="rounded-lg bg-slate-950 border border-slate-800 p-2">
                            <dt class="text-slate-400">Materiales</dt>
                            <dd class="font-mono font-bold text-emerald-300">${{ number_format($project->materials_total, 2) }}</dd>
                        </div>
                    </dl>
                    <p class="text-xs text-slate-500">
                        Guardado {{ $project->updated_at->diffForHumans() }}@if ($project->editor) por {{ $project->editor->name }}@endif
                    </p>
                    <div class="mt-auto flex items-center gap-2">
                        <a href="{{ route('projects.editor', $project) }}" class="flex-1 text-center px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-black">Abrir</a>
                        <form method="POST" action="{{ route('projects.duplicate', $project) }}">
                            @csrf
                            <button class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm" title="Duplicar proyecto">📋</button>
                        </form>
                        @if ($project->data)
                            <a href="{{ route('projects.download', $project) }}" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm" title="Descargar como .json (respaldo)">📤</a>
                        @endif
                        @can('delete', $project)
                            <form method="POST" action="{{ route('projects.destroy', $project) }}" data-confirm="¿Eliminar «{{ $project->name }}»?">
                                @csrf
                                @method('DELETE')
                                <button class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-700 text-sm" title="Eliminar">🗑️</button>
                            </form>
                        @endcan
                    </div>
                    <details class="text-xs text-slate-400">
                        <summary class="cursor-pointer hover:text-slate-200 select-none">✎ Editar nombre, cliente o dirección</summary>
                        <form method="POST" action="{{ route('projects.update', $project) }}" class="mt-2 space-y-2 pt-2 border-t border-slate-800">
                            @csrf
                            @method('PATCH')
                            <input type="text" name="name" value="{{ $project->name }}" required maxlength="150" placeholder="Nombre del proyecto" class="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white text-xs">
                            <div class="grid grid-cols-2 gap-2">
                                <input type="text" name="client_name" value="{{ $project->client_name }}" maxlength="150" placeholder="Cliente" class="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white text-xs">
                                <input type="text" name="address" value="{{ $project->address }}" maxlength="255" placeholder="Dirección" class="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white text-xs">
                            </div>
                            <button class="w-full rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold py-1.5">Guardar datos</button>
                        </form>
                    </details>
                </article>
            @endforeach
        </div>
        {{ $projects->links() }}
    @endif
@endsection
