<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Las páginas no necesitan los estilos compilados para probarse
        $this->withoutVite();
    }

    /** Un proyecto guardado por el editor, como el que manda "Guardar" (mínimo válido). */
    protected function snapshot(array $overrides = []): array
    {
        return array_replace_recursive([
            'format' => 'electrostudio-project',
            'version' => 1,
            'savedAt' => '2026-11-29T12:00:00.000Z',
            'projectName' => 'Casa de prueba',
            'systemKey' => '120/240-2',
            'planConfig' => ['widthM' => 7.0, 'heightM' => 13.0, 'segmentWireOverrides' => new \stdClass],
            'panelBoard' => ['mainBreakerOn' => true],
            'circuits' => [
                ['id' => 'C-1', 'name' => 'Iluminación', 'subDevices' => [['x' => 1], ['x' => 2]]],
                ['id' => 'C-2', 'name' => 'Tomas', 'subDevices' => []],
            ],
            'bomQtyOverrides' => new \stdClass,
            'bg' => ['loaded' => false, 'src' => null],
        ], $overrides);
    }

    /** PNG real de 1×1 píxel. */
    protected function tinyPng(): string
    {
        return base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=');
    }
}
