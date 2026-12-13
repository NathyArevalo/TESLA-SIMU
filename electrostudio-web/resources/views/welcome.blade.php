<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>ElectroStudio · Instalaciones eléctricas residenciales</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body class="min-h-screen bg-slate-950 text-slate-100 antialiased">
    <header class="mx-auto max-w-5xl px-4 py-5 flex items-center justify-between">
        <span class="flex items-center gap-2">
            <span class="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-600 to-emerald-500 flex items-center justify-center font-black">⚡</span>
            <span class="font-black tracking-tight uppercase">ElectroStudio <span class="text-blue-400">CAD</span></span>
        </span>
        <nav class="flex gap-2 text-sm font-semibold">
            <a href="{{ route('login') }}" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700">Entrar</a>
            <a href="{{ route('register') }}" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500">Crear cuenta</a>
        </nav>
    </header>
    <main class="mx-auto max-w-5xl px-4 py-10 space-y-10">
        <section class="space-y-4 max-w-3xl">
            <h1 class="text-3xl sm:text-4xl font-black leading-tight">Del plano de la casa al presupuesto y la hoja de obra, según NEC.</h1>
            <p class="text-slate-300 text-lg">Coloca luces, tomas y apagadores sobre el plano. ElectroStudio arma las cajas de registro, la tubería y los conductores, balancea el tablero y te da la lista de materiales y la cotización para el cliente.</p>
        </section>
        <section class="grid gap-3 sm:grid-cols-5 text-sm">
            @foreach ([['1', 'Plano', 'Pega o sube el plano y calibra la escala'], ['2', 'Elementos', 'Luces, tomas, apagadores y equipos de 240 V'], ['3', 'Cajas y tubería', 'Cajas de registro, ductos y conductores'], ['4', 'Revisar', 'Balanceo del tablero, unifilar y 3D'], ['5', 'Entregar', 'Cotización, materiales y documentos de obra']] as [$n, $t, $d])
                <div class="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-1">
                    <span class="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-xs font-black">{{ $n }}</span>
                    <p class="font-black">{{ $t }}</p>
                    <p class="text-slate-400">{{ $d }}</p>
                </div>
            @endforeach
        </section>
    </main>
</body>
</html>
