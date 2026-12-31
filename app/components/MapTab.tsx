"use client";

import React, { useEffect, useRef, useState } from "react";
import { Box, Coffee, EyeOff, MapPin, Moon, Navigation, RefreshCw, Sun } from "lucide-react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { MatchProfile, PublicUser } from "../types";

type FriendPin = {
  id: string;
  name: string;
  initials: string;
  status: string;
  lat: number;
  lng: number;
  gradient: string;
  isMe?: boolean;
};

const CAMPUS_CENTER = {
  CS1: { lat: 21.0469, lng: 105.7851, zoom: 17.5, label: "EPU CS1 • 235 Hoàng Quốc Việt" },
  CS2: { lat: 20.9428, lng: 105.7561, zoom: 17, label: "EPU CS2 • 126 Xóm, Phú Lương" },
};

const GRADIENT_CSS = [
  "linear-gradient(135deg, #f43f5e, #fb923c)",
  "linear-gradient(135deg, #6366f1, #22d3ee)",
  "linear-gradient(135deg, #d946ef, #f472b6)",
  "linear-gradient(135deg, #10b981, #06b6d4)",
];

function createAvatarEl(pin: FriendPin, onClick: () => void) {
  const el = document.createElement("div");
  el.style.cssText =
    "display:flex;flex-direction:column;align-items:center;cursor:pointer;transform:translateY(-8px);";

  const badge = document.createElement("div");
  badge.textContent = pin.name;
  badge.style.cssText =
    "background:rgba(9,9,11,0.88);color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;margin-bottom:4px;white-space:nowrap;border:1px solid rgba(255,255,255,0.22);box-shadow:0 4px 12px rgba(0,0,0,0.35);";

  const circle = document.createElement("div");
  circle.textContent = pin.initials;
  circle.style.cssText = `width:42px;height:42px;border-radius:999px;background:${pin.gradient};border:3px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:13px;box-shadow:0 6px 18px rgba(0,0,0,0.4);${pin.isMe ? "outline:4px solid rgba(56,189,248,0.45);" : ""}`;

  el.appendChild(badge);
  el.appendChild(circle);
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return el;
}

interface MapTabProps {
  user: PublicUser;
  peers: MatchProfile[];
  onInvitePeer: (peerId: string, text: string) => Promise<void>;
}

export default function MapTab({ user, peers, onInvitePeer }: MapTabProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const markersRef = useRef<Record<string, import("maplibre-gl").Marker>>({});
  const watchIdRef = useRef<number | null>(null);

  const [is3D, setIs3D] = useState(true);
  const [darkMap, setDarkMap] = useState(true);
  const [gpsStatus, setGpsStatus] = useState(CAMPUS_CENTER[user.campus].label);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [selected, setSelected] = useState<FriendPin | null>(null);

  const friendPins: FriendPin[] = peers.map((p, idx) => ({
    id: p.id,
    name: p.name,
    initials: p.initials,
    status: p.commonFreeLabel ? `${p.commonFreeLabel} • ${p.status}` : p.status,
    lat: p.lat,
    lng: p.lng,
    gradient: GRADIENT_CSS[idx % GRADIENT_CSS.length],
  }));

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    let isMounted = true;
    const center = CAMPUS_CENTER[user.campus];

    import("maplibre-gl").then((maplibregl) => {
      if (!isMounted || !mapContainerRef.current) return;
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [center.lng, center.lat],
        zoom: center.zoom,
        pitch: 58,
        bearing: -18,
      });

      mapRef.current = map;

      friendPins.forEach((f) => {
        markersRef.current[f.id] = new maplibregl.Marker({
          element: createAvatarEl(f, () => setSelected(f)),
        })
          .setLngLat([f.lng, f.lat])
          .addTo(map);
      });

      if (user.settings.shareLocation && !user.settings.ghostMode) {
        const mePin: FriendPin = {
          id: "me",
          name: `${user.fullName} (Bạn)`,
          initials: user.initials,
          status: "Đang bật chia sẻ vị trí",
          lat: center.lat,
          lng: center.lng,
          gradient: "linear-gradient(135deg, #3b82f6, #06b6d4)",
          isMe: true,
        };
        markersRef.current["me"] = new maplibregl.Marker({
          element: createAvatarEl(mePin, () => setSelected(mePin)),
        })
          .setLngLat([mePin.lng, mePin.lat])
          .addTo(map);
      }
    });

    return () => {
      isMounted = false;
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersRef.current = {};
      }
    };
    // Initialize map once per user session; campus switches use flyTo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, user.settings.shareLocation, user.settings.ghostMode]);

  const toggle3D = () => {
    const next = !is3D;
    setIs3D(next);
    mapRef.current?.easeTo({
      pitch: next ? 58 : 0,
      bearing: next ? -18 : 0,
      duration: 700,
    });
  };

  const flyTo = (lat: number, lng: number, zoom: number, label: string) => {
    mapRef.current?.flyTo({
      center: [lng, lat],
      zoom,
      pitch: is3D ? 58 : 0,
      duration: 1100,
    });
    setGpsStatus(label);
  };

  const startLiveGPS = () => {
    if (user.settings.ghostMode) {
      setGpsStatus("Chế độ Bóng ma đang bật — tắt trong Cài đặt để cập nhật GPS");
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus("Trình duyệt không hỗ trợ GPS");
      return;
    }
    setGpsStatus("Đang khóa GPS độ chính xác cao...");
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    let firstFix = true;
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        const acc = Math.round(pos.coords.accuracy);
        setAccuracy(acc);
        markersRef.current["me"]?.setLngLat([lng, lat]);
        setGpsStatus(`GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)} (±${acc}m)`);
        if (firstFix) {
          firstFix = false;
          mapRef.current?.flyTo({
            center: [lng, lat],
            zoom: 18,
            pitch: is3D ? 58 : 0,
            duration: 1100,
          });
        }
      },
      () => setGpsStatus(`Chưa cấp quyền GPS (đang hiện ${user.campus})`),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );
  };

  return (
    <div className="p-4 flex-1 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex bg-zinc-900 border border-white/10 rounded-full p-1 text-xs">
          <button
            type="button"
            onClick={() =>
              flyTo(CAMPUS_CENTER.CS1.lat, CAMPUS_CENTER.CS1.lng, 17.5, CAMPUS_CENTER.CS1.label)
            }
            className="px-3 py-1.5 rounded-full font-semibold hover:bg-white/10 cursor-pointer"
          >
            CS1
          </button>
          <button
            type="button"
            onClick={() =>
              flyTo(CAMPUS_CENTER.CS2.lat, CAMPUS_CENTER.CS2.lng, 17, CAMPUS_CENTER.CS2.label)
            }
            className="px-3 py-1.5 rounded-full font-semibold hover:bg-white/10 cursor-pointer"
          >
            CS2
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggle3D}
            className={`px-2.5 h-8 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition ${
              is3D ? "bg-indigo-500 text-white border-indigo-400" : "bg-zinc-900 text-zinc-300 border-white/10"
            }`}
          >
            <Box className="w-3.5 h-3.5" /> {is3D ? "3D" : "2D"}
          </button>
          <button
            type="button"
            onClick={() => setDarkMap((v) => !v)}
            aria-label="Đổi nền bản đồ sáng tối"
            className="w-8 h-8 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center cursor-pointer"
          >
            {darkMap ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-indigo-400" />}
          </button>
          <button
            type="button"
            onClick={startLiveGPS}
            className="px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer bg-emerald-500 text-black"
          >
            <Navigation className="w-3.5 h-3.5" /> Vị trí tôi
          </button>
        </div>
      </div>

      <div className="relative w-full flex-1 min-h-[450px] rounded-[32px] overflow-hidden border border-white/15 shadow-2xl bg-zinc-900">
        <div
          ref={mapContainerRef}
          className={`w-full h-full min-h-[450px] ${darkMap ? "epu-dark-map" : ""}`}
        />

        <div className="absolute top-3 left-3 bg-black/75 backdrop-blur-md text-white text-[11px] font-semibold px-3 py-1.5 rounded-full border border-white/15 flex items-center gap-1.5 pointer-events-none">
          {user.settings.ghostMode ? (
            <>
              <EyeOff className="w-3.5 h-3.5 text-purple-300" /> Chế độ Bóng ma
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Live Map • {friendPins.length} bạn
              {accuracy !== null && <span className="text-emerald-300 ml-1">±{accuracy}m</span>}
            </>
          )}
        </div>

        {selected && (
          <div className="absolute bottom-3 left-3 right-3 bg-zinc-950/90 backdrop-blur-xl border border-white/15 text-white rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{selected.name}</p>
              <p className="text-xs text-emerald-400 truncate">{selected.status}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!selected.isMe && (
                <button
                  type="button"
                  onClick={async () => {
                    await onInvitePeer(
                      selected.id,
                      `Thấy bạn đang ở gần trên Bản đồ EPU! ${selected.status} — đi cafe/học nhóm không?`
                    );
                    setSelected(null);
                  }}
                  className="text-xs bg-rose-500 text-white px-3 py-1.5 rounded-full font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Coffee className="w-3.5 h-3.5" /> Rủ đi
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs bg-white/10 px-2.5 py-1.5 rounded-full cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={startLiveGPS}
        className="w-full bg-zinc-900 border border-white/10 rounded-2xl px-4 py-3 flex items-center justify-between text-xs cursor-pointer hover:bg-zinc-800 transition"
      >
        <span className="flex items-center gap-2 text-zinc-200 truncate">
          <MapPin className="w-4 h-4 text-rose-400 shrink-0" /> {gpsStatus}
        </span>
        <span className="text-emerald-400 font-semibold flex items-center gap-1 shrink-0">
          <RefreshCw className="w-3.5 h-3.5" /> Bám GPS
        </span>
      </button>
    </div>
  );
}
