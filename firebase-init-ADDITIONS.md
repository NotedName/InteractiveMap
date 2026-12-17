# Wiring up building photo uploads (item 7)

`map.js` now calls two functions that don't exist yet in your `firebase-init.js`:

- `window.fb.uploadBuildingPhoto(locId, file)` → uploads the file, returns `{ url, path }`
- `window.fb.deleteBuildingPhoto(path)` → removes a previously-uploaded file

I didn't have `firebase-init.js` in this conversation, so I can't edit it directly —
add the block below to it (adjust the import version to match whatever
`firebase-app`/`firebase-firestore`/`firebase-auth` version you're already importing
elsewhere in that file, and reuse your existing `app` instance instead of calling
`initializeApp` again).

```js
import {
  getStorage, ref, uploadBytes, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-storage.js";

const storage = getStorage(app); // reuse the same `app` used for auth/firestore

async function uploadBuildingPhoto(locId, file) {
  const path = `building-photos/${locId}/${Date.now()}-${file.name}`;
  const sref = ref(storage, path);
  await uploadBytes(sref, file);
  const url = await getDownloadURL(sref);
  return { url, path };
}

async function deleteBuildingPhoto(path) {
  await deleteObject(ref(storage, path));
}

window.fb.uploadBuildingPhoto = uploadBuildingPhoto;
window.fb.deleteBuildingPhoto = deleteBuildingPhoto;
```

You'll also need Storage security rules so only admins can write — see
`storage.rules`, which mirrors the `isAdmin()` check in your `firestore.rules`
(a signed-in user whose UID has a doc in `/admins`) so there's one source of
truth for admin membership instead of two.

Until this is added, clicking the upload button in the sidebar will show an
alert saying photo upload isn't wired up yet, instead of failing silently.

## What already works client-side
- `loc.photo = { url, path }` gets saved onto the location object via your existing
  `window.fb.saveLocation(loc)` — no schema changes needed elsewhere.
- Only signed-in admins (`isAdminUser === true`) see the upload/delete buttons on a
  building's photo. Everyone else just sees the photo (or the placeholder).
- Replacing a photo deletes the old storage file automatically (best-effort).
