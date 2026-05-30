const CACHE_NAME = 'waitless-v1';
const OFFLINE_CACHE = 'waitless-offline-v1';

// Files to cache for offline use
const CACHE_FILES = [
  '/',
  '/index.html',
  '/manifest.json'
];

// Install - cache essential files
self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      console.log('WaitLess: Caching app files');
      return cache.addAll(CACHE_FILES);
    })
  );
  self.skipWaiting();
});

// Activate - clean old caches
self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(key) {
          return key !== CACHE_NAME && key !== OFFLINE_CACHE;
        }).map(function(key) {
          return caches.delete(key);
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch - serve from cache if offline
self.addEventListener('fetch', function(event) {
  var url = event.request.url;

  // For Supabase API calls - network first, fallback to cache
  if (url.includes('supabase.co') || url.includes('onrender.com')) {
    event.respondWith(
      fetch(event.request).then(function(response) {
        // Cache successful API responses
        if (response && response.status === 200) {
          var responseClone = response.clone();
          caches.open(OFFLINE_CACHE).then(function(cache) {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      }).catch(function() {
        // Network failed - try cache
        return caches.match(event.request).then(function(cached) {
          if (cached) return cached;
          // Return empty array for API calls when offline
          return new Response(JSON.stringify([]), {
            headers: { 'Content-Type': 'application/json' }
          });
        });
      })
    );
    return;
  }

  // For app files - cache first, then network
  event.respondWith(
    caches.match(event.request).then(function(cached) {
      if (cached) return cached;
      return fetch(event.request).then(function(response) {
        if (response && response.status === 200) {
          var responseClone = response.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      }).catch(function() {
        // Offline fallback - return cached index.html
        return caches.match('/index.html');
      });
    })
  );
});

// Background sync for offline tokens
self.addEventListener('sync', function(event) {
  if (event.tag === 'sync-tokens') {
    console.log('WaitLess: Syncing offline tokens...');
  }
});
