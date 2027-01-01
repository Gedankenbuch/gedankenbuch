import { watch } from 'vue'
import L from 'leaflet'
import i18n from '@/i18n'
import { useConfigStore } from '@/stores/config'

/**
 * Covers a map while maps are turned off, with a button to turn them on.
 * The map in the sidebar can be too low for more than a small button.
 */
function coverMap(turnOn: () => void): HTMLElement {
  const { t } = i18n.global
  const cover = document.createElement('div')
  cover.className =
    'absolute inset-0 z-[1001] flex flex-col items-center justify-center gap-3 px-4 overflow-hidden [container-type:size] text-center font-sans text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200'
  cover.dataset.test = 'maps-off'
  const text = document.createElement('p')
  text.className = 'hidden [@container(min-height:8rem)]:block'
  text.textContent = t('location.mapsHint')
  const button = document.createElement('button')
  button.type = 'button'
  button.className =
    'btn-secondary py-0.5 text-xs [@container(min-height:8rem)]:min-h-11 [@container(min-height:8rem)]:text-sm'
  button.textContent = t('location.maps')
  button.addEventListener('click', turnOn)
  cover.append(text, button)
  L.DomEvent.disableClickPropagation(cover)
  return cover
}

/** Loads the map itself from OpenStreetMap, as long as maps are turned on. */
export function addTiles(map: L.Map): void {
  const config = useConfigStore()
  const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: "&copy; <a href='http://osm.org/copyright'>OpenStreetMap</a> contributors",
  })
  let cover: HTMLElement | undefined
  const stop = watch(
    () => config.maps,
    (on) => {
      cover?.remove()
      if (on) {
        tiles.addTo(map)
      } else {
        tiles.remove()
        cover = coverMap(() => void config.saveMaps(true))
        map.getContainer().append(cover)
      }
    },
    { immediate: true },
  )
  map.on('unload', stop)
}
