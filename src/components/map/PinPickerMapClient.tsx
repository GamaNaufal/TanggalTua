"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Coordinates } from "@/lib/domain/types";

export interface PinPickerMapClientProps {
  lat: number;
  lng: number;
  onChange: (coords: Coordinates) => void;
}

export function PinPickerMapClient({
  lat,
  lng,
  onChange,
}: PinPickerMapClientProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const onChangeRef = useRef(onChange);
  const initialCoordsRef = useRef<Coordinates>({ lat, lng });

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) {
      return;
    }

    const start = initialCoordsRef.current;
    const map = L.map(container, {
      center: [start.lat, start.lng],
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const markerLayer = L.layerGroup().addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      const clicked = event?.latlng;
      if (
        clicked &&
        Number.isFinite(clicked.lat) &&
        Number.isFinite(clicked.lng)
      ) {
        onChangeRef.current({
          lat: Number(clicked.lat.toFixed(6)),
          lng: Number(clicked.lng.toFixed(6)),
        });
      }
    });

    mapRef.current = map;
    markerLayerRef.current = markerLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layerGroup = markerLayerRef.current;
    const map = mapRef.current;
    if (!layerGroup) {
      return;
    }

    layerGroup.clearLayers();

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const pin = L.circleMarker([lat, lng], {
        radius: 10,
        fillColor: "#00830F",
        color: "#121916",
        weight: 3,
        opacity: 1,
        fillOpacity: 0.92,
      });
      pin.bindTooltip(`Titik Lokasi (${lat.toFixed(4)}, ${lng.toFixed(4)})`, {
        direction: "top",
      });
      pin.addTo(layerGroup);

      map?.panTo([lat, lng]);
    }
  }, [lat, lng]);

  return (
    <div
      ref={mapContainerRef}
      data-testid="pin-picker-map-canvas"
      aria-label="Kanvas peta pemilih titik lokasi tempat makan"
      className="relative z-0 isolate h-full w-full"
    />
  );
}

export default PinPickerMapClient;
