<script setup lang="ts">
/**
 * Up to four pictures side by side. The arrangement, and how wide the whole
 * is, are chosen so that as little as possible of the pictures is cut off.
 */
import { computed } from 'vue'
import { findBestLayout } from '@/utils/smartCollageLogic'

type Img = {
  src: string
  w?: number
  h?: number
  alt?: string
  /** Gets the biggest place */
  main?: boolean
  placeholder?: boolean
}

const props = withDefaults(
  defineProps<{
    images: Img[]
    /** px between the pictures */
    gap?: number
    /** px */
    borderRadius?: number
  }>(),
  { gap: 8, borderRadius: 8 },
)

const choice = computed(() => findBestLayout(props.images))
</script>

<template>
  <div
    class="smart-collage"
    :class="choice.template.className"
    :style="{ gap: `${gap}px`, aspectRatio: choice.shape, '--tile-radius': `${borderRadius}px` }"
    role="group"
  >
    <div
      v-for="(slot, slotIdx) in choice.template.slots"
      :key="slotIdx"
      class="tile"
      :class="slot.area"
    >
      <slot :image="images[choice.order[slotIdx]]"></slot>
    </div>
  </div>
</template>

<style scoped>
.smart-collage {
  width: 100%;
  max-height: 60vh;
  display: grid;
}

/* Common tile styling */
.tile :deep(img) {
  width: 100%;
  height: 100%;
  border-radius: var(--tile-radius, 8px);
  display: block;
}

/* ---- 1 image ---- */
.collage-1-full {
  grid-template-rows: minmax(0, 1fr);
  grid-template-columns: 1fr;
}
.collage-1-full .A {
  grid-column: 1;
  grid-row: 1;
}

/* ---- 2 images ---- */
.collage-2-even {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: minmax(0, 1fr);
}
.collage-2-even .A {
  grid-column: 1;
  grid-row: 1;
}
.collage-2-even .B {
  grid-column: 2;
  grid-row: 1;
}

.collage-2-hero-left {
  grid-template-columns: 2fr 1fr; /* 2/3 + 1/3 */
  grid-template-rows: minmax(0, 1fr);
}
.collage-2-hero-left .A {
  grid-column: 1;
  grid-row: 1;
}
.collage-2-hero-left .B {
  grid-column: 2;
  grid-row: 1;
}

/* ---- 3 images ---- */
.collage-3-hero-stack {
  grid-template-columns: 2fr 1fr;
  grid-template-rows: repeat(2, minmax(0, 1fr));
}
.collage-3-hero-stack .A {
  grid-column: 1;
  grid-row: 1 / span 2;
}
.collage-3-hero-stack .B {
  grid-column: 2;
  grid-row: 1;
}
.collage-3-hero-stack .C {
  grid-column: 2;
  grid-row: 2;
}

.collage-3-triptych {
  grid-template-columns: 1fr 1fr 1fr;
  grid-template-rows: minmax(0, 1fr);
}
.collage-3-triptych .A {
  grid-column: 1;
  grid-row: 1;
}
.collage-3-triptych .B {
  grid-column: 2;
  grid-row: 1;
}
.collage-3-triptych .C {
  grid-column: 3;
  grid-row: 1;
}

.collage-3-top-banner {
  grid-template-columns: 1fr 1fr 1fr;
  grid-template-rows: minmax(0, 2fr) minmax(0, 1fr);
}
.collage-3-top-banner .A {
  grid-column: 1 / span 3;
  grid-row: 1;
}
.collage-3-top-banner .B {
  grid-column: 1;
  grid-row: 2;
}
.collage-3-top-banner .C {
  grid-column: 2 / span 2;
  grid-row: 2;
}

/* ---- 4 images ---- */
.collage-4-grid {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: repeat(2, minmax(0, 1fr));
}
.collage-4-grid .A {
  grid-column: 1;
  grid-row: 1;
}
.collage-4-grid .B {
  grid-column: 2;
  grid-row: 1;
}
.collage-4-grid .C {
  grid-column: 1;
  grid-row: 2;
}
.collage-4-grid .D {
  grid-column: 2;
  grid-row: 2;
}

.collage-4-hero-three-col {
  grid-template-columns: 1fr 1fr 1fr;
  grid-template-rows: repeat(2, minmax(0, 1fr));
}
.collage-4-hero-three-col .A {
  grid-column: 1 / span 3;
  grid-row: 1;
}
.collage-4-hero-three-col .B {
  grid-column: 1;
  grid-row: 2;
}
.collage-4-hero-three-col .C {
  grid-column: 2;
  grid-row: 2;
}
.collage-4-hero-three-col .D {
  grid-column: 3;
  grid-row: 2;
}

.collage-4-hero-stack {
  grid-template-columns: 2fr 1fr;
  grid-template-rows: repeat(3, minmax(0, 1fr));
}
.collage-4-hero-stack .A {
  grid-column: 1;
  grid-row: 1 / span 3;
}
.collage-4-hero-stack .B {
  grid-column: 2;
  grid-row: 1;
}
.collage-4-hero-stack .C {
  grid-column: 2;
  grid-row: 2;
}
.collage-4-hero-stack .D {
  grid-column: 2;
  grid-row: 3;
}
</style>
