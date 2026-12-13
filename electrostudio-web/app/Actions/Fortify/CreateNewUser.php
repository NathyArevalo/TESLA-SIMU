<?php

namespace App\Actions\Fortify;

use App\Models\Company;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\CreatesNewUsers;

/**
 * Registro de una cuenta nueva: crea la empresa (o el electricista independiente) y su dueño.
 * Las demás personas del equipo las agrega el dueño desde "Equipo".
 */
class CreateNewUser implements CreatesNewUsers
{
    use PasswordValidationRules;

    /**
     * @param  array<string, string>  $input
     *
     * @throws ValidationException
     */
    public function create(array $input): User
    {
        Validator::make($input, [
            'name' => ['required', 'string', 'max:255'],
            'company' => ['required', 'string', 'max:120'],
            'email' => [
                'required',
                'string',
                'email',
                'max:255',
                Rule::unique(User::class),
            ],
            'password' => $this->passwordRules(),
        ], [], [
            'name' => 'nombre',
            'company' => 'empresa',
            'email' => 'correo',
            'password' => 'contraseña',
        ])->validate();

        return DB::transaction(function () use ($input) {
            $company = Company::create(['name' => trim($input['company'])]);

            return User::create([
                'name' => $input['name'],
                'email' => $input['email'],
                'password' => Hash::make($input['password']),
                'company_id' => $company->id,
                'role' => User::ROLE_OWNER,
            ]);
        });
    }
}
