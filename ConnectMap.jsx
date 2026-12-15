import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./connect-map.css";

const pin = (kind) => L.divIcon({
  className: "coupfie-map-pin-wrap",
  html: `<div class="coupfie-map-pin ${kind}"><span></span></div>`,
  iconSize: [34, 42],
  iconAnchor: [17, 38],
  popupAnchor: [0, -34]
});

function FitPoints({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView([points[0].latitude, points[0].longitude], 15);
      return;
    }
    const bounds = L.latLngBounds(points.map(point => [point.latitude, point.longitude]));
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 });
  }, [map, points.map(point => `${point.latitude},${point.longitude}`).join("|")]);
  return null;
}

export default function ConnectMap({ mine, partner, myName = "You", partnerName = "Your partner" }) {
  const points = [mine, partner].filter(point =>
    Number.isFinite(Number(point?.latitude)) && Number.isFinite(Number(point?.longitude))
  );
  const center = points.length
    ? [Number(points[0].latitude), Number(points[0].longitude)]
    : [6.5, 3.5];

  return (
    <div className="connect-map-shell">
      <div className="connect-map-legend">
        <span><i className="mine-dot" /> {myName}</span>
        <span><i className="partner-dot" /> {partnerName}</span>
      </div>
      <MapContainer center={center} zoom={13} scrollWheelZoom={true} className="connect-map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitPoints points={points} />
        {mine && Number.isFinite(Number(mine.latitude)) && Number.isFinite(Number(mine.longitude)) && <>
          <Circle center={[Number(mine.latitude), Number(mine.longitude)]} radius={Math.max(15, Number(mine.accuracy_m) || 35)} pathOptions={{ color: "#e8757b", fillColor: "#e8757b", fillOpacity: 0.1, weight: 1 }} />
          <Marker position={[Number(mine.latitude), Number(mine.longitude)]} icon={pin("mine")}>
            <Popup><b>{myName}</b><br />Updated {new Date(mine.updated_at || mine.recorded_at || Date.now()).toLocaleString()}</Popup>
          </Marker>
        </>}
        {partner && Number.isFinite(Number(partner.latitude)) && Number.isFinite(Number(partner.longitude)) && <>
          <Circle center={[Number(partner.latitude), Number(partner.longitude)]} radius={Math.max(15, Number(partner.accuracy_m) || 35)} pathOptions={{ color: "#8b75d9", fillColor: "#8b75d9", fillOpacity: 0.1, weight: 1 }} />
          <Marker position={[Number(partner.latitude), Number(partner.longitude)]} icon={pin("partner")}>
            <Popup><b>{partnerName}</b><br />Updated {new Date(partner.updated_at || partner.recorded_at || Date.now()).toLocaleString()}</Popup>
          </Marker>
        </>}
      </MapContainer>
      {!points.length && <p className="connect-map-empty">Start location sharing to see your location here.</p>}
      <small className="connect-map-credit">Map data © OpenStreetMap contributors</small>
    </div>
  );
}
