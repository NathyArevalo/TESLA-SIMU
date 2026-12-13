<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Project;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Project>
 */
class ProjectFactory extends Factory
{
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => 'Casa '.fake()->lastName(),
            'client_name' => fake()->name(),
            'width_m' => 7,
            'height_m' => 13,
        ];
    }
}
