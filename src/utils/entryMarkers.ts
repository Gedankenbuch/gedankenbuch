import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import shadowUrl from 'leaflet/dist/images/marker-shadow.png'
import type { Entry } from '@/types'
import { entryDate, type EntryMoment } from './entryTime'

const icon = L.icon({
  iconUrl,
  iconRetinaUrl,
  shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
})

export function addTiles(map: L.Map): void {
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: "&copy; <a href='http://osm.org/copyright'>OpenStreetMap</a> contributors",
  }).addTo(map)
}

/** Where an entry is on the map, or null without a usable location. */
export function entryLatLng(entry: Pick<Entry, 'location'>): L.LatLng | null {
  if (!entry.location) return null
  const lat = Number(entry.location.latitude)
  const lng = Number(entry.location.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat >= Number.MAX_VALUE || lng >= Number.MAX_VALUE) return null
  return L.latLng(lat, lng)
}

/** A marker whose popup names the entry and opens it. */
export function entryMarker(
  entry: Pick<Entry, 'title'> & EntryMoment,
  position: L.LatLng,
  locale: string,
  open: () => void,
  /** Said about the entry in brackets, such as that it is a locked one */
  note?: string,
): L.Marker {
  const date = entryDate(entry).toLocaleDateString(locale)
  const link = document.createElement('a')
  link.href = '#'
  link.className = 'text-blue-600 hover:underline font-medium'
  const name = entry.title ? `${date} – ${entry.title}` : date
  link.textContent = note ? `${name} (${note})` : name
  link.addEventListener('click', (event) => {
    event.preventDefault()
    open()
  })
  return L.marker(position, { icon }).bindPopup(link)
}
