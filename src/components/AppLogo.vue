<script setup lang="ts">
/** `tight` leaves out the margin around the logo, for a mark that fills its box */
defineProps<{ tight?: boolean }>()
</script>

<template>
  <!-- Drawn as a mask in the text colour, so it follows the app's theme. An image
       could only follow the system's colour scheme, which can differ. -->
  <span class="app-logo" :class="{ tight }" aria-hidden="true"></span>
</template>

<style scoped>
.app-logo {
  display: block;
  flex: none;
  background: currentColor;
  mask: url('@/assets/images/logo.svg') center / contain no-repeat;
}

.app-logo.tight {
  mask-size: 124%;
}
</style>
