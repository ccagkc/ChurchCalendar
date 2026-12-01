// ==========================================
// 葵涌堂悅曆 · Service Worker (FCM & PWA)
// 快取版本: v261202_v2.2_DeviceTrust
// ==========================================

const DEFAULT_SITE_URL = 'https://ccagkc.github.io/ChurchCalendar/';

// ⭐ 1. 最優先註冊 notificationclick（必須在 firebase.messaging() 之前）
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.stopImmediatePropagation();

    const data = event.notification.data || {};

    const rawUrl =
        data.url ||
        data.link ||
        data.FCM_MSG?.data?.url ||
        data.FCM_MSG?.data?.link ||
        data.FCM_MSG?.fcmOptions?.link ||
        data.FCM_MSG?.notification?.click_action ||
        '';

    if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
        console.log('[SW] ℹ️ 無有效 URL，點擊後只關閉通知');
        return;
    }

    let targetUrl = null;
    const cleanedUrl = rawUrl.trim();

    if (cleanedUrl.startsWith('?')) {
        targetUrl = DEFAULT_SITE_URL + cleanedUrl;
    } else if (cleanedUrl.startsWith('http://') || cleanedUrl.startsWith('https://')) {
        try {
            const parsedUrl = new URL(cleanedUrl);
            if (parsedUrl.hostname === 'ccagkc.github.io' &&
                parsedUrl.pathname.includes('ChurchCalendar')) {
                targetUrl = parsedUrl.href;
            }
        } catch (e) {
            console.warn('[SW] URL 格式錯誤，不開啟');
        }
    }

    if (!targetUrl) {
        console.log('[SW] ℹ️ 無法解析出有效目標網址，只關閉通知');
        return;
    }

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if (client.url && client.url.includes('ChurchCalendar') && 'focus' in client) {
                    if ('navigate' in client) {
                        client.navigate(targetUrl);
                    }
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow(targetUrl);
            }
        })
    );
});

// 2. 載入 Firebase SDK
importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: "AIzaSyAEMB-eVojfzcUMyKt9JgGK_okPRO2V73g",
    authDomain: "ccagkc-biblereading-project.firebaseapp.com",
    projectId: "ccagkc-biblereading-project",
    storageBucket: "ccagkc-biblereading-project.firebasestorage.app",
    messagingSenderId: "962459311265",
    appId: "1:962459311265:web:cbad43a46491a046e5e4e0"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
    console.log('[SW] 🚨 攔截到背景推播 Payload: ', payload);
});

// ==========================================
// 4. PWA 離線快取
// ==========================================
const CACHE_NAME = 'ccagkc-pwa-cache-v261202_v2.2_DeviceTrust';
const STATIC_ASSETS = [
    './',
    './index.html',
    './style.css?v=5',
    './manifest.json',
    './icon-192.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.map((key) => {
                    if (key !== CACHE_NAME) return caches.delete(key);
                })
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    const url = new URL(req.url);

    if (req.method !== 'GET' || !url.protocol.startsWith('http')) return;
    if (
        url.hostname.includes('googleapis.com') ||
        url.hostname.includes('docs.google.com') ||
        url.hostname.includes('firebase') ||
        url.hostname.includes('google-analytics')
    ) {
        return;
    }

    event.respondWith(
        fetch(req)
            .then((response) => {
                if (response && response.status === 200 && response.type === 'basic') {
                    const responseToCache = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, responseToCache));
                }
                return response;
            })
            .catch(() =>
                caches.match(req).then((cached) => {
                    if (cached) return cached;
                    if (req.mode === 'navigate') {
                        return caches.match('./index.html');
                    }
                    return Response.error();
                })
            )
    );
});