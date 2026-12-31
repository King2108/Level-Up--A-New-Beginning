/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-d667eb67'], (function (workbox) { 'use strict';

  self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
    }
  });

  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "6a22362cc4be9997a180dce733b92ac8"
  }, {
    "url": "pwa-512x512.png",
    "revision": "66930b7e7864a6d2c129a4ce0cab7cf6"
  }, {
    "url": "pwa-192x192.png",
    "revision": "568519e32dca89ea288baec583199c92"
  }, {
    "url": "index.html",
    "revision": "79b6c10e5ebe0228819383a13495a3ba"
  }, {
    "url": "icon.svg",
    "revision": "7669765e4be66db4046d5f5fc4ceb723"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "417fac9f738ec16451ff312bce72c03d"
  }, {
    "url": "src/assets/images/status_chamber_aura_1798493701912.jpg",
    "revision": "ba43f9042deb932ed9cbb55d9619c146"
  }, {
    "url": "src/assets/images/levelup_emblem_bg_1798493704482.jpg",
    "revision": "e7cead506ad0feecf2d5701539f3085b"
  }, {
    "url": "src/assets/images/activity_card_abstract_1798493702432.jpg",
    "revision": "6601ff492b1fe79dafa349ad99819a92"
  }, {
    "url": "assets/workbox-window.prod.es5-XocebZZQ.js",
    "revision": null
  }, {
    "url": "assets/web-CDaNXHAl.js",
    "revision": null
  }, {
    "url": "assets/web-BIpK93vX.js",
    "revision": null
  }, {
    "url": "assets/index-BGk-UBYl.css",
    "revision": null
  }, {
    "url": "assets/index-B7o3PBZi.js",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-31-17-04-47-620_com.android.systemui_8ba57f11.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-19-11-38-161_com.android.systemui_a2c8a2fe.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-16-04-15-760_com.android.systemui_9fc345ac.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-15-23-50-588_com.android.systemui_6ea1f811.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-15-23-48-078_com.android.systemui_f668f8d4.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-15-23-40-425_com.android.systemui_91b6bd55.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-15-04-21-230_com.android.systemui_777334c7.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-14-58-36-820_com.android.systemui_f4aee485.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-14-50-39-678_com.android.systemui_23a25bc8.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-14-50-31-148_com.android.systemui_85a1798a.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-13-51-52-342_com.android.systemui_ef0f38a8.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-13-51-50-395_com.android.systemui_2b20b650.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-13-21-27-319_com.android.systemui_e45b8b17.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-13-04-53-006_com.android.systemui_d2f5ee88.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-12-59-49-473_com.android.systemui_a5b33d07.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-12-58-33-565_com.android.systemui_7f82aaf2.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-12-44-17-712_com.android.systemui_913cfd0e.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-12-41-57-412_com.android.systemui_fdf718dc.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-30-11-35-02-439_com.android.systemui_3e89191c.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-29-04-46-42-519_com.miui.securitycenter_ea17c4b5.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_2026-12-29-04-44-23-863_com.miui.securitycenter_9579e2de.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG-20261229-WA0000_0dd55d27.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "417fac9f738ec16451ff312bce72c03d"
  }, {
    "url": "icon.svg",
    "revision": "7669765e4be66db4046d5f5fc4ceb723"
  }, {
    "url": "pwa-192x192.png",
    "revision": "568519e32dca89ea288baec583199c92"
  }, {
    "url": "pwa-512x512.png",
    "revision": "66930b7e7864a6d2c129a4ce0cab7cf6"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "6a22362cc4be9997a180dce733b92ac8"
  }, {
    "url": "manifest.webmanifest",
    "revision": "dd95e179ef6590e4eb1b7c4887550610"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /\/version\.json$/]
  }));
  workbox.registerRoute(/\/version\.json(\?.*)?$/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/\/mediapipe\/.*/i, new workbox.CacheFirst({
    "cacheName": "mediapipe-pose-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 12,
      maxAgeSeconds: 15552000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
