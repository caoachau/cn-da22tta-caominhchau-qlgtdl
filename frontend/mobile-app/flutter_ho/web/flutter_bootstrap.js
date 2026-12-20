{{flutter_js}}
{{flutter_build_config}}

// Remove only Flutter's legacy worker. The current build uses plain HTTP
// caching, and other applications on this origin can keep their own caches.
async function clearLegacyFlutterWorker() {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration(document.baseURI);
  const worker = registration?.active ?? registration?.waiting ?? registration?.installing;
  if (registration?.scope === document.baseURI && worker &&
      new URL(worker.scriptURL).pathname.endsWith('/flutter_service_worker.js')) {
    await registration.unregister();
    if (navigator.serviceWorker.controller?.scriptURL === worker.scriptURL) {
      window.location.reload();
      return true;
    }
  }
}

window.addEventListener('flutter-first-frame', () => {
  document.getElementById('nep-boot')?.remove();
}, {once: true});

clearLegacyFlutterWorker().catch(() => false).then(reloading => {
  if (!reloading) return _flutter.loader.load();
}).catch(() => {
  const status = document.getElementById('nep-boot-status');
  if (status) status.textContent = 'Chưa mở được ứng dụng. Hãy tải lại trang.';
});
