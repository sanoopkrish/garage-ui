<script setup lang="ts">
/** Pop-up body for a live in-app notification (rendered inside a vue-toastification toast). */
defineProps<{ title: string; message: string }>()
</script>

<template>
  <div class="pr-2">
    <p class="text-sm font-semibold leading-snug">{{ title }}</p>
    <p class="text-xs mt-0.5 leading-snug opacity-90 line-clamp-3">{{ message }}</p>
    <p class="text-[10px] mt-1 opacity-70">Click to open</p>
  </div>
</template>
