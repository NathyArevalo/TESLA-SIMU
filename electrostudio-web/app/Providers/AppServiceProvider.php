<?php

namespace App\Providers;

use Illuminate\Pagination\Paginator;
use Illuminate\Support\Carbon;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Fechas en español ("hace 5 minutos")
        Carbon::setLocale(config('app.locale'));

        // Contraseñas: mínimo 8 caracteres
        Password::defaults(fn () => Password::min(8));

        Paginator::defaultView('pagination::tailwind');
    }
}
