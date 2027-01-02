import { onBeforeUnmount, onMounted, ref } from 'vue'

/** How many editing bars are at the lower edge of a phone, where the navigation otherwise is */
export const editingBars = ref(0)

/** For a component with such a bar, for as long as it is there */
export function useEditingBar(): void {
  onMounted(() => editingBars.value++)
  onBeforeUnmount(() => editingBars.value--)
}
