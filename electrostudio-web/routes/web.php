<?php

use App\Http\Controllers\CompanySettingsController;
use App\Http\Controllers\EditorController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\ProjectDataController;
use App\Http\Controllers\TeamController;
use Illuminate\Support\Facades\Route;

// Entrar, registrarse y recuperar contraseña: los pone Laravel Fortify (config/fortify.php)

Route::get('/', fn () => auth()->check() ? redirect()->route('projects.index') : view('welcome'))->name('home');

Route::middleware('auth')->group(function () {
    // Proyectos de la empresa
    Route::get('/proyectos', [ProjectController::class, 'index'])->name('projects.index');
    Route::get('/proyectos/nuevo', [ProjectController::class, 'create'])->name('projects.create');
    Route::post('/proyectos', [ProjectController::class, 'store'])->name('projects.store');
    Route::post('/proyectos/importar', [ProjectController::class, 'import'])->name('projects.import');
    Route::post('/proyectos/{project}/duplicar', [ProjectController::class, 'duplicate'])->name('projects.duplicate');
    Route::patch('/proyectos/{project}', [ProjectController::class, 'update'])->name('projects.update');
    Route::delete('/proyectos/{project}', [ProjectController::class, 'destroy'])->name('projects.destroy');
    Route::get('/proyectos/{project}/descargar', [ProjectController::class, 'download'])->name('projects.download');
    Route::get('/proyectos/{project}/editor', [EditorController::class, 'show'])->name('projects.editor');

    // Lo que usa el editor para abrir y guardar (misma sesión y CSRF que la página)
    Route::get('/api/proyectos/{project}', [ProjectDataController::class, 'show'])->name('api.projects.show');
    Route::put('/api/proyectos/{project}', [ProjectDataController::class, 'update'])->name('api.projects.save');
    Route::get('/api/proyectos/{project}/fondo', [ProjectDataController::class, 'background'])->name('api.projects.background');
    Route::put('/api/proyectos/{project}/fondo', [ProjectDataController::class, 'storeBackground'])->name('api.projects.background.save');

    // Configuración compartida de la empresa (tarifas, criterios El Salvador / NEC y lista de precios)
    Route::get('/empresa', [CompanySettingsController::class, 'edit'])->name('company.edit');
    Route::put('/empresa', [CompanySettingsController::class, 'update'])->name('company.update');
    Route::get('/empresa/precios/exportar', [CompanySettingsController::class, 'exportPrices'])->name('company.prices.export');
    Route::post('/empresa/precios/importar', [CompanySettingsController::class, 'importPrices'])->name('company.prices.import');
    Route::delete('/empresa/precios', [CompanySettingsController::class, 'resetPrices'])->name('company.prices.reset');
    Route::put('/api/empresa/precios', [CompanySettingsController::class, 'syncPrices'])->name('api.company.prices');
    Route::put('/api/empresa/ajustes', [CompanySettingsController::class, 'syncSettings'])->name('api.company.settings');

    // Equipo y cuenta
    Route::get('/equipo', [TeamController::class, 'index'])->name('team.index');
    Route::post('/equipo', [TeamController::class, 'store'])->name('team.store');
    Route::delete('/equipo/{member}', [TeamController::class, 'destroy'])->name('team.destroy');
    Route::view('/mi-cuenta', 'account.edit')->name('account.edit');
});
