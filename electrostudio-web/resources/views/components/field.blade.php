@props(['label', 'name', 'type' => 'text', 'value' => null, 'hint' => null])
<label class="block text-sm">
    <span class="block mb-1 font-semibold text-slate-300">{{ $label }}</span>
    <input type="{{ $type }}" name="{{ $name }}" value="{{ $type === 'password' ? '' : old($name, $value) }}"
        {{ $attributes->merge(['class' => 'w-full rounded-lg border bg-slate-950 px-3 py-2 text-white focus:outline-none focus:border-blue-500 '.($errors->has($name) ? 'border-rose-500' : 'border-slate-700')]) }}>
    @if ($hint)
        <span class="block mt-1 text-xs text-slate-400">{{ $hint }}</span>
    @endif
</label>
