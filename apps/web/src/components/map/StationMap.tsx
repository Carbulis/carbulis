import { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { Ranked } from '../../utils/ranking'
import { fmtPriceShort, isStale } from '../../utils/format'

interface Props {
  items: Ranked[]
  origin: { lat: number; lon: number } | null
  radiusKm: number
  selectedId: string | null
  bestId: string | null
  onSelect: (id: string) => void
  height?: string
}

export default function StationMap({ items, origin, radiusKm, selectedId, bestId, onSelect, height = '100%' }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const ring = useRef<L.LayerGroup | null>(null)
  const cb = useRef(onSelect); cb.current = onSelect

  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([46.6, 2.5], 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    ring.current = L.layerGroup().addTo(m)
    map.current = m
    return () => { m.remove(); map.current = null }
  }, [])

  useEffect(() => {
    const m = map.current, r = ring.current
    if (!m || !r) return
    r.clearLayers()
    if (origin) {
      L.circle([origin.lat, origin.lon], { radius: radiusKm * 1000, color: '#35e08a', weight: 2, dashArray: '6 6', fillOpacity: 0.04, interactive: false }).addTo(r)
      L.circleMarker([origin.lat, origin.lon], { radius: 7, color: '#0b0f0d', weight: 3, fillColor: '#f4f7f5', fillOpacity: 1, interactive: false }).addTo(r)
      m.fitBounds(L.latLng(origin.lat, origin.lon).toBounds(radiusKm * 2000), { padding: [8, 8] })
    }
  }, [origin?.lat, origin?.lon, radiusKm]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = layer.current
    if (!g) return
    g.clearLayers()
    items.slice(0, 120).forEach((it) => {
      const stale = isStale(it.updatedAt)
      const cls = ['price-pin', it.station.id === bestId ? 'best' : '', it.station.id === selectedId ? 'sel' : '', stale ? 'stale' : ''].join(' ')
      const icon = L.divIcon({ className: '', html: `<div class="${cls}">${fmtPriceShort(it.price)}</div>`, iconSize: [56, 24], iconAnchor: [28, 12] })
      const mk = L.marker([it.station.lat, it.station.lon], { icon, keyboard: true, title: `${it.station.city} ${fmtPriceShort(it.price)} €/L`, zIndexOffset: it.station.id === bestId ? 1000 : 0 })
      mk.on('click', () => cb.current(it.station.id))
      mk.addTo(g)
    })
  }, [items, selectedId, bestId])

  return <div ref={el} style={{ height }} className="w-full" role="application" aria-label="Carte des stations : les mêmes stations sont listées sous la carte" />
}
