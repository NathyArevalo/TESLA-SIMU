<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'Proyectos') · ElectroStudio</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body class="min-h-screen bg-slate-950 text-slate-100 antialiased">
    <header class="border-b border-slate-800 bg-slate-900/80">
        <div class="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <a href="{{ route('projects.index') }}" class="flex items-center gap-2">
                <span class="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-600 to-emerald-500 flex items-center justify-center font-black">⚡</span>
                <span class="font-black tracking-tight uppercase text-sm">ElectroStudio <span class="text-blue-400">CAD</span></span>
            </a>
            <nav class="flex items-center gap-1 text-sm font-semibold">
                <a href="{{ route('projects.index') }}" @class(['px-3 py-1.5 rounded-lg transition', 'bg-blue-600 text-white' => request()->routeIs('projects.*'), 'text-slate-300 hover:bg-slate-800' => ! request()->routeIs('projects.*')])>Proyectos</a>
                <a href="{{ route('company.edit') }}" @class(['px-3 py-1.5 rounded-lg transition', 'bg-blue-600 text-white' => request()->routeIs('company.*'), 'text-slate-300 hover:bg-slate-800' => ! request()->routeIs('company.*')])>Empresa y Tarifas</a>
                <a href="{{ route('team.index') }}" @class(['px-3 py-1.5 rounded-lg transition', 'bg-blue-600 text-white' => request()->routeIs('team.*'), 'text-slate-300 hover:bg-slate-800' => ! request()->routeIs('team.*')])>Equipo</a>
                <a href="{{ route('account.edit') }}" @class(['px-3 py-1.5 rounded-lg transition', 'bg-blue-600 text-white' => request()->routeIs('account.*'), 'text-slate-300 hover:bg-slate-800' => ! request()->routeIs('account.*')])>Mi cuenta</a>
            </nav>
            <div class="flex items-center gap-3 text-sm">
                <span class="text-right leading-tight hidden sm:block">
                    <span class="block font-semibold">{{ auth()->user()->name }}</span>
                    <span class="block text-xs text-slate-400">{{ auth()->user()->company?->name }}</span>
                </span>
                <form method="POST" action="{{ route('logout') }}">
                    @csrf
                    <button class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold">Salir</button>
                </form>
            </div>
        </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-6 space-y-5">
        @if (session('status') && ! in_array(session('status'), ['profile-information-updated', 'password-updated'], true))
            <div class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{{ session('status') }}</div>
        @endif
        @if ($errors->any())
            <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 space-y-1">
                @foreach ($errors->all() as $error)
                    <p>{{ $error }}</p>
                @endforeach
            </div>
        @endif

        @yield('content')
    </main>
</body>
</html>
