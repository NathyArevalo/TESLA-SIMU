<?php

return [
    /*
    | Página del editor (el mismo ElectroStudio de siempre, compilado para el servidor).
    | Se genera desde la carpeta del editor con:  npm run build:web
    */
    'editor_index' => env('ELECTROSTUDIO_EDITOR_INDEX', public_path('editor/index.html')),
];
