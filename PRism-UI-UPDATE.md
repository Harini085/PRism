# PRism — landing page and compact report UI
Apply to the working PRism 1.2 account release. This is a frontend-only overlay.
It does not contain backend code, credentials, dependencies, or database changes.

## Apply on Windows
1. Stop the Vite client with Ctrl+C. If prompted, enter Y. Leave Express and
   FastAPI running if they're already working.
2. Confirm the patch archive name in Downloads.
3. Back up App.jsx, Report.jsx, Auth.jsx, index.css and vercel.json if you have
   made local changes since applying PRism 1.2. The patch replaces those files.
4. From PowerShell, run:

```powershell
Expand-Archive -Path "$env:USERPROFILE\Downloads\PRism-landing-ui-update.zip" -DestinationPath "$env:USERPROFILE\Downloads\pr-sentinel-final\pr-sentinel" -Force
cd "$env:USERPROFILE\Downloads\pr-sentinel-final\pr-sentinel\client"
npm run dev
```

5. Open http://localhost:5173. The new public homepage is the landing page.
   Use Get started/Create account, Sign in, Continue as guest or Workspace.
   The dashboard now lives at http://localhost:5173/dashboard.
6. Verify both color themes and mobile layout, then sign in to an existing
   account and run a branch analysis. Confirm the commit appears beside the
   report metadata, and a partial report displays a compact warning by the
   risk score. Clicking it scrolls to Scan coverage. The static report example
   on the landing page is explicitly labeled Demo report.
7. Test logout and another sign-in. In a separate incognito tab, confirm guest
   mode and private history still work.
8. Run npm run build. The Vercel rewrite for /dashboard has been included.
   No service configuration changes are necessary for this UI update; deploy
   the upgraded account backend before the updated client when ready.

The existing prism artwork is reused from client/public/prism-optical.png.
Landing/auth markup and routing links were checked using React static rendering,
Vite production build passed, and local preview returned all seven app page
routes and the prism asset. Interactive browser rendering/visual layout and
live deployment were not verified here.
