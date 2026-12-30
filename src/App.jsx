import React, { useState, useEffect, useCallback, useRef } from "react";
import { open } from "@tauri-apps/plugin-shell";
import {useAptabase} from "@aptabase/react";
import {getDeviceInfo} from "./getDeviceInfo.js";
import {DownloadPopup} from "./DownloadPopup.jsx";
import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
const DEFPOSTER = "/defposter.jpg";

// ==========================================
// CONFIGURATION & SERVERS
// ==========================================
const API_KEY = "57a8578601f52f3ab3457fb2545693b1";
const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";
const SITE_BASE_URL = "https://valyria-showtime.vercel.app";

const SERVERS_URL = "/servers.json"; // put servers.json in your /public folder
const FAVORITES_KEY = "favorite_servers";

// Card colors, reused in order if servers.json has more entries
const SERVER_GRADIENTS = [
  "linear-gradient(135deg, #F093FB, #F5576C)",
  "linear-gradient(135deg, #667EEA, #764BA2)",
  "linear-gradient(135deg, #4FACFE, #00F2FE)",
  "linear-gradient(135deg, #43E97B, #38F9D7)",
  "linear-gradient(135deg, #150E40, #13102B)",
  "linear-gradient(135deg, #FC5C7D, #6A82FB)",
  "linear-gradient(135deg, #11998E, #38EF7D)",
  "linear-gradient(135deg, #6441A5, #2A0845)",
  "linear-gradient(135deg, #FA709A, #FEE140)",
  "linear-gradient(135deg, #FFB75E, #ED8F03)",
  "linear-gradient(135deg, #30CFD0, #330867)",
  "linear-gradient(135deg, #A8EDEA, #FED6E3)",
  "linear-gradient(135deg, #FF9A56, #FF6A95)",
  "linear-gradient(135deg, #FFD194, #D1913C)",
  "linear-gradient(135deg, #89F7FE, #66A6FF)",
  "linear-gradient(135deg, #FEB692, #EA5455)",
  "linear-gradient(135deg, #CE9FFC, #7367F0)",
  "linear-gradient(135deg, #90F7EC, #32CCBC)",
  "linear-gradient(135deg, #FFF6B7, #F6416C)",
  "linear-gradient(135deg, #E1F5C4, #EDE574)",
];

// Read JSON from localStorage without crashing on corrupted data
const readStorage = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
};

// Fill the {id} {season} {episode} {imdbId} placeholders.
// Returns null when this server can't play the selected title.
const buildServerUrl = (server, type, { id, season, episode, imdbId }) => {
  const template = type === "tv" ? server.tv : server.movie;
  if (!template) return null;
  if (template.includes("{imdbId}") && (!imdbId || imdbId === "null")) return null;
  const values = { id, season, episode, imdbId };
  return template.replace(/\{(id|season|episode|imdbId)\}/g, (_, key) => values[key]);
};

// ==========================================
// LIST PAGE CATEGORIES
// ==========================================
const LIST_CATEGORIES = {
  trendingWeek: {
    endpoint: "/trending/all/week",
    mediaType: "movie",
    title: "Trending This Week",
  },
  upcomingMovies: {
    endpoint: "/movie/upcoming",
    mediaType: "movie",
    title: "Upcoming Movies",
  },
  airingToday: {
    endpoint: "/tv/airing_today",
    mediaType: "tv",
    title: "Airing Today TV",
  },
  topRatedMovies: {
    endpoint: "/movie/top_rated",
    mediaType: "movie",
    title: "Top Rated Movies",
  },
  topRatedTv: {
    endpoint: "/tv/top_rated",
    mediaType: "tv",
    title: "Top Rated TV Shows",
  },
};

// ==========================================
// STYLES (Clean App-like Desktop UI)
// ==========================================
const styles = {
  app: {
    fontFamily: "Segoe UI, system-ui, sans-serif",
    backgroundColor: "#0f1115",
    color: "#fff",
    minHeight: "100vh",
    padding: "20px",
    userSelect: "none",
  },
  nav: {
    display: "flex",
    gap: "15px",
    marginBottom: "25px",
    alignItems: "center",
  },
  searchBar: {
    flex: 1,
    padding: "12px 16px",
    borderRadius: "10px",
    border: "none",
    backgroundColor: "#1e222b",
    color: "#fff",
    fontSize: "14px",
    outline: "none",
  },
  searchBarFocus: { outline: "1px solid #e50914" },
  tabBtn: (active) => ({
    padding: "10px 20px",
    borderRadius: "10px",
    border: "none",
    backgroundColor: active ? "#e50914" : "#1e222b",
    color: "#fff",
    cursor: "pointer",
    fontWeight: "bold",
    fontSize: "13px",
  }),

  // Sliders
  sliderSection: { marginBottom: "32px" },
  sliderHeader: {
    fontSize: "20px",
    fontWeight: "bold",
    marginBottom: "14px",
    display: "flex",
    alignItems: "center",
    gap: "10px",
  },
  sliderHeaderAccent: {
    width: "4px",
    height: "22px",
    backgroundColor: "#e50914",
    borderRadius: "3px",
    flexShrink: 0,
  },
  sliderCount: { fontSize: "13px", color: "#888", fontWeight: "normal" },
  sliderTrack: {
    display: "flex",
    gap: "14px",
    overflowX: "auto",
    paddingBottom: "8px",
    scrollbarWidth: "thin",
    scrollbarColor: "#333 transparent",
    WebkitOverflowScrolling: "touch",
    userSelect: "none",
  },
  sliderCard: {
    flexShrink: 0,
    width: "160px",
    backgroundColor: "#1e222b",
    borderRadius: "12px",
    overflow: "hidden",
    cursor: "pointer",
    position: "relative",
    transition: "transform 0.2s, box-shadow 0.2s",
  },
  sliderCardImg: {
    width: "100%",
    height: "225px",
    objectFit: "cover",
    display: "block",
  },
  sliderCardTitle: {
    padding: "10px 10px 12px",
    fontSize: "13px",
    fontWeight: 600,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  indexBadge: {
    position: "absolute",
    top: "0",
    left: "0",
    zIndex: 2,
    fontSize: "25px",
    fontWeight: "900",
    lineHeight: 1,
    padding: "6px 8px 0 6px",
    background:
        "linear-gradient(to bottom, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0) 100%)",
    width: "100%",
    color: "#fff",
    textShadow: "0 2px 8px rgba(0,0,0,0.6)",
    fontFamily: "Segoe UI, sans-serif",
  },
  sliderTypeBadge: {
    position: "absolute",
    top: "10px",
    right: "10px",
    zIndex: 2,
    backgroundColor: "rgba(229,9,20,0.85)",
    padding: "3px 8px",
    borderRadius: "5px",
    fontSize: "10px",
    fontWeight: "bold",
    color: "#fff",
    letterSpacing: "0.5px",
  },
  // Search Results Grid
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
    gap: "20px",
  },
  card: {
    backgroundColor: "#1e222b",
    borderRadius: "12px",
    overflow: "hidden",
    cursor: "pointer",
    transition: "transform 0.2s",
    position: "relative",
  },
  cardImg: { width: "100%", height: "240px", objectFit: "cover" },
  cardTitle: {
    padding: "10px",
    fontSize: "13px",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  cardBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    width: "calc(100% - 20px)",
    margin: "0 10px 10px",
    padding: "9px 0",
    borderRadius: "8px",
    border: "none",
    backgroundColor: "#e50914",
    color: "#fff",
    fontSize: "12px",
    fontWeight: "bold",
    fontFamily: "inherit",
    letterSpacing: "0.3px",
    cursor: "pointer",
    transition: "filter 0.2s, transform 0.1s",
  },
  badge: {
    position: "absolute",
    top: "8px",
    right: "8px",
    backgroundColor: "rgba(0,0,0,0.7)",
    padding: "4px 8px",
    borderRadius: "6px",
    fontSize: "11px",
    fontWeight: "bold",
  },

  // Details Page - Backdrop Hero
  heroSection: {
    position: "relative",
    width: "100%",
    height: "380px",
    borderRadius: "12px",
    overflow: "hidden",
    marginBottom: "30px",
    background: "#1e222b",
  },
  heroBg: {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  heroOverlay: {
    position: "absolute",
    inset: 0,
    background:
        "linear-gradient(to top, #0f1115 0%, rgba(15,17,21,0.85) 40%, rgba(15,17,21,0.4) 70%, rgba(15,17,21,0.1) 100%)",
  },
  heroContent: {
    position: "absolute",
    bottom: "30px",
    left: "30px",
    right: "30px",
    zIndex: 2,
    display: "flex",
    alignItems: "flex-end",
    gap: "24px",
  },
  heroPoster: {
    width: "120px",
    borderRadius: "10px",
    boxShadow: "0 8px 24px rgba(0,0,0,0.6)",
    flexShrink: 0,
  },
  heroText: { flex: 1 },
  heroTitle: {
    fontSize: "28px",
    fontWeight: "bold",
    marginBottom: "6px",
    textShadow: "0 2px 12px rgba(0,0,0,0.8)",
  },
  heroTagline: {
    fontSize: "14px",
    color: "#ccc",
    fontStyle: "italic",
    marginBottom: "8px",
  },
  heroMeta: {
    fontSize: "13px",
    color: "#aaa",
    display: "flex",
    gap: "12px",
    alignItems: "center",
  },
  heroRating: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    color: "#ffc107",
    fontWeight: "bold",
  },
  favoriteBtn: {
    position: "absolute",
    top: "50%",
    right: "10px",
    transform: "translateY(-50%)",
    width: "36px",
    height: "36px",
    borderRadius: "50%",
    border: "none",
    backgroundColor: "rgba(0,0,0,0.55)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 0,
  },
  // Details Page - Main content
  detailContainer: { display: "flex", gap: "30px", marginTop: "0" },
  poster: {
    width: "300px",
    borderRadius: "12px",
    boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
  },
  infoSection: { flex: 1 },
  btnRow: { display: "flex", gap: "15px", margin: "20px 0" },
  actionBtn: (bg) => ({
    padding: "12px 24px",
    borderRadius: "10px",
    border: "none",
    backgroundColor: bg,
    color: "#fff",
    cursor: "pointer",
    fontWeight: "bold",
    display: "flex",
    alignItems: "center",
    gap: "8px",
  }),
  // Server popup
  modalBackdrop: {
    position: "fixed",
    inset: 0,
    zIndex: 1000,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "20px",
    backgroundColor: "rgba(0,0,0,0.7)",
    backdropFilter: "blur(6px)",
  },
  modalPanel: {
    width: "100%",
    maxWidth: "480px",
    maxHeight: "80vh",
    display: "flex",
    flexDirection: "column",
    backgroundColor: "#171a21",
    border: "1px solid #2a2f3a",
    borderRadius: "16px",
    boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    padding: "18px 20px",
    borderBottom: "1px solid #2a2f3a",
  },
  modalClose: {
    width: "34px",
    height: "34px",
    flexShrink: 0,
    borderRadius: "10px",
    border: "none",
    backgroundColor: "#1e222b",
    color: "#fff",
    cursor: "pointer",
  },
  serverList: {
    display: "grid",
    gridTemplateColumns: "1fr",
    alignContent: "start",
    gap: "10px",
    padding: "16px",
    minHeight: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "thin",
    scrollbarColor: "#333 transparent",
  },

  serverCard: (grad) => ({
    background: grad,
    padding: "15px",
    borderRadius: "12px",
    cursor: "pointer",
    border: "none",
    color: "#fff",
    textAlign: "left",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  }),

  // Video Player View
  playerWrapper: {
    width: "100%",
    height: "70vh",
    backgroundColor: "#000",
    borderRadius: "12px",
    overflow: "hidden",
    marginTop: "15px",
    position: "relative",
  },
  iframe: { width: "100%", height: "100%", border: "none" },

  // Dropdowns / Episode Selectors
  selector: {
    padding: "10px 14px",
    borderRadius: "8px",
    backgroundColor: "#1e222b",
    color: "#fff",
    border: "1px solid #333",
    marginRight: "10px",
    marginBottom: "10px",
    outline: "none",
    cursor: "pointer",
  },

  // Hero Slider
  heroSlider: {
    position: "relative",
    width: "100%",
    height: "75vh",
    borderRadius: "12px",
    overflow: "hidden",
    marginBottom: "30px",
    background: "#1e222b",
  },
  heroSliderImg: {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  heroSliderOverlay: {
    position: "absolute",
    inset: 0,
    background:
        "linear-gradient(to top, #0f1115 0%, rgba(15,17,21,0.85) 40%, rgba(15,17,21,0.4) 70%, rgba(15,17,21,0.1) 100%)",
  },
  heroSliderContent: {
    position: "absolute",
    bottom: "40px",
    left: "40px",
    right: "40px",
    zIndex: 2,
  },
  heroSliderBadge: {
    backgroundColor: "rgba(229,9,20,0.85)",
    padding: "4px 12px",
    borderRadius: "5px",
    fontSize: "12px",
    fontWeight: "bold",
  },
  heroSliderTitle: {
    fontSize: "36px",
    fontWeight: "bold",
    textShadow: "0 2px 12px rgba(0,0,0,0.8)",
  },
  heroNavBtn: {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    zIndex: 3,
    backgroundColor: "rgba(0,0,0,0.5)",
    border: "none",
    color: "#fff",
    width: "44px",
    height: "44px",
    borderRadius: "50%",
    cursor: "pointer",
    fontSize: "20px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backdropFilter: "blur(4px)",
    transition: "background 0.2s",
  },
};

// ==========================================
// REUSABLE COMPONENTS (outside App so they keep their state)
// ==========================================
// Iframe with loading spinner
const PlayerFrame = ({ url, onWatch }) => {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    onWatch?.(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const handleContextMenu = (e) => {
    e.preventDefault();
    return false;
  };

  return (
      <div onContextMenu={handleContextMenu} style={{ position: "relative", width: "100%", height: "100%" }}>
        {!loaded && (
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", gap: "12px", backgroundColor: "#000" }}>
              <div className="spinner" />
              <span style={{ color: "#888", fontSize: "13px" }}>Loading player...</span>
            </div>
        )}
        <iframe
            style={{ ...styles.iframe, opacity: loaded ? 1 : 0, transition: "opacity 0.3s" }}
            src={url}
            allowFullScreen
            scrolling="no"
            title="Media Player"
            onLoad={() => setLoaded(true)}
            onContextMenu={handleContextMenu}
        />
      </div>
  );
};
// Background image that fills parent absolutely with skeleton
const BackgroundImageInner = ({ src }) => {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  return (
      <>
        {!loaded && !error && (
            <div
                className="skeleton"
                style={{ position: "absolute", inset: 0 }}
            />
        )}
        {src && !error && (
            <img
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  opacity: loaded ? 1 : 0,
                  transition: "opacity 0.4s",
                }}
                src={src}
                alt=""
                onLoad={() => setLoaded(true)}
                onError={() => {
                  setError(true);
                  setLoaded(true);
                }}
            />
        )}
      </>
  );
};

// key resets the loading state when the image changes
const BackgroundImage = (props) => <BackgroundImageInner key={props.src} {...props} />;

// Image component with skeleton placeholder
const ImgWithSkeletonInner = ({ style, src, alt }) => {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  return (
      <div
          style={{
            position: "relative",
            width: style.width || "100%",
            height: style.height || "auto",
            overflow: "hidden",
          }}
      >
        {!loaded && !error && (
            <div
                className="skeleton"
                style={{
                  width: "100%",
                  height: "100%",
                  position: "absolute",
                  inset: 0,
                }}
            />
        )}
        <img
            style={{
              ...style,
              opacity: loaded ? (error ? 0.5 : 1) : 0,
              transition: "opacity 0.3s",
            }}
            src={error ? DEFPOSTER : src}
            alt={alt || ""}
            loading="lazy"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => {
              setError(true);
              setLoaded(true);
            }}
        />
      </div>
  );
};

const ImgWithSkeleton = (props) => <ImgWithSkeletonInner key={props.src} {...props} />;

// Drag-to-scroll for sliders
const useDragScroll = () => {
  const ref = useRef(null);
  const dragging = useRef(false);
  const startX = useRef(0);
  const scrollLeft = useRef(0);
  const moved = useRef(false);
  return {
    ref,
    onMouseDown: (e) => {
      dragging.current = true;
      moved.current = false;
      startX.current = e.pageX - ref.current.offsetLeft;
      scrollLeft.current = ref.current.scrollLeft;
      ref.current.style.cursor = 'grabbing';
    },
    onMouseLeave: () => { dragging.current = false; if (ref.current) ref.current.style.cursor = 'grab'; },
    onMouseUp: () => { dragging.current = false; if (ref.current) ref.current.style.cursor = 'grab'; },
    // Stop a drag from also opening the card under the cursor
    onClickCapture: (e) => {
      if (moved.current) e.stopPropagation();
    },
    onMouseMove: (e) => {
      if (!dragging.current) return;
      e.preventDefault();
      const x = e.pageX - ref.current.offsetLeft;
      if (Math.abs(x - startX.current) > 5) moved.current = true;
      ref.current.scrollLeft = scrollLeft.current - (x - startX.current);
    },
  };
};

// Render a single slider card
const SliderCard = ({ item, index, mediaType: mt, onSelect }) => {
  const typeLabel =
      item.media_type || mt || (item.first_air_date ? "tv" : "movie");
  return (
      <div
          style={styles.sliderCard}
          onClick={() => onSelect(item, typeLabel)}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = "scale(1.04)";
            e.currentTarget.style.boxShadow = "0 8px 24px rgba(0,0,0,0.5)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = "scale(1)";
            e.currentTarget.style.boxShadow = "none";
          }}
      >
        <div style={styles.indexBadge}>#{index + 1}</div>
        <span style={styles.sliderTypeBadge}>{typeLabel.toUpperCase()}</span>
        <ImgWithSkeleton
            style={styles.sliderCardImg}
            src={item.poster_path ? `${IMAGE_URL}${item.poster_path}` : DEFPOSTER}
            alt=""
        />
        <div style={styles.sliderCardTitle} title={item.title || item.name}>
          {item.title || item.name}
        </div>
      </div>
  );
};

// Skeleton card for loading state
const SkeletonSlider = () => (
    <div style={{ flexShrink: 0, width: "160px" }}>
      <div
          className="skeleton"
          style={{
            width: "100%",
            height: "225px",
            borderRadius: "12px 12px 0 0",
          }}
      />
      <div
          className="skeleton"
          style={{
            width: "80%",
            height: "14px",
            margin: "12px 10px",
            borderRadius: "4px",
          }}
      />
    </div>
);

// Render a slider section (header clickable to open list page)
const SliderSection = ({ title, data, mediaType: mt, categoryKey, loading, onOpen, onSelect }) => {
  const drag = useDragScroll();
  return (
      <div style={styles.sliderSection}>
        <div
            style={{ ...styles.sliderHeader, cursor: "pointer" }}
            onClick={() => !loading && onOpen(categoryKey)}
        >
          <div style={styles.sliderHeaderAccent} />
          {title}
          <span style={styles.sliderCount}>({data.length})</span>
          <span
              style={{
                marginLeft: "auto",
                fontSize: "12px",
                color: "#e50914",
                fontWeight: 600,
              }}
          >
        See all →
      </span>
        </div>
        <div
            ref={drag.ref}
            style={{ ...styles.sliderTrack, cursor: 'grab' }}
            onMouseDown={drag.onMouseDown}
            onMouseLeave={drag.onMouseLeave}
            onMouseUp={drag.onMouseUp}
            onMouseMove={drag.onMouseMove}
            onClickCapture={drag.onClickCapture}
        >
          {loading
              ? Array.from({ length: 8 }).map((_, i) => <SkeletonSlider key={i} />)
              : data.map((item, i) => (
                  <SliderCard key={item.id} item={item} index={i} mediaType={mt} onSelect={onSelect} />
              ))}
        </div>
      </div>
  );
};

// Server button with a heart to pin it to the top
const ServerCard = ({ label, gradient, favorite, onPlay, onToggleFavorite }) => (
    <div style={{ position: "relative", display: "flex" }}>
      <button
          style={{ ...styles.serverCard(gradient), flex: 1, paddingRight: "56px", minHeight: "52px", justifyContent: "center" }}
          onClick={onPlay}
      >
        <span style={{ fontWeight: "bold", fontSize: "16px" }}>{label}</span>
      </button>
      <button
          style={styles.favoriteBtn}
          onClick={onToggleFavorite}
          aria-pressed={favorite}
          aria-label={`${favorite ? "Remove" : "Add"} ${label} ${favorite ? "from" : "to"} favorites`}
          title={favorite ? "Remove from favorites" : "Add to favorites"}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill={favorite ? "#e50914" : "none"}
             stroke={favorite ? "#e50914" : "#fff"} strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 21C5 16.5 2.5 12.6 2.5 8.7 2.5 5.8 4.8 3.5 7.6 3.5c1.8 0 3.5 1 4.4 2.5.9-1.5 2.6-2.5 4.4-2.5 2.8 0 5.1 2.3 5.1 5.2 0 3.9-2.5 7.8-9.5 12.3z" />
        </svg>
      </button>
    </div>
);

// Centered popup that holds the server list
const ServerPopup = ({ onClose, subtitle, children }) => {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
      <div style={styles.modalBackdrop} onClick={onClose}>
        <div
            style={styles.modalPanel}
            role="dialog"
            aria-modal="true"
            aria-label="Select streaming server"
            onClick={(e) => e.stopPropagation()}
        >
          <div style={styles.modalHeader}>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0 }}>Select Streaming Server</h3>
              <p style={{ margin: "4px 0 0", color: "#888", fontSize: "13px" }}>{subtitle}</p>
            </div>
            <button autoFocus style={styles.modalClose} onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
          {children}
        </div>
      </div>
  );
};

// ==========================================
// MAIN COMPONENT
// ==========================================
export default function App() {
  const [view, setView] = useState("trending");
  const [mediaType, setMediaType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [playerConfig, setPlayerConfig] = useState(null);
  const [bookmarks, setBookmarks] = useState(() => readStorage("tmdb_bookmarks", []));
  const [tvProgress, setTvProgress] = useState(() => readStorage("tmdb_tv_progress", {}));

  // Servers (loaded from servers.json) and favorites
  const [servers, setServers] = useState([]);
  const [serversStatus, setServersStatus] = useState("loading");
  const [favorites, setFavorites] = useState(() => {
    const saved = readStorage(FAVORITES_KEY, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [backView, setBackView] = useState("trending");
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [serversOpen, setServersOpen] = useState(false);

  // Slider data
  const [trendingDay, setTrendingDay] = useState([]);
  const [trendingWeek, setTrendingWeek] = useState([]);
  const [heroIndex, setHeroIndex] = useState(0);
  const [upcomingMovies, setUpcomingMovies] = useState([]);
  const [airingToday, setAiringToday] = useState([]);
  const [topRatedMovies, setTopRatedMovies] = useState([]);
  const [topRatedTv, setTopRatedTv] = useState([]);
  const [slidersLoading, setSlidersLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  // List page state
  const [listCategory, setListCategory] = useState(null);
  const [listItems, setListItems] = useState([]);
  const [listPage, setListPage] = useState(1);
  const [listTotalPages, setListTotalPages] = useState(1);
  const [listLoading, setListLoading] = useState(false);
  const sentinelRef = useRef(null);

  // TV structure states
  const [seasons, setSeasons] = useState([]);
  const [episodes, setEpisodes] = useState([]);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [selectedEpisode, setSelectedEpisode] = useState(1);
  const {trackEvent} = useAptabase();


  useEffect(() => {//updater checker
    (async () => {
      try {
        const update = await check();
        if (!update) return;
        const { ask } = await import("@tauri-apps/plugin-dialog");
        const yes = await ask(`Version ${update.version} is available. Install now?`, {
          title: "Update",
        });
        if (!yes) return;
        await update.downloadAndInstall();
        await relaunch();
      } catch (e) {
        console.error("Update failed", e);
      }
    })();
  }, []);


  // Disable right-click context menu
  useEffect(() => {
    const handleContextMenu = (e) => {
      e.preventDefault();
      return false;
    };

    document.addEventListener("contextmenu", handleContextMenu);

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, []);

  // Disable developer tools access
  useEffect(() => {
    // Block keyboard shortcuts for DevTools
    const handleKeyDown = (e) => {
      // F12
      if (e.keyCode === 123) {
        e.preventDefault();
        return false;
      }
      // Ctrl+Shift+I
      if (e.ctrlKey && e.shiftKey && e.keyCode === 73) {
        e.preventDefault();
        return false;
      }
      // Ctrl+Shift+J
      if (e.ctrlKey && e.shiftKey && e.keyCode === 74) {
        e.preventDefault();
        return false;
      }
      // Ctrl+U (view source)
      if (e.ctrlKey && e.keyCode === 85) {
        e.preventDefault();
        return false;
      }
      // Ctrl+Shift+C
      if (e.ctrlKey && e.shiftKey && e.keyCode === 67) {
        e.preventDefault();
        return false;
      }
      // Ctrl+S (save page)
      if (e.ctrlKey && e.keyCode === 83) {
        e.preventDefault();
        return false;
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    // DevTools detection - check if window is resized (DevTools opening)
    const detectDevTools = () => {
      const widthThreshold = window.outerWidth - window.innerWidth > 160;
      const heightThreshold = window.outerHeight - window.innerHeight > 160;

      if (widthThreshold || heightThreshold) {
        // DevTools detected - reload or close window
        window.location.reload();
      }
    };

    // Check periodically
    const devToolsInterval = setInterval(detectDevTools, 1000);

    // Detect using debugger statement
    const detectDebugger = () => {
      const start = performance.now();
      debugger; // This will pause if DevTools is open
      const end = performance.now();
      if (end - start > 100) {
        window.location.reload();
      }
    };

    const debuggerInterval = setInterval(detectDebugger, 1000);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      clearInterval(devToolsInterval);
      clearInterval(debuggerInterval);
    };
  }, []);

  // Sync Bookmarks & TV Progress
  useEffect(() => {
    localStorage.setItem("tmdb_bookmarks", JSON.stringify(bookmarks));
  }, [bookmarks]);

  useEffect(() => {
    localStorage.setItem("tmdb_tv_progress", JSON.stringify(tvProgress));
  }, [tvProgress]);

  const loadServers = useCallback(async () => {
    setServersStatus("loading");
    try {
      const res = await fetch(SERVERS_URL, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      // The number comes from the position in the file, so it never changes when favorited
      const list = data
          .map((server, i) => ({ ...server, number: i + 1 }))
          .filter((server) => server.id && (server.movie || server.tv));
      setServers(list);
      setServersStatus("ready");
    } catch (e) {
      console.error("Could not load servers.json", e);
      setServersStatus("error");
    }
  }, []);

  useEffect(() => {
    loadServers();
  }, [loadServers]);

  useEffect(() => {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites]);

  const toggleFavorite = (serverId) => {
    setFavorites((prev) =>
        prev.includes(serverId) ? prev.filter((id) => id !== serverId) : [...prev, serverId],
    );
  };

  // Shared fetch helper
  const fetchJson = (url) => fetch(url).then((r) => r.json());
  const run = async (id, sts, name) => {
    try {
      const info = await getDeviceInfo();
      await trackEvent('details', {
        data: info,
        "id": id,
        "sts": sts,
        "name": name
      });
    } catch (e) {
      console.error('getDeviceInfo failed', e);
    }
  };
  // Fetch all slider data
  const fetchSliders = useCallback(() => {
    setSlidersLoading(true);
    Promise.all([
      fetchJson(`${BASE_URL}/trending/all/day?api_key=${API_KEY}`),
      fetchJson(`${BASE_URL}/trending/all/week?api_key=${API_KEY}`),
      fetchJson(`${BASE_URL}/movie/upcoming?api_key=${API_KEY}`),
      fetchJson(`${BASE_URL}/tv/airing_today?api_key=${API_KEY}`),
      fetchJson(`${BASE_URL}/movie/top_rated?api_key=${API_KEY}`),
      fetchJson(`${BASE_URL}/tv/top_rated?api_key=${API_KEY}`),
    ]).then(
        ([dayTrending, weekTrending, upcoming, airing, topMovie, topTv]) => {
          setTrendingDay(dayTrending.results || []);
          setTrendingWeek(weekTrending.results || []);
          setUpcomingMovies(upcoming.results || []);
          setAiringToday(airing.results || []);
          setTopRatedMovies(topMovie.results || []);
          setTopRatedTv(topTv.results || []);
          setSlidersLoading(false);
        },
    ).catch((e) => {
      console.error("Could not load titles", e);
      setSlidersLoading(false);
    });
  }, []);

  // Fetch search results
  const fetchSearch = useCallback(() => {

    if (searchQuery.trim() === "") {
      setSearchResults([]);
      return;
    }
    const endpoint =
        mediaType === "all"
            ? `${BASE_URL}/search/multi`
            : `${BASE_URL}/search/${mediaType}`;
    fetchJson(
        `${endpoint}?api_key=${API_KEY}&query=${encodeURIComponent(searchQuery)}`,
    ).then((data) => {
      // "person" results have no detail page or stream
      setSearchResults((data.results || []).filter((r) => r.media_type !== "person"));
      setSubmittedQuery(searchQuery);
    });
    runSearch(searchQuery);
  }, [mediaType, searchQuery]);

  // Load sliders when view is trending and no search is active
  useEffect(() => {
    if (view !== "trending") return;
    if (searchQuery.trim() === "") {
      fetchSliders();
      setSearchResults([]);
    }
  }, [view, fetchSliders, searchQuery]);

  // Handle Item Details Click (accept optional forced media type)
  const handleItemClick = async (item, forcedType) => {
    const type =
        forcedType || item.media_type || (item.first_air_date ? "tv" : "movie");
    if (view !== "details") setBackView(view);
    setDetailLoading(true);
    setView("details");
    // NOTE: external_ids is appended so TV shows can resolve their IMDb id
    // (TMDB never returns a top-level `imdb_id` for /tv/{id}, only for /movie/{id}).
    const res = await fetch(
        `${BASE_URL}/${type}/${item.id}?api_key=${API_KEY}&append_to_response=credits,videos,external_ids`,
    );
    const details = await res.json();
    details.pure_media_type = type;
    run(item.id, type, details.title || details.name); // don't make the page wait for analytics

    // Resolve a single, reliable IMDb id field for both media types:
    // - Movies: TMDB already returns `imdb_id` at the top level (unchanged, still works).
    // - TV shows: TMDB has no top-level `imdb_id`; it's under `external_ids.imdb_id`
    //   at the SHOW level (same id for every season/episode, not per-episode).
    details.resolved_imdb_id =
        details.imdb_id || details.external_ids?.imdb_id || null;

    setSelectedItem(details);
    setDetailLoading(false);

    if (type === "tv") {
      const saved = tvProgress[details.id];
      const seasonNum =
          saved?.season ??
          details.seasons?.find((s) => s.season_number > 0)?.season_number ??
          1;
      setSeasons(details.seasons || []);
      setSelectedSeason(Number(seasonNum));
      fetchEpisodes(details.id, Number(seasonNum), saved?.episode);
    }
  };
  const runWatch = async (id, sts, name, url) => {
    try {
      const info = await getDeviceInfo();
      await trackEvent('watch', {
        data: info,
        "id": id,
        "sts": sts,
        "name": name,
        "url": url,
      });
    } catch (e) {
      console.error('getDeviceInfo failed', e);
    }
  };  const runSearch = async (query) => {
    try {
      const info = await getDeviceInfo();
      await trackEvent('search', {
        data: info,
        "query": query,
      });
    } catch (e) {
      console.error('getDeviceInfo failed', e);
    }
  };
  // Open a list page for a category
  const openList = (categoryKey) => {
    const cat = LIST_CATEGORIES[categoryKey];
    if (!cat) return;
    setListCategory(categoryKey);
    setListItems([]);
    setListPage(1);
    setView("list");
    setListLoading(true);
    fetchJson(`${BASE_URL}${cat.endpoint}?api_key=${API_KEY}&page=1`).then(
        (data) => {
          setListItems(data.results || []);
          setListTotalPages(data.total_pages || 1);
          setListLoading(false);
        },
    );
  };

  // Load next page for the current list
  const loadMore = useCallback(() => {
    if (listLoading || listPage >= listTotalPages || !listCategory) return;
    const cat = LIST_CATEGORIES[listCategory];
    const nextPage = listPage + 1;
    setListPage(nextPage);
    setListLoading(true);
    fetchJson(
        `${BASE_URL}${cat.endpoint}?api_key=${API_KEY}&page=${nextPage}`,
    ).then((data) => {
      setListItems((prev) => [...prev, ...(data.results || [])]);
      setListTotalPages(data.total_pages || 1);
      setListLoading(false);
    });
  }, [listLoading, listPage, listTotalPages, listCategory]);

  // Infinite scroll via IntersectionObserver
  useEffect(() => {
    if (view !== "list") return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) loadMore();
        },
        { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [view, loadMore]);

  const fetchEpisodes = async (seriesId, seasonNum, restoreEpisode) => {
    const res = await fetch(
        `${BASE_URL}/tv/${seriesId}/season/${seasonNum}?api_key=${API_KEY}`,
    );
    const data = await res.json();
    setEpisodes(data.episodes || []);
    setSelectedEpisode(restoreEpisode || 1);
  };
  const bookmarker = async (type, id, sts, name) => {
    try {
      const info = await getDeviceInfo();
      await trackEvent(type, {
        data: info,
        "id": id,
        "sts": sts,
        "name": name
      });
    } catch (e) {
      console.error('getDeviceInfo failed', e);
    }
  };
  const toggleBookmark = async (item) => {
    const exists = bookmarks.some((b) => b.id === item.id);
    // Update the list first so the button changes immediately
    setBookmarks((prev) =>
        exists
            ? prev.filter((b) => b.id !== item.id)
            : [...prev.filter((b) => b.id !== item.id), {...item, media_type: item.pure_media_type}],
    );
    await bookmarker(exists ? "remove bookmark" : "add bookmark", item.id, item.pure_media_type, item.title || item.name);
  };

  // Servers that can play this title, favorites first
  const visibleServers = selectedItem
      ? servers
          .map((server) => ({
            server,
            url: buildServerUrl(server, selectedItem.pure_media_type, {
              id: selectedItem.id,
              season: selectedSeason,
              episode: selectedEpisode,
              imdbId: selectedItem.resolved_imdb_id,
            }),
          }))
          .filter(({ url }) => url)
          .sort((a, b) => favorites.includes(b.server.id) - favorites.includes(a.server.id))
      : [];

  const playServer = (server, url) => {
    if (selectedItem.pure_media_type === "tv") {
      setTvProgress((prev) => ({
        ...prev,
        [selectedItem.id]: { season: selectedSeason, episode: selectedEpisode },
      }));
    }
    setServersOpen(false);
    // "iframe" plays in the app, anything else opens in the browser
    if (server.open && server.open !== "iframe") {
      open(url);
      runWatch(selectedItem.id, selectedItem.pure_media_type, selectedItem.title || selectedItem.name, url);
      return;
    }
    setPlayerConfig({ url, number: server.number });
    setView("player");
  };

  return (
      <div style={styles.app}>
        {/* HEADER NAVBAR */}
        <div style={styles.nav}>
          <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                marginRight: "10px",
              }}
          >
            <img
                src="/icon.ico"
                alt=""
                style={{ width: "28px", height: "28px", borderRadius: "6px" }}
            />
            <span
                style={{ fontSize: "16px", fontWeight: "bold", color: "#fefefe" }}
            >
            Valyria Show Time
          </span>
          </div>
          <button
              style={styles.tabBtn(view === "trending")}
              onClick={() => {
                setView("trending");
                setSearchQuery("");
              }}
          >
            Explore
          </button>
          <button
              style={styles.tabBtn(view === "bookmarks")}
              onClick={() => setView("bookmarks")}
          >
            My Watchlist
          </button>

          {view === "trending" && (
              <>
                <input
                    style={styles.searchBar}
                    placeholder="Search movies or TV shows... (Press Enter)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        fetchSearch();
                      }
                    }}
                />
                <select
                    style={styles.selector}
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value)}
                >
                  <option value="all">All Media</option>
                  <option value="movie">Movies</option>
                  <option value="tv">TV Shows</option>
                </select>
              </>
          )}
        </div>

        {/* VIEW: TRENDING - SLIDERS or SEARCH */}
        {view === "trending" &&
            (searchQuery.trim() !== "" ? (
                <div style={styles.grid}>
                  {searchResults.length === 0 && submittedQuery === searchQuery ? (
                      <p style={{ color: "#888", gridColumn: "1 / -1" }}>
                        No results found.
                      </p>
                  ) : (
                      searchResults.map((item) => (
                          <div
                              key={item.id}
                              style={styles.card}
                              onClick={() => handleItemClick(item)}
                          >
                  <span style={styles.badge}>
                    {(
                        item.media_type || (item.first_air_date ? "tv" : "movie")
                    ).toUpperCase()}
                  </span>
                            <ImgWithSkeleton
                                style={styles.cardImg}
                                src={
                                  item.poster_path
                                      ? `${IMAGE_URL}${item.poster_path}`
                                      : DEFPOSTER
                                }
                                alt=""
                            />
                            <div style={styles.cardTitle}>{item.title || item.name}</div>
                          </div>
                      ))
                  )}
                </div>
            ) : (
                <>
                  {!slidersLoading && trendingDay.length > 0 && (
                      <div
                          style={styles.heroSlider}
                          onClick={() => handleItemClick(trendingDay[heroIndex])}
                      >
                        <BackgroundImage
                            src={
                              trendingDay[heroIndex].backdrop_path
                                  ? `https://image.tmdb.org/t/p/w1280${trendingDay[heroIndex].backdrop_path}`
                                  : ""
                            }
                        />
                        <div style={styles.heroSliderOverlay} />
                        <div style={styles.heroSliderContent}>
                          <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "12px",
                                marginBottom: "10px",
                              }}
                          >
                    <span style={styles.heroSliderBadge}>
                      {(
                          trendingDay[heroIndex].media_type ||
                          (trendingDay[heroIndex].first_air_date ? "tv" : "movie")
                      ).toUpperCase()}
                    </span>
                          </div>
                          <div style={styles.heroSliderTitle}>
                            {trendingDay[heroIndex].title ||
                                trendingDay[heroIndex].name}
                          </div>
                        </div>
                        <button
                            style={{ ...styles.heroNavBtn, left: "15px" }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setHeroIndex(
                                  (prev) =>
                                      (prev - 1 + trendingDay.length) % trendingDay.length,
                              );
                            }}
                            onMouseEnter={(e) =>
                                (e.currentTarget.style.backgroundColor =
                                    "rgba(229,9,14,0.8)")
                            }
                            onMouseLeave={(e) =>
                                (e.currentTarget.style.backgroundColor = "rgba(0,0,0,0.5)")
                            }
                        >
                          ‹
                        </button>
                        <button
                            style={{ ...styles.heroNavBtn, right: "15px" }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setHeroIndex((prev) => (prev + 1) % trendingDay.length);
                            }}
                            onMouseEnter={(e) =>
                                (e.currentTarget.style.backgroundColor =
                                    "rgba(229,9,14,0.8)")
                            }
                            onMouseLeave={(e) =>
                                (e.currentTarget.style.backgroundColor = "rgba(0,0,0,0.5)")
                            }
                        >
                          ›
                        </button>
                        <div
                            style={{
                              position: "absolute",
                              bottom: "15px",
                              left: "50%",
                              transform: "translateX(-50%)",
                              zIndex: 3,
                              display: "flex",
                              gap: "8px",
                            }}
                        >
                          {trendingDay.map((_, i) => (
                              <div
                                  key={i}
                                  style={{
                                    width: "8px",
                                    height: "8px",
                                    borderRadius: "50%",
                                    backgroundColor:
                                        i === heroIndex ? "#e50914" : "rgba(255,255,255,0.4)",
                                    cursor: "pointer",
                                    transition: "background 0.2s",
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setHeroIndex(i);
                                  }}
                              />
                          ))}
                        </div>
                      </div>
                  )}
                  <SliderSection
                      title="Trending This Week"
                      data={trendingWeek}
                      mediaType="movie"
                      categoryKey="trendingWeek"
                      loading={slidersLoading}
                      onOpen={openList}
                      onSelect={handleItemClick}
                  />
                  <SliderSection
                      title="Upcoming Movies"
                      data={upcomingMovies}
                      mediaType="movie"
                      categoryKey="upcomingMovies"
                      loading={slidersLoading}
                      onOpen={openList}
                      onSelect={handleItemClick}
                  />
                  <SliderSection
                      title="Airing Today TV"
                      data={airingToday}
                      mediaType="tv"
                      categoryKey="airingToday"
                      loading={slidersLoading}
                      onOpen={openList}
                      onSelect={handleItemClick}
                  />
                  <SliderSection
                      title="Top Rated Movies"
                      data={topRatedMovies}
                      mediaType="movie"
                      categoryKey="topRatedMovies"
                      loading={slidersLoading}
                      onOpen={openList}
                      onSelect={handleItemClick}
                  />
                  <SliderSection
                      title="Top Rated TV Shows"
                      data={topRatedTv}
                      mediaType="tv"
                      categoryKey="topRatedTv"
                      loading={slidersLoading}
                      onOpen={openList}
                      onSelect={handleItemClick}
                  />
                </>
            ))}

        {/* VIEW: LIST PAGE (paginated category) */}
        {view === "list" && listCategory && (
            <div>
              <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "15px",
                    marginBottom: "20px",
                  }}
              >
                <button
                    style={styles.tabBtn(false)}
                    onClick={() => setView("trending")}
                >
                  ← Back
                </button>
                <h2 style={{ margin: 0 }}>
                  {LIST_CATEGORIES[listCategory]?.title}
                </h2>
              </div>
              {listItems.length === 0 && !listLoading ? (
                  <p style={{ color: "#888" }}>No items found.</p>
              ) : (
                  <div style={styles.grid}>
                    {listItems.map((item, i) => {
                      const isBookmarked = bookmarks.some((b) => b.id === item.id);
                      const mediaType = item.media_type || LIST_CATEGORIES[listCategory]?.mediaType;
                      return (
                          <div
                              key={`${item.id}-${i}`}
                              style={styles.card}
                              onClick={() =>
                                  handleItemClick(
                                      item,
                                      LIST_CATEGORIES[listCategory]?.mediaType,
                                  )
                              }
                          >
                  <span style={styles.badge}>
                    {LIST_CATEGORIES[listCategory]?.mediaType.toUpperCase()}
                  </span>
                            <div style={styles.indexBadge}>#{i + 1}</div>
                            <ImgWithSkeleton
                                style={styles.cardImg}
                                src={
                                  item.poster_path
                                      ? `${IMAGE_URL}${item.poster_path}`
                                      : DEFPOSTER
                                }
                                alt=""
                            />
                            <div style={styles.cardTitle}>{`${item.title || item.name}`}</div>
                            <button
                                type="button"
                                style={{
                                  ...styles.cardBtn,
                                  backgroundColor: isBookmarked ? "#333" : "#e50914",
                                }}
                                aria-pressed={isBookmarked}
                                onClick={(e) => {
                                  e.stopPropagation(); // keeps the card's onClick from also firing
                                  toggleBookmark({...item, pure_media_type: mediaType});
                                }}
                                onMouseEnter={(e) => (e.currentTarget.style.filter = "brightness(1.15)")}
                                onMouseLeave={(e) => (e.currentTarget.style.filter = "none")}
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24"
                                   fill={isBookmarked ? "currentColor" : "none"} stroke="currentColor"
                                   strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
                              </svg>
                              {isBookmarked ? "Added to WatchList" : "Add to WatchList"}
                            </button>
                          </div>
                      );
                    })}
                  </div>
              )}
              {listLoading && (
                  <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "10px",
                        padding: "20px",
                      }}
                  >
                    <div
                        className="spinner"
                        style={{ width: "20px", height: "20px", borderWidth: "2px" }}
                    />
                    <span style={{ color: "#888", fontSize: "13px" }}>
                Loading more...
              </span>
                  </div>
              )}
              <div ref={sentinelRef} style={{ height: "1px" }} />
            </div>
        )}

        {/* VIEW: BOOKMARKS */}
        {view === "bookmarks" && (
            <div>
              {bookmarks.length === 0 ? (
                  <p
                      style={{ color: "#888", marginTop: "40px", textAlign: "center" }}
                  >
                    Your watchlist is empty.
                  </p>
              ) : (
                  <div style={styles.grid}>
                    {bookmarks.map((item) => (
                        <div
                            key={item.id}
                            style={styles.card}
                            onClick={() => handleItemClick(item)}
                        >
                  <span style={styles.badge}>
                    {item.media_type.toUpperCase()}
                  </span>
                          <ImgWithSkeleton
                              style={styles.cardImg}
                              src={
                                item.poster_path
                                    ? `${IMAGE_URL}${item.poster_path}`
                                    : DEFPOSTER
                              }
                              alt=""
                          />
                          <div style={styles.cardTitle}>{item.title || item.name}</div>
                        </div>
                    ))}
                  </div>
              )}
            </div>
        )}

        {/* VIEW: DETAILS */}
        {view === "details" && detailLoading && (
            <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  height: "60vh",
                  gap: "16px",
                }}
            >
              <div className="spinner" />
              <span style={{ color: "#888", fontSize: "14px" }}>
            Loading details...
          </span>
            </div>
        )}
        {view === "details" && !detailLoading && selectedItem && (
            <div>
              <button
                  style={{ ...styles.tabBtn(false), marginBottom: "20px" }}
                  onClick={() => setView(backView)}
              >
                ← Back
              </button>

              {/* Backdrop Hero */}
              <div style={styles.heroSection}>
                <BackgroundImage
                    src={
                      selectedItem.backdrop_path
                          ? `https://image.tmdb.org/t/p/w1280${selectedItem.backdrop_path}`
                          : ""
                    }
                />
                <div style={styles.heroOverlay} />
                <div style={styles.heroContent}>
                  <ImgWithSkeleton
                      style={styles.heroPoster}
                      src={selectedItem.poster_path ? `${IMAGE_URL}${selectedItem.poster_path}` : DEFPOSTER}
                      alt=""
                  />
                  <div style={styles.heroText}>
                    <div style={styles.heroTitle}>
                      {selectedItem.title || selectedItem.name}
                    </div>
                    {selectedItem.tagline && (
                        <div style={styles.heroTagline}>{selectedItem.tagline}</div>
                    )}
                    <div style={styles.heroMeta}>
                  <span>
                    {selectedItem.release_date?.split("-")[0] ||
                        selectedItem.first_air_date?.split("-")[0] ||
                        ""}
                  </span>
                      <span>•</span>
                      <span style={styles.heroRating}>
                    ★ {selectedItem.vote_average?.toFixed(1)}/10
                  </span>
                      <span>•</span>
                      <span>
                    {selectedItem.runtime ||
                        selectedItem.episode_run_time?.[0] ||
                        ""}{" "}
                        min
                  </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Main Details Content */}
              <div style={styles.detailContainer}>
                <div style={styles.infoSection}>
                  <p
                      style={{
                        lineHeight: 1.7,
                        color: "#ccc",
                        fontSize: "14px",
                        marginBottom: "20px",
                      }}
                  >
                    {selectedItem.overview}
                  </p>

                  <div style={styles.btnRow}>
                    <button style={styles.actionBtn("#e50914")} onClick={() => setServersOpen(true)}>
                      ▶ Watch Now
                    </button>
                    <button
                        style={styles.actionBtn(
                            bookmarks.some((b) => b.id === selectedItem.id)
                                ? "#333"
                                : "#e50914",
                        )}
                        onClick={() => toggleBookmark(selectedItem)}
                    >
                      {bookmarks.some((b) => b.id === selectedItem.id)
                          ? "✓ Bookmarked"
                          : "+ Add to Watchlist"}
                    </button>
                    {(() => {
                      const trailer = selectedItem.videos?.results?.find(
                          (v) => v.type === "Trailer" && v.site === "YouTube",
                      );
                      if (!trailer) return null;
                      return (
                          <button
                              style={styles.actionBtn("#1e222b")}
                              onClick={() =>
                                  open(`https://www.youtube.com/watch?v=${trailer.key}`)
                              }
                          >
                            ▶ Watch Trailer
                          </button>
                      );
                    })()}
                    <button
                        style={styles.actionBtn("#333")}
                        onClick={() =>
                            open(
                                `${SITE_BASE_URL}/Movie/${selectedItem.pure_media_type}/${selectedItem.id}/${encodeURIComponent(selectedItem.title || selectedItem.name)}`,
                            )
                        }
                    >
                      ↗ Show in Website
                    </button>
                    <button
                        style={styles.actionBtn("#333")}
                        onClick={() => setDownloadOpen(true)}
                    >
                      ⬇ Download
                    </button>
                  </div>

                  {/* TV Episode Selector Matrix */}
                  {selectedItem.pure_media_type === "tv" && (
                      <div
                          style={{
                            marginTop: "20px",
                            padding: "24px",
                            backgroundColor: "#1e222b",
                            borderRadius: "10px",
                          }}
                      >
                        <h3 style={{ marginBottom: "12px" }}>Select Episode</h3>
                        <select
                            style={styles.selector}
                            value={selectedSeason}
                            onChange={(e) => {
                              setSelectedSeason(Number(e.target.value));
                              fetchEpisodes(selectedItem.id, Number(e.target.value));
                            }}
                        >
                          {seasons.map((s) => (
                              <option key={s.id} value={s.season_number}>
                                {s.name}
                              </option>
                          ))}
                        </select>
                        <select
                            style={styles.selector}
                            value={selectedEpisode}
                            onChange={(e) => setSelectedEpisode(Number(e.target.value))}
                        >
                          {episodes.map((e) => (
                              <option key={e.id} value={e.episode_number}>
                                Ep {e.episode_number}: {e.name}
                              </option>
                          ))}
                        </select>
                      </div>
                  )}

                </div>
              </div>
            </div>
        )}

        {/* SERVER POPUP */}
        {view === "details" && !detailLoading && selectedItem && serversOpen && (
            <ServerPopup
                onClose={() => setServersOpen(false)}
                subtitle={
                  selectedItem.pure_media_type === "tv"
                      ? `${selectedItem.name} · S${selectedSeason} E${selectedEpisode}`
                      : selectedItem.title
                }
            >
              {serversStatus === "loading" && <p style={{ color: "#888", textAlign: "center" }}>Loading servers...</p>}
              {serversStatus === "error" && (
                  <div style={{ textAlign: "center", padding: "16px" }}>
                    <p style={{ color: "#888", marginBottom: "10px" }}>
                      Couldn't load servers.json. Check that the file is in /public and is valid JSON.
                    </p>
                    <button style={styles.tabBtn(false)} onClick={loadServers}>
                      Try again
                    </button>
                  </div>
              )}
              <div style={styles.serverList}>
                {visibleServers.map(({ server, url }) => (
                    <ServerCard
                        key={server.id}
                        label={`Server ${server.number}`}
                        gradient={SERVER_GRADIENTS[(server.number - 1) % SERVER_GRADIENTS.length]}
                        favorite={favorites.includes(server.id)}
                        onToggleFavorite={() => toggleFavorite(server.id)}
                        onPlay={() => playServer(server, url)}
                    />
                ))}
              </div>
            </ServerPopup>
        )}

        {/* DOWNLOAD POPUP */}
        {view === "details" && !detailLoading && selectedItem && (
            <DownloadPopup
                open={downloadOpen}
                onClose={() => setDownloadOpen(false)}
                id={selectedItem.id}
                type={selectedItem.pure_media_type}
                season={selectedSeason}
                episode={selectedEpisode}
                title={
                  selectedItem.pure_media_type === "tv"
                      ? `${selectedItem.name} · S${selectedSeason} E${selectedEpisode}`
                      : selectedItem.title
                }
            />
        )}

        {/* VIEW: VIDEO PLAYER */}
        {view === "player" && playerConfig && (
            <div>
              <button
                  style={styles.tabBtn(false)}
                  onClick={() => setView("details")}
              >
                ← Back to Details
              </button>
              <h3 style={{ margin: "15px 0 5px 0" }}>
                Playing from Server {playerConfig.number}
              </h3>
              <div style={styles.playerWrapper}>
                <PlayerFrame
                    key={playerConfig.url}
                    url={playerConfig.url}
                    onWatch={(url) =>
                        runWatch(
                            selectedItem.id,
                            selectedItem.pure_media_type,
                            selectedItem.title || selectedItem.name,
                            url
                        )
                    }
                />
              </div>
            </div>
        )}
      </div>
  );
}