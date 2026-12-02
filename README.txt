Python Master Academy — PWA package

Files:
- index.html: app interface
- manifest.webmanifest: installable PWA metadata
- sw.js: offline app-shell caching
- icons/: app icons

Next:
1. Upload the contents of this folder to an HTTPS static host (for example GitHub Pages).
2. Open the published HTTPS URL in PWA Builder.
3. Run its checks, then use the Android package option to generate APK/AAB.

Important:
- This offline setup caches the app shell and static assets. It does not make future AI answers,
  remote content, or any external service work offline.
- Test the published URL over HTTPS before packaging.
