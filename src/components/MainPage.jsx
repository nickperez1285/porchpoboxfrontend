import React, {
  lazy,
  Suspense,
  useEffect,
  useState,
  useMemo,
  useRef,
} from "react";
import { Link, useLocation } from "react-router-dom";
import {
  collection,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  updateDoc,
} from "firebase/firestore";
import OneTimeProduct from "./OneTimeProduct";
import Seo from "./Seo";
import { db } from "../firebase";
import { getApiUrl } from "../config/api";
import "./MainPage.css";

const PartnerMap = lazy(() => import("./PartnerMap"));

const MAIN_PAGE_MESSAGE =
  "Ship to a trusted local partner. Pick up when it works for you.";

const toRad = (deg) => (deg * Math.PI) / 180;

const distanceMiles = (a, b) => {
  const R = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};

const formatDistance = (mi) => {
  if (mi < 0.1) return `${Math.round(mi * 5280)} ft away`;
  if (mi < 10) return `${mi.toFixed(1)} mi away`;
  return `${Math.round(mi)} mi away`;
};

const MainPage = ({ user, userStatus, partnerProfile }) => {
  const [activeVendors, setActiveVendors] = useState([]);
  const [vendorsLoading, setVendorsLoading] = useState(true);
  const [vendorsError, setVendorsError] = useState("");
  const [expandedVendorIds, setExpandedVendorIds] = useState([]);
  const [vendorMarkers, setVendorMarkers] = useState([]);
  const [userWaitingCount, setUserWaitingCount] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [plansExpanded, setPlansExpanded] = useState(false);
  const [addressQuery, setAddressQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [userCoords, setUserCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");
  const [prefLocation, setPrefLocation] = useState(null);
  const [prefSaving, setPrefSaving] = useState(false);
  const [prefMessage, setPrefMessage] = useState("");
  const [focusedMarkerId, setFocusedMarkerId] = useState(null);
  const [mapView, setMapView] = useState(true);
  const mapRef = useRef(null);
  const locationsListRef = useRef(null);

  const filteredVendors = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return activeVendors;
    return activeVendors.filter((v) => {
      const city = (v.city || "").toLowerCase();
      const zip = (v.zipCode || "").toLowerCase();
      return city.includes(term) || zip.includes(term);
    });
  }, [activeVendors, searchTerm]);

  const filteredMarkers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return vendorMarkers;
    return vendorMarkers.filter(({ vendor }) => {
      const city = (vendor.city || "").toLowerCase();
      const zip = (vendor.zipCode || "").toLowerCase();
      return city.includes(term) || zip.includes(term);
    });
  }, [vendorMarkers, searchTerm]);

  const vendorsWithDistance = useMemo(() => {
    if (!userCoords)
      return filteredVendors.map((vendor) => ({ vendor, distance: Infinity }));
    return [...filteredVendors]
      .map((vendor) => {
        const marker = vendorMarkers.find((m) => m.vendor.id === vendor.id);
        return marker
          ? { vendor, distance: distanceMiles(userCoords, marker) }
          : { vendor, distance: Infinity };
      })
      .sort((a, b) => a.distance - b.distance);
  }, [filteredVendors, vendorMarkers, userCoords]);

  const markersWithDistance = useMemo(() => {
    if (!userCoords) return filteredMarkers;
    return [...filteredMarkers]
      .map((marker) => ({
        ...marker,
        distance: distanceMiles(userCoords, marker),
      }))
      .sort((a, b) => a.distance - b.distance);
  }, [filteredMarkers, userCoords]);

  const mapCenter = useMemo(() => {
    if (userCoords) return [userCoords.lat, userCoords.lng];
    if (markersWithDistance.length > 0)
      return [markersWithDistance[0].lat, markersWithDistance[0].lng];
    return [37.7749, -122.4194];
  }, [userCoords, markersWithDistance]);

  useEffect(() => {
    fetchActiveVendors();
  }, []);

  useEffect(() => {
    if (activeVendors.length === 0) return;
    let cancelled = false;

    const geocode = async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const cacheKey = "porchpobox_geocode_cache_v1";
      let cache = {};
      try {
        cache = JSON.parse(localStorage.getItem(cacheKey) || "{}");
      } catch {}

      const results = [];
      for (const vendor of activeVendors) {
        if (cancelled) return;
        const addr = [
          vendor.streetAddress,
          vendor.city,
          vendor.state,
          vendor.zipCode,
        ]
          .filter(Boolean)
          .join(", ");
        if (!addr) continue;

        const cached = cache[addr];
        if (cached) {
          results.push({ vendor, lat: cached.lat, lng: cached.lng });
          continue;
        }

        let marker = null;
        for (let attempt = 0; attempt < 3 && !marker; attempt += 1) {
          if (cancelled) return;
          let res;
          try {
            res = await fetch(
              `${getApiUrl("/api/geocode")}?q=${encodeURIComponent(addr)}&limit=1`,
              { headers: { "Accept-Language": "en" } },
            );
            const payload = await res.json();
            const data = payload.results || [];
            if (data[0]) {
              marker = {
                vendor,
                lat: parseFloat(data[0].lat),
                lng: parseFloat(data[0].lon),
              };
              cache[addr] = { lat: marker.lat, lng: marker.lng };
              try {
                localStorage.setItem(cacheKey, JSON.stringify(cache));
              } catch {}
            }
          } catch {}
          if (!marker && res?.status === 429) {
            await sleep(1200 * (attempt + 1));
          }
        }
        if (marker) results.push(marker);
        await sleep(1100);
      }

      if (!cancelled) setVendorMarkers(results);
    };

    geocode();
    return () => {
      cancelled = true;
    };
  }, [activeVendors]);

  const fetchActiveVendors = async () => {
    setVendorsLoading(true);
    try {
      const vendorSnapshot = await getDocs(
        query(collection(db, "partners"), where("approved", "==", true)),
      );
      setActiveVendors(
        vendorSnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })),
      );
    } catch (error) {
      console.error("Error loading active vendors:", error);
      setActiveVendors([]);
      setVendorsError(error?.message || "Unable to load active vendors.");
    } finally {
      setVendorsLoading(false);
    }
  };

  useEffect(() => {
    if (!user || !user.uid) {
      setPrefLocation(null);
      return;
    }
    const loadPref = async () => {
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (snap.exists()) setPrefLocation(snap.data().prefLocation || null);
      } catch (err) {
        console.error("Error loading preferred location:", err);
      }
    };
    loadPref();
  }, [user]);

  useEffect(() => {
    const term = addressQuery.trim();
    if (term.length < 3) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      return;
    }

    const cacheKey = "porchpobox_geocode_cache_v1";
    let cache = {};
    try {
      cache = JSON.parse(localStorage.getItem(cacheKey) || "{}");
    } catch {}

    const cached = cache[`suggest:${term.toLowerCase()}`];
    if (cached) {
      setSuggestions(cached);
      setSuggestionsOpen(true);
      return;
    }

    let cancelled = false;
    const delay = setTimeout(async () => {
      setSuggesting(true);
      try {
        const res = await fetch(
          `${getApiUrl("/api/geocode")}?q=${encodeURIComponent(term)}&limit=5`,
          { headers: { "Accept-Language": "en" } },
        );
        const payload = await res.json();
        const data = payload.results || [];
        if (!cancelled) {
          const mapped = data.map((r) => ({
            display_name: r.display_name,
            lat: r.lat,
            lon: r.lon,
          }));
          setSuggestions(mapped);
          setSuggestionsOpen(mapped.length > 0);
          cache[`suggest:${term.toLowerCase()}`] = mapped;
          try {
            localStorage.setItem(cacheKey, JSON.stringify(cache));
          } catch {}
        }
      } catch {
        if (!cancelled) setSuggestionsOpen(false);
      } finally {
        if (!cancelled) setSuggesting(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(delay);
    };
  }, [addressQuery]);

  const handleSuggestionSelect = (suggestion) => {
    setAddressQuery(suggestion.display_name);
    setSuggestions([]);
    setSuggestionsOpen(false);
    setUserCoords({
      lat: parseFloat(suggestion.lat),
      lng: parseFloat(suggestion.lon),
    });
    setLocateError("");
  };

  const handleLocate = async (e) => {
    e.preventDefault();
    const q = addressQuery.trim();
    if (!q) return;
    setLocating(true);
    setLocateError("");
    try {
      const res = await fetch(
        `${getApiUrl("/api/geocode")}?q=${encodeURIComponent(q)}&limit=1`,
        { headers: { "Accept-Language": "en" } },
      );
      const payload = await res.json();
      const data = payload.results || [];
      if (data[0]) {
        setUserCoords({
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon),
        });
      } else {
        setLocateError(
          "We couldn't find that address. Try adding a city and state, or a ZIP code.",
        );
      }
    } catch (err) {
      console.error("Error locating address:", err);
      setLocateError(
        "Something went wrong while locating your address. Please try again.",
      );
    } finally {
      setLocating(false);
    }
  };

  const handleSetPreferred = async (vendor) => {
    if (!user || !user.uid) {
      setPrefMessage("Please log in to set your preferred Porch P.O. Box.");
      return;
    }
    setPrefMessage("");
    setPrefSaving(true);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        prefLocation: {
          id: vendor.id,
          businessName: vendor.businessName || "Unknown",
          streetAddress: vendor.streetAddress || "",
          city: vendor.city || "",
          state: vendor.state || "",
          zipCode: vendor.zipCode || "",
        },
      });
      setPrefLocation({
        id: vendor.id,
        businessName: vendor.businessName || "Unknown",
      });
      setPrefMessage(
        `${vendor.businessName || "This location"} is now your preferred Porch P.O. Box.`,
      );
    } catch (err) {
      console.error("Error saving preferred location:", err);
      setPrefMessage(
        "Could not save your preferred location. Please try again.",
      );
    } finally {
      setPrefSaving(false);
    }
  };

  const isPreferred = (vendorId) => prefLocation?.id === vendorId;

  // Fetch aggregate waiting package count for members
  useEffect(() => {
    if (!user || !user.uid || activeVendors.length === 0) return;

    const fetchUserStats = async () => {
      try {
        let totalWaiting = 0;
        await Promise.all(
          activeVendors.map(async (vendor) => {
            const countSnap = await getDoc(
              doc(db, "partners", vendor.id, "packageCounts", user.uid),
            );
            if (countSnap.exists()) {
              totalWaiting += Number(countSnap.data().count) || 0;
            }
          }),
        );
        setUserWaitingCount(totalWaiting);
      } catch (err) {
        console.error("Error fetching user stats for main page:", err);
      }
    };

    fetchUserStats();
  }, [user, activeVendors]);

  const toggleVendorExpanded = (vendorId) => {
    setExpandedVendorIds((current) =>
      current.includes(vendorId)
        ? current.filter((id) => id !== vendorId)
        : [...current, vendorId],
    );
  };

  const scrollToLocations = () => {
    document
      .getElementById("locations")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const location = useLocation();

  useEffect(() => {
    if (location.hash === "#locations") {
      scrollToLocations();
    }
  }, [location.hash]);

  useEffect(() => {
    if (!mapView && locationsListRef.current) {
      locationsListRef.current.focus();
    }
  }, [mapView]);

  const isActiveMember =
    user &&
    (userStatus === "active" ||
      userStatus === "trial" ||
      userStatus === "member");

  return (
    <div className="mp">
      <Seo
        description="Porch P.O. Box is a secure package receiving service that stops porch piracy. Get packages delivered to trusted local partners near you, with flexible plans and no missed deliveries."
        keywords="package receiving service, secure package delivery, stop porch pirates, porch piracy protection, package pickup location, Porch P.O. Box"
      />
      <section className="mp-hero" aria-label="Introduction">
        <div className="mp-container mp-hero__grid">
          <div className="mp-hero__content">
            <div className="mp-eyebrow">
              <span aria-hidden="true">📦</span> Secure local package receiving
            </div>
            <h1 className="mp-hero__title">
              Stop Porch Pirates.
              <br />
              Never Miss a Package.
            </h1>
            <p className="mp-hero__subtitle">{MAIN_PAGE_MESSAGE}</p>
            <button
              type="button"
              className="mp-hero__locations"
              onClick={scrollToLocations}
            >
              Now serving the Bay Area · {activeVendors.length} locations
            </button>
            <div className="mp-hero__actions">
              <button
                type="button"
                className="mp-btn mp-btn--primary"
                onClick={scrollToLocations}
              >
                Find a location
              </button>
              <Link className="mp-btn mp-btn--outline-green" to="/register">
                Sign up now and get your first delivery free
              </Link>
              <Link className="mp-btn mp-btn--outline-green" to="/plans">
                See pricing
              </Link>
              <Link
                className="mp-btn mp-btn--outline-green"
                to="/become-a-partner"
              >
                Become paid partner
              </Link>
            </div>
          </div>
          <div className="mp-hero__photo">
            <img
              src="/partnerPic.webp"
              alt="A delivery being received at a Porch P.O. Box partner location"
              width="1200"
              height="800"
              fetchpriority="high"
            />
          </div>
        </div>
      </section>

      <section
        className="mp-section mp-section--tight"
        id="how-it-works"
        aria-labelledby="how-heading"
      >
        <div className="mp-container">
          <center>
            <h2 id="how-heading">How it works</h2>
          </center>

          <div className="mp-steps">
            <div className="mp-step">
              <div className="mp-step__number">1</div>
              <h3 className="mp-step__title">Choose a location</h3>
              <p className="mp-step__desc">
                Pick a trusted Porch P.O. Box partner near you.
              </p>
            </div>
            <div className="mp-step">
              <div className="mp-step__number">2</div>
              <h3 className="mp-step__title">Ship to that address</h3>
              <p className="mp-step__desc">
                Use your selected Porch P.O. Box address as your
                mailing/shipping address.
              </p>
            </div>
            <div className="mp-step">
              <div className="mp-step__number">3</div>
              <h3 className="mp-step__title">Pick up when ready</h3>
              <p className="mp-step__desc">
                Get notified when your package arrives at the Porch P.O. Box,
                then pick it up on your schedule.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section
        className="mp-section mp-section--tight"
        id="locations"
        aria-label="Locations"
      >
        <div className="mp-container">
          <div className="mp-section-header">
            <h2 className="mp-section-title">Find a Porch P.O. Box near you</h2>
            {/* <p className="mp-section-sub">
              Enter your address, city, or ZIP to see nearby Porch P.O. Boxes.
            </p> */}
          </div>
          <form className="mp-locate" onSubmit={handleLocate} role="search">
            <div className="mp-locate__bar">
              <span className="mp-locate__icon" aria-hidden="true">
                📍
              </span>
              <div className="mp-locate__input-wrap">
                <input
                  type="search"
                  className="mp-locate__input"
                  placeholder="Enter your address, city, or ZIP code..."
                  value={addressQuery}
                  onChange={(e) => setAddressQuery(e.target.value)}
                  onFocus={() => {
                    if (suggestions.length > 0) setSuggestionsOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSuggestionsOpen(false);
                  }}
                  aria-label="Enter your address to find nearby boxes"
                  role="combobox"
                  aria-expanded={suggestionsOpen}
                  aria-controls="mp-locate-suggestions"
                  aria-autocomplete="list"
                />
                {suggesting && (
                  <span className="mp-locate__spinner" aria-hidden />
                )}
                {suggestionsOpen && suggestions.length > 0 && (
                  <ul
                    id="mp-locate-suggestions"
                    className="mp-locate__suggestions"
                    role="listbox"
                  >
                    {suggestions.map((suggestion, index) => (
                      <li key={`${suggestion.display_name}-${index}`}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={false}
                          className="mp-locate__suggestion"
                          onClick={() => handleSuggestionSelect(suggestion)}
                        >
                          {suggestion.display_name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <button
                type="submit"
                className="mp-btn mp-btn--primary mp-locate__submit"
                disabled={locating}
              >
                {locating ? "Locating…" : "Find Nearby"}
              </button>
            </div>
            {locateError && (
              <p className="mp-error mp-locate__error">{locateError}</p>
            )}
            {userCoords && (
              <p className="mp-locate__result">
                Showing boxes near your address, closest first.
                <button
                  type="button"
                  className="mp-locate__clear"
                  onClick={() => setUserCoords(null)}
                >
                  Clear
                </button>
              </p>
            )}
          </form>
          <div className="mp-locations">
            <section
              className="mp-card mp-card--cream"
              aria-labelledby="locations-heading"
            >
              <h3 id="locations-heading" className="mp-card__title">
                Locations
              </h3>

              {!vendorsLoading && !vendorsError && activeVendors.length > 0 && (
                <div className="mp-search-wrap">
                  <input
                    type="search"
                    className="mp-search"
                    aria-label="Filter locations by city or ZIP code"
                    placeholder="Filter by city or zip..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
              )}

              {vendorsLoading ? (
                <p className="mp-muted mp-muted--italic">Loading partners…</p>
              ) : vendorsError ? (
                <p className="mp-error">{vendorsError}</p>
              ) : activeVendors.length === 0 ? (
                <p className="mp-muted">
                  No active partner locations yet. Check back soon or{" "}
                  <Link to="/contact">contact us</Link> to learn more.
                </p>
              ) : vendorsWithDistance.length === 0 ? (
                <p className="mp-muted">No locations match your search.</p>
              ) : (
                <>
                  {prefMessage && (
                    <p className="mp-locate__message" role="status">
                      {prefMessage}
                    </p>
                  )}
                  <ul className="mp-vendor-list">
                    {vendorsWithDistance.map(({ vendor, distance }) => (
                      <li
                        key={vendor.id}
                        className={`mp-vendor-item${isPreferred(vendor.id) ? " mp-vendor-item--preferred" : ""}`}
                      >
                        <button
                          type="button"
                          className="mp-vendor-toggle"
                          onClick={() => toggleVendorExpanded(vendor.id)}
                          aria-expanded={expandedVendorIds.includes(vendor.id)}
                        >
                          <strong>
                            {vendor.businessName || "Unnamed partner"}
                          </strong>
                          <span className="mp-vendor-toggle__right">
                            {userCoords && Number.isFinite(distance) && (
                              <span className="mp-vendor-distance">
                                {formatDistance(distance)}
                              </span>
                            )}
                            {isPreferred(vendor.id) && (
                              <span
                                className="mp-vendor-badge"
                                aria-label="Your preferred location"
                              >
                                ✓ Preferred
                              </span>
                            )}
                            <span
                              className="mp-vendor-chevron"
                              aria-hidden="true"
                            >
                              {expandedVendorIds.includes(vendor.id)
                                ? "▲"
                                : "▼"}
                            </span>
                          </span>
                        </button>
                        {expandedVendorIds.includes(vendor.id) && (
                          <div className="mp-vendor-detail">
                            {(vendor.streetAddress || vendor.city) && (
                              <div>
                                {[
                                  vendor.streetAddress,
                                  vendor.city,
                                  vendor.state,
                                  vendor.zipCode,
                                ]
                                  .filter(Boolean)
                                  .join(", ")}
                              </div>
                            )}
                            <div className="mp-vendor-detail__hours">
                              Hours:{" "}
                              {vendor.storeHours ||
                                vendor.store_hours ||
                                "Not provided"}
                            </div>
                            {user?.uid && !prefLocation && (
                              <button
                                type="button"
                                className="mp-btn mp-btn--green mp-vendor-pref-btn"
                                onClick={() => handleSetPreferred(vendor)}
                                disabled={prefSaving}
                              >
                                Set as my preferred Porch P.O. Box
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            {markersWithDistance.length > 0 && (
              <div
                className="mp-card mp-map-wrap"
                role="region"
                aria-label={
                  mapView
                    ? "Map of partner locations"
                    : "List of partner locations"
                }
                aria-describedby="map-instructions"
              >
                <div className="mp-map-toolbar">
                  <span className="mp-map-toolbar__hint" id="map-instructions">
                    {mapView
                      ? "Map of partner locations"
                      : "List of partner locations"}
                  </span>
                  <button
                    type="button"
                    className="mp-map-toggle"
                    onClick={() => {
                      setMapView((v) => !v);
                    }}
                    aria-expanded={mapView}
                    aria-controls="locations-list"
                  >
                    {mapView ? "List" : "Map"}
                  </button>
                </div>
                {mapView ? (
                  <Suspense
                    fallback={
                      <div className="mp-map-canvas mp-map-canvas--loading">
                        <p style={{ color: "#667085", fontSize: 14 }}>
                          Loading map…
                        </p>
                      </div>
                    }
                  >
                    <PartnerMap
                      mapCenter={mapCenter}
                      zoom={userCoords ? 13 : 12}
                      userCoords={userCoords}
                      markersWithDistance={markersWithDistance}
                      mapRef={mapRef}
                      focusedMarkerId={focusedMarkerId}
                      onMarkerFocus={setFocusedMarkerId}
                      onMarkerBlur={() => setFocusedMarkerId(null)}
                      isPreferred={isPreferred}
                    />
                  </Suspense>
                ) : (
                  <ul
                    ref={locationsListRef}
                    id="locations-list"
                    className="mp-map-list"
                    aria-label="All partner locations"
                    tabIndex={-1}
                  >
                    {markersWithDistance.map(
                      ({ vendor, lat, lng, distance }) => (
                        <li
                          key={vendor.id}
                          id={`sr-loc-${vendor.id}`}
                          aria-current={
                            focusedMarkerId === vendor.id
                              ? "location"
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            className="mp-map-list__btn"
                            onFocus={() => {
                              setFocusedMarkerId(vendor.id);
                              if (
                                mapRef.current &&
                                typeof mapRef.current.panTo === "function"
                              ) {
                                mapRef.current.panTo([lat, lng]);
                              }
                            }}
                            onBlur={() => setFocusedMarkerId(null)}
                          >
                            <span className="mp-map-list__name">
                              {vendor.businessName || "Partner location"}
                            </span>
                            <span className="mp-map-list__addr">
                              {[vendor.streetAddress, vendor.city, vendor.state]
                                .filter(Boolean)
                                .join(", ")}
                            </span>
                            {userCoords && Number.isFinite(distance) && (
                              <span className="mp-map-list__dist">
                                {formatDistance(distance)}
                              </span>
                            )}
                            {isPreferred(vendor.id) && (
                              <span className="mp-map-list__pref">
                                <span aria-hidden="true">✓</span> Your preferred
                                location
                              </span>
                            )}
                          </button>
                        </li>
                      ),
                    )}
                  </ul>
                )}
              </div>
            )}
          </div>

          {isActiveMember ? (
            <div className="mp-strip" role="status">
              <div>
                <h3 className="mp-strip__title">Your membership is active</h3>
                <p className="mp-strip__text">
                  {userWaitingCount > 0 ? (
                    <Link to="/profile" className="mp-link">
                      {userWaitingCount} package
                      {userWaitingCount !== 1 ? "s" : ""} waiting for pickup
                    </Link>
                  ) : (
                    "No packages waiting for pickup."
                  )}
                </p>
              </div>
              <Link className="mp-btn mp-btn--dark" to="/profile">
                Go to profile
              </Link>
            </div>
          ) : (
            !partnerProfile && (
              <div className="mp-strip">
                <div>
                  <h3 className="mp-strip__title">From $20/month</h3>
                  <p className="mp-strip__text">
                    Unlimited receiving. No contracts. Cancel anytime.
                  </p>
                </div>
                <div className="mp-strip__actions">
                  <Link className="mp-btn mp-btn--dark" to="/plans">
                    Choose a plan
                  </Link>
                  <button
                    type="button"
                    className="mp-plans-toggle mp-plans-toggle--inline"
                    onClick={() => setPlansExpanded((v) => !v)}
                    aria-expanded={plansExpanded}
                  >
                    {plansExpanded ? "Hide options" : "Compare options"}
                  </button>
                </div>
                {plansExpanded && (
                  <div className="mp-strip__extra">
                    <OneTimeProduct user={user} compact />
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </section>

      <section
        className="mp-section mp-section--tight mp-more"
        aria-label="Next steps"
      >
        <div className="mp-container mp-more__grid">
          <div className="mp-more__card">
            <h2 className="mp-more__title">For local businesses</h2>
            <p className="mp-more__text">
              Use space you already have, bring in neighbors, and earn $10 for
              every subscriber you refer.
            </p>
            <Link className="mp-btn mp-btn--green" to="/become-a-partner">
              Become a paid partner
            </Link>
          </div>
          <div className="mp-more__card">
            <h2 className="mp-more__title">Know a good partner?</h2>
            <p className="mp-more__text">
              Refer a local business. If they join, you get a year of free
              service.
            </p>
            <Link className="mp-btn mp-btn--gold-text" to="/referrals">
              Submit a referral
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default MainPage;
