// Páginas de cuenta y proyectos (el editor tiene su propio código, compilado aparte)

// Importar .json: se envía al elegir el archivo
document.querySelectorAll('input[data-autosubmit]').forEach((input) => {
    input.addEventListener('change', () => input.files?.length && input.form?.submit());
});

// Confirmar antes de borrar
document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (e) => {
        if (!window.confirm(form.dataset.confirm)) e.preventDefault();
    });
});
