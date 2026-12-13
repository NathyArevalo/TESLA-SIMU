<?php

// Solo los mensajes que usa ElectroStudio; los demás caen en el texto en inglés de Laravel.
return [
    'confirmed' => 'La confirmación de :attribute no coincide.',
    'current_password' => 'La contraseña actual no es correcta.',
    'email' => 'El :attribute debe ser un correo válido.',
    'file' => ':attribute debe ser un archivo.',
    'in' => 'El :attribute elegido no es válido.',
    'max' => [
        'numeric' => ':attribute no puede ser mayor que :max.',
        'file' => ':attribute no puede pesar más de :max kilobytes.',
        'string' => ':attribute no puede tener más de :max caracteres.',
    ],
    'min' => [
        'numeric' => ':attribute debe ser al menos :min.',
        'string' => ':attribute debe tener al menos :min caracteres.',
    ],
    'numeric' => ':attribute debe ser un número.',
    'password' => [
        'letters' => ':attribute debe tener al menos una letra.',
        'mixed' => ':attribute debe tener mayúsculas y minúsculas.',
        'numbers' => ':attribute debe tener al menos un número.',
        'symbols' => ':attribute debe tener al menos un símbolo.',
        'uncompromised' => 'Esa :attribute apareció en una filtración de datos; elige otra.',
    ],
    'required' => 'Falta :attribute.',
    'string' => ':attribute debe ser texto.',
    'unique' => 'Ya existe una cuenta con ese :attribute.',

    'attributes' => [
        'name' => 'nombre',
        'email' => 'correo',
        'password' => 'contraseña',
        'current_password' => 'contraseña actual',
        'company' => 'empresa',
    ],
];
