// getDeviceInfo.js

const getBrowserName = (ua) => {
    if (/edg\//i.test(ua)) return 'edge';
    if (/opr\/|opera/i.test(ua)) return 'opera';
    if (/firefox|fxios/i.test(ua)) return 'firefox';
    if (/chrome|crios|chromium/i.test(ua)) return 'chrome';
    if (/safari/i.test(ua)) return 'safari';
    return 'unknown';
};

const getPlatform = (ua) => {
    if (/android/i.test(ua)) return 'android';
    // iPadOS 13+ reports itself as "Macintosh", so check touch support too
    const isIpadOS =
        /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
    if (/iphone|ipad|ipod/i.test(ua) || isIpadOS) return 'ios';
    return 'web';
};

const getPosition = (options) =>
    new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });

export async function getDeviceInfo({withGps = false} = {}) {
    const ua = navigator.userAgent || '';
    const platform = getPlatform(ua);

    // ---- Device info ----
    const info = {
        platform,
        browser: getBrowserName(ua),
        userAgent: ua,
        os: navigator.userAgentData?.platform || navigator.platform || 'unknown',
    };

    // Richer details where supported (Chromium only; Firefox/Safari skip this)
    try {
        const hi = await navigator.userAgentData?.getHighEntropyValues?.([
            'model',
            'platformVersion',
        ]);
        if (hi) {
            if (hi.model) info.model = hi.model;
            if (hi.platformVersion) {
                info.os = `${info.os} ${hi.platformVersion}`;
            }
        }
    } catch (_) {
        // ignore, basic info is still returned
    }

    // ---- Location ----
    if (withGps) {
        if (!('geolocation' in navigator)) {
            info.locationError = 'Geolocation not supported';
            return info;
        }

        try {
            const pos = await getPosition({
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0,
            });

            info.latitude = pos.coords.latitude;
            info.longitude = pos.coords.longitude;

            try {
                const params = new URLSearchParams({
                    latitude: pos.coords.latitude,
                    longitude: pos.coords.longitude,
                    localityLanguage: 'en',
                });
                const res = await fetch(
                    `https://api.bigdatacloud.net/data/reverse-geocode-client?${params}`
                );
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                info.country = data.countryName;
                info.countryCode = data.countryCode;
            } catch (_) {
                // Coordinates are still returned if the country lookup fails
            }
        } catch (e) {
            // GeolocationPositionError codes: 1 = denied, 2 = unavailable, 3 = timeout
            const messages = {
                1: 'Location permission denied',
                2: 'Location unavailable (services may be disabled)',
                3: 'Location request timed out',
            };
            info.locationError = messages[e?.code] || e?.message || String(e);
        }
    }

    return JSON.stringify(info, null, 2);
}