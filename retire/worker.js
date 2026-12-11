// retire/worker.js — Kanshou's old Cloudflare app, retired (Nima, 2026-12-11: "retire the old kanshou app, we want to
// utilise this new one with the search and everything"). Kanshou lives in Work-Hub now, at Home → Kanshou.
// Every visit, old bookmarks and the old home-screen icon included, is sent there. Deployed in place of the
// Next.js app under the same Worker name, so the old address keeps working, just forwarding.
const TO = 'https://work-hub-e7lck.ondigitalocean.app/home/kanshou'
export default {
  fetch() {
    return Response.redirect(TO, 301)
  },
}
