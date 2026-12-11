# Tap notice image to enlarge

## What changes
- In the /hello notice popup, tapping the notice image opens it full screen (up to 95% of the screen, whole image visible, notice subject as title).
- A small zoom icon on the image hints that it can be tapped.
- Close with the X, Esc, or by tapping outside; you return to the notice.
- The /access Notices edit preview stays as it is.

## Technical details
- `src/components/hello/HelloNoticesPopup.tsx`: add `showFullImage` state, wrap the `<img>` in a clickable `cursor-zoom-in` button with ZoomIn overlay, and add a second `Dialog` (`max-w-[95vw] max-h-[95vh]`, image `max-h-[85vh] object-contain`), matching the existing pattern in `NoticePopupDialog.tsx`.
- Reset `showFullImage` when moving to the next notice.
