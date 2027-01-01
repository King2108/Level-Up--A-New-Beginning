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
    "revision": "bb3c401a0cbcd81cba66632abe21f27c"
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
    "url": "assets/web-Dc08XngY.js",
    "revision": null
  }, {
    "url": "assets/web-CkHPoy6H.js",
    "revision": null
  }, {
    "url": "assets/status_chamber_aura_1798493701912-xHqr1X4g.jpg",
    "revision": null
  }, {
    "url": "assets/index-c73-ItZz.css",
    "revision": null
  }, {
    "url": "assets/index-2q9VwECy.js",
    "revision": null
  }, {
    "url": "assets/activity_card_abstract_1798493702432-DJGPJ03e.jpg",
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
    "revision": "189612036d42713adea414eee1ea814f"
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
