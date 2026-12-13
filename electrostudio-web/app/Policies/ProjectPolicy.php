<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\User;

/**
 * Cada empresa ve y edita solo sus proyectos. Borrar: quien lo creó, el dueño o un administrador.
 */
class ProjectPolicy
{
    public function view(User $user, Project $project): bool
    {
        return $user->company_id !== null && $user->company_id === $project->company_id;
    }

    public function update(User $user, Project $project): bool
    {
        return $this->view($user, $project);
    }

    public function delete(User $user, Project $project): bool
    {
        return $this->view($user, $project) && ($user->managesCompany() || $project->user_id === $user->id);
    }
}
