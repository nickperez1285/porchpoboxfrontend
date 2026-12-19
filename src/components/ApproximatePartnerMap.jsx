import React, { useEffect } from "react";
import { Circle, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const MapView = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, map, zoom]);
  return null;
};

const ApproximatePartnerMap = ({ locations, selectedId }) => {
  const selected =
    locations.find((location) => location.id === selectedId) || locations[0];
  const center = selected
    ? [selected.lat, selected.lng]
    : [39.8283, -98.5795];

  return (
    <div
      role="region"
      aria-label="Approximate partner locations map"
      style={{ height: 210, borderRadius: 12, overflow: "hidden" }}
    >
      <MapContainer
        center={center}
        zoom={selected ? 11 : 3}
        style={{ width: "100%", height: "100%" }}
        scrollWheelZoom={false}
      >
        <MapView center={center} zoom={selected ? 11 : 3} />
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        {locations.map((location) => (
          <Circle
            key={location.id}
            center={[location.lat, location.lng]}
            radius={3500}
            pathOptions={{
              color: location.id === selectedId ? "#9a7412" : "#1557d6",
              fillColor: location.id === selectedId ? "#d4af37" : "#1557d6",
              fillOpacity: location.id === selectedId ? 0.28 : 0.14,
              weight: location.id === selectedId ? 3 : 2,
            }}
          >
            <Popup>
              <strong>{location.businessName}</strong>
              <br />
              {location.city}
              {location.state ? `, ${location.state}` : ""}
              <br />
              Approximate area
            </Popup>
          </Circle>
        ))}
      </MapContainer>
    </div>
  );
};

export default ApproximatePartnerMap;
