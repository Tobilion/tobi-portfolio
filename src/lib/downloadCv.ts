/**
 * Save the CV to the user's device.
 *
 * The previous implementation used `window.open(path, "_blank")`. Mobile
 * popup blockers and in-app browsers (WhatsApp, Instagram, linked tabs)
 * return `null` from that call and leave the user on a blank page, which is
 * the "redirected me to null" report. Clicking a same-origin anchor with the
 * `download` attribute goes through the browser's download manager instead,
 * so there is no popup to block and the file is saved rather than rendered in
 * a tab.
 */
export function downloadCv(): void {
  const link = document.createElement("a");
  link.href = "/Tobiloba_Jagun_CV.pdf";
  link.download = "Tobiloba_Jagun_CV.pdf";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}
