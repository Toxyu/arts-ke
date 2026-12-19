import { getSupabase } from "./supabase";
import type { PublicArtwork, PaymentReadiness } from "../contracts/marketplace";
type DomControl = HTMLElement & { value: string; disabled: boolean; checked: boolean; files: FileList | null; max: string; reset(): void; };
const $ = (id: string): DomControl => {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing page element: " + id);
  return element as unknown as DomControl;
};
const grid = $("artGrid");
let works: PublicArtwork[] = [];
let filter = "All";
let savedIds = new Set<string>();
function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}
function money(work: PublicArtwork): string {
  if (work.price_kes === null || work.price_kes === undefined) return "Price on request";
  try { return new Intl.NumberFormat("en-KE", { style: "currency", currency: work.currency || "KES", maximumFractionDigits: 0 }).format(Number(work.price_kes)); }
  catch { return (work.currency || "KES") + " " + Number(work.price_kes).toLocaleString(); }
}
function render(): void {
  const visible = works.filter((work) => filter === "All" || work.category.toLowerCase() === filter.toLowerCase());
  if (!visible.length) {
    grid.innerHTML = '<div style="grid-column:1/-1;padding:52px 20px;text-align:center;border:1px solid #e8e4dc;background:#faf9f6"><div class="eyebrow">Curated with care</div><h3 style="margin:12px 0">No approved artworks are listed yet.</h3><p style="color:#777;max-width:520px;margin:0 auto 18px">This collection is connected to the live ARTS KE catalogue. Real artwork appears after artist submission and moderation.</p><a class="darkbtn" href="/studio.html">Introduce your work ↗</a></div>';
    return;
  }
  grid.innerHTML = visible.map((work) => {
    const title = esc(work.title), artist = esc(work.artist), category = esc(work.category || "Artwork");
    const image = work.image_urls.length ? '<img loading="lazy" src="' + esc(work.image_urls[0]) + '" alt="' + title + ' by ' + artist + '">' : '<div class="art-placeholder">Image unavailable</div>';
    const saved = savedIds.has(work.id);
    return '<article class="card"><div class="artbox">' + image + '<span class="tag">' + category + '</span></div><div class="cardinfo"><div class="cardtop"><div><h3>' + title + '</h3><div class="artist">By ' + artist + '</div></div><div class="price">' + esc(money(work)) + '</div></div><div class="meta"><span>' + esc(work.medium || category) + '</span><a href="/enquiry.html?artwork=' + encodeURIComponent(work.id) + '">Enquire ↗</a></div><div class="art-actions"><button type="button" class="save-art" data-save-id="' + esc(work.id) + '" aria-pressed="' + String(saved) + '">' + (saved ? "♥ Saved" : "♡ Save artwork") + '</button></div></div></article>';
  }).join("");
}
async function loadSaved(): Promise<void> {
  if (!works.length) return;
  try {
    const client = await getSupabase();
    const { data: { user } } = await client.auth.getUser();
    if (!user) { savedIds.clear(); return; }
    const { data, error } = await client.from("artwork_saves").select("artwork_id").in("artwork_id", works.map((work) => work.id));
    if (error) throw error;
    savedIds = new Set((data || []).map((row: { artwork_id: string }) => row.artwork_id));
  } catch { savedIds.clear(); }
}
async function loadCatalogue(): Promise<void> {
  grid.innerHTML = '<div style="grid-column:1/-1;padding:40px;text-align:center;color:#777">Connecting to the live ARTS KE catalogue…</div>';
  try {
    const response = await fetch("/api/artworks", { headers: { Accept: "application/json" }, cache: "no-store" });
    const result = await response.json() as { items?: PublicArtwork[]; error?: string };
    if (!response.ok || !Array.isArray(result.items)) throw new Error(result.error || "Catalogue is temporarily unavailable.");
    works = result.items;
    await loadSaved();
    render();
  } catch {
    grid.innerHTML = '<div style="grid-column:1/-1;padding:40px;text-align:center;color:#777"><h3>We could not load the collection.</h3><p>The catalogue backend did not respond. Please refresh in a moment.</p></div>';
  }
}
function openModal(type: string): void {
  const titles: Record<string, string> = { artist: "Introduce your work", auction: "Explore the bidding room" };
  const descriptions: Record<string, string> = { artist: "Tell us a little about yourself and the work you create. Our team will follow up as artist onboarding opens.", auction: "The bidding room is connected. Register your interest while the first curated works are reviewed and scheduled." };
  const roles: Record<string, string> = { artist: "Artist / creator", auction: "Interested in auctions" };
  $("modalTitle").textContent = titles[type] || titles.artist;
  $("modalDesc").textContent = descriptions[type] || descriptions.artist;
  $("modalType").value = roles[type] || roles.artist;
  $("interestStatus").textContent = "";
  $("modal").classList.add("show");
}
function closeModal(): void { $("modal").classList.remove("show"); }
function toast(text: string): void {
  const element = $("toast"); element.textContent = text; element.style.display = "block";
  window.setTimeout(() => { element.style.display = "none"; }, 3500);
}
document.querySelectorAll<HTMLButtonElement>("[data-filter]").forEach((button) => button.addEventListener("click", () => {
  filter = button.dataset.filter || "All";
  document.querySelectorAll("[data-filter]").forEach((item) => item.classList.toggle("active", item === button));
  render();
}));
document.querySelectorAll<HTMLElement>("[data-open-modal]").forEach((element) => element.addEventListener("click", () => openModal(element.dataset.openModal || "artist")));
document.querySelectorAll<HTMLElement>("[data-close-modal]").forEach((element) => element.addEventListener("click", closeModal));
$("modal").addEventListener("click", (event) => { if (event.target === $("modal")) closeModal(); });
grid.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-save-id]");
  if (!button) return;
  const artworkId = button.dataset.saveId;
  if (!artworkId) return;
  button.disabled = true;
  try {
    const client = await getSupabase();
    const { data: { user } } = await client.auth.getUser();
    if (!user) { location.href = "/auth.html?mode=login&next=" + encodeURIComponent(location.pathname + location.search + "#discover"); return; }
    if (savedIds.has(artworkId)) {
      const { error } = await client.from("artwork_saves").delete().eq("user_id", user.id).eq("artwork_id", artworkId);
      if (error) throw error;
      savedIds.delete(artworkId); toast("Removed from your saved artworks.");
    } else {
      const { error } = await client.from("artwork_saves").insert({ user_id: user.id, artwork_id: artworkId });
      if (error) throw error;
      savedIds.add(artworkId); toast("Artwork saved to your account.");
    }
    render();
  } catch (error) { toast(error instanceof Error ? error.message : "We could not update your saved artworks."); button.disabled = false; }
});
$("artistInterestForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = $("artistInterestForm") as unknown as HTMLFormElement;
  const button = $("interestSubmit");
  const status = $("interestStatus");
  if (button.disabled) return;
  const values = new FormData(form);
  const payload = {
    name: String(values.get("name") || "").trim(),
    email: String(values.get("email") || "").trim(),
    role: String(values.get("role") || ""),
    portfolio_url: String(values.get("portfolio_url") || "").trim() || null,
    website: String(values.get("website") || "").trim(),
  };
  if (payload.name.length < 2 || !/^\S+@\S+\.\S+$/.test(payload.email)) { status.textContent = "Enter a valid name and email address."; return; }
  if (payload.portfolio_url) {
    try { const url = new URL(payload.portfolio_url); if (!["http:", "https:"].includes(url.protocol)) throw new Error(); }
    catch { status.textContent = "Enter a valid portfolio URL, including https://"; return; }
  }
  button.disabled = true; button.textContent = "Sending…"; status.textContent = "Submitting your interest to ARTS KE…";
  try {
    const response = await fetch("/api/artist-interest", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload), credentials: "same-origin" });
    const result = await response.json() as { success?: boolean; error?: string };
    if (!response.ok || result.success !== true) throw new Error(result.error || "We could not submit your interest.");
    status.textContent = "Thanks, your interest has been recorded."; toast("Your interest has been recorded."); form.reset(); window.setTimeout(closeModal, 900);
  } catch (error) { status.textContent = error instanceof Error ? error.message : "Submission failed. Please try again."; toast(status.textContent); }
  finally { button.disabled = false; button.textContent = "Send interest"; }
});
async function loadPaymentReadiness(): Promise<void> {
  try {
    const response = await fetch("/api/payments", { headers: { Accept: "application/json" }, cache: "no-store" });
    const data = await response.json() as PaymentReadiness;
    if (!response.ok || !data.providers) return;
    const labels: Record<string, string> = { MPESA: "M-Pesa", CARD: "Visa / Mastercard", PAYPAL: "PayPal", CRYPTO: "Crypto" };
    $("paymentRails").innerHTML = Object.entries(data.providers).map(([key, provider]) =>
      '<article class="payment-rail"><span class="payment-state">' + (provider.available ? "Available" : "Onboarding required") + '</span><strong>' + esc(labels[key] || provider.label) + '</strong><p>' + esc(provider.label) + ' payment integration.</p></article>').join("");
    if (!data.checkout_enabled) $("paymentNote").textContent = "Checkout is disabled. These are planned provider integrations, not active payment methods. No payment will be requested until merchant onboarding, verified callbacks and reconciliation are complete.";
  } catch { /* Keep explicit provider onboarding states visible. */ }
}
void loadCatalogue();
void loadPaymentReadiness();
window.setInterval(() => { if (document.visibilityState === "visible") void loadCatalogue(); }, 60_000);
