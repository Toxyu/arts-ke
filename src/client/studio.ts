import { getSupabase, apiRequest } from "./supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiEnvelope, ArtistProfile } from "../contracts/marketplace";
type DomControl = HTMLElement & { value: string; disabled: boolean; checked: boolean; files: FileList | null; max: string; reset(): void; };
const $ = (id: string): DomControl => {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing page element: " + id);
  return element as unknown as DomControl;
};
let client: SupabaseClient | null = null;
let currentUserId = "";
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
function escapeHtml(value: unknown): string { return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char); }
function status(id: string, text: string, kind = ""): void { const el = $(id); el.textContent = text; el.className = "status " + kind; }
function selectedDisciplines(): string[] { return Array.from(document.querySelectorAll<HTMLInputElement>('input[name="discipline"]:checked')).map((input) => input.value); }
async function loadSubmissions(): Promise<void> {
  if (!client || !currentUserId) return;
  const target = $("submissionList");
  const { data, error } = await client.from("artworks").select("id,title,status,created_at,submitted_at").eq("artist_user_id", currentUserId).order("created_at", { ascending: false }).limit(30);
  if (error) { target.textContent = "Your submission history is temporarily unavailable."; return; }
  if (!data?.length) { target.innerHTML = '<p class="hint">Your submitted and draft artworks will appear here.</p>'; return; }
  target.innerHTML = data.map((item: { id: string; title: string; status: string; created_at: string }) =>
    '<div class="submission-row"><div><strong>' + escapeHtml(item.title) + '</strong><small>' + new Date(item.created_at).toLocaleDateString() + '</small></div><span class="submission-status">' + escapeHtml(item.status.replaceAll("_", " ")) + "</span></div>").join("");
}
async function loadArtistProfile(): Promise<void> {
  const result = await apiRequest<ApiEnvelope<ArtistProfile | null>>("/api/v1/artist-profile");
  const profile = result.data;
  if (!profile) return;
  $("artistName").value = profile.artist_name;
  $("artistBiography").value = profile.biography || "";
  $("portfolioUrl").value = profile.portfolio_url || "";
  document.querySelectorAll<HTMLInputElement>('input[name="discipline"]').forEach((input) => { input.checked = profile.disciplines.includes(input.value); });
  $("artistVerification").textContent = "Artist verification: " + profile.verification_status + ". Verification and publishing access are controlled by ARTS KE moderation.";
}
async function init(): Promise<void> {
  try {
    client = await getSupabase();

    // Read the persisted session first. getUser() without a session returns
    // AuthSessionMissingError; that is an unauthenticated state, not a studio
    // initialization failure. getSession() also allows supabase-js to refresh
    // an expired access token using the persisted refresh token.
    const { data: { session }, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session?.access_token) {
      $("submissionList").textContent = "Sign in to view your artwork submissions.";
      location.replace("/auth.html?mode=login&next=%2Fstudio.html");
      return;
    }

    const { data: { user }, error } = await client.auth.getUser(session.access_token);
    if (error) throw error;
    if (!user) {
      $("submissionList").textContent = "Your session has expired. Sign in again to view submissions.";
      location.replace("/auth.html?mode=login&next=%2Fstudio.html");
      return;
    }
    if (!user.email_confirmed_at) {
      $("submissionList").textContent = "Confirm your email to access artwork submissions.";
      status("studioStatus", "Confirm your email before creating an artist profile or submitting artwork.", "error");
      return;
    }
    currentUserId = user.id;
    $("yearCreated").max = String(new Date().getFullYear());
    $("signedInAs").textContent = user.email || "Signed in";
    await loadArtistProfile();
    await loadSubmissions();
    status("studioStatus", "Connected to your authenticated ARTS KE artist workspace.", "ok");
  } catch (error) {
    $("submissionList").textContent = "Submissions could not be loaded. Check your connection and sign in again if your session has expired.";
    status("studioStatus", error instanceof Error ? error.message : "Artist studio is temporarily unavailable.", "error");
  }
}
$("artistProfileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("saveArtistProfile");
  const disciplines = selectedDisciplines();
  const artist_name = $("artistName").value.trim();
  const biography = $("artistBiography").value.trim();
  const portfolio_url = $("portfolioUrl").value.trim() || null;
  if (artist_name.length < 2) { status("artistProfileStatus", "Artist or studio name must contain at least 2 characters.", "error"); return; }
  if (!disciplines.length) { status("artistProfileStatus", "Choose at least one creative discipline.", "error"); return; }
  button.disabled = true; button.textContent = "Saving…";
  try {
    const result = await apiRequest<ApiEnvelope<ArtistProfile>>("/api/v1/artist-profile", { method: "PUT", body: JSON.stringify({ artist_name, biography: biography || null, disciplines, portfolio_url }) });
    $("artistVerification").textContent = "Artist verification: " + result.data.verification_status + ". Artist access remains subject to ARTS KE review.";
    status("artistProfileStatus", "Artist profile saved to the production database.", "ok");
    await loadSubmissions();
  } catch (error) { status("artistProfileStatus", error instanceof Error ? error.message : "Artist profile could not be saved.", "error"); }
  finally { button.disabled = false; button.textContent = "Save artist profile"; }
});
$("artworkForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client || !currentUserId) return;
  const button = $("submitArtwork");
  const files = Array.from($("artworkImages").files || []);
  if (!files.length || files.length > 10) { status("artworkStatus", "Choose between 1 and 10 artwork images.", "error"); return; }
  if (files.some((file) => !allowedTypes.has(file.type) || file.size > 10 * 1024 * 1024)) { status("artworkStatus", "Images must be JPEG, PNG, WebP or AVIF, each no larger than 10 MB.", "error"); return; }
  const title = $("artworkTitle").value.trim();
  const category = $("artworkCategory").value;
  if (title.length < 2 || !$("ownershipDeclaration").checked) { status("artworkStatus", "Enter an artwork title and confirm your ownership or authority to submit this work.", "error"); return; }
  button.disabled = true; button.textContent = "Uploading securely…";
  const uploadedPaths: string[] = [];
  try {
    const imagePaths: string[] = [];
    for (const file of files) {
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = currentUserId + "/" + crypto.randomUUID() + "." + extension;
      const { error } = await client.storage.from("artworks").upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
      if (error) throw error;
      imagePaths.push(path); uploadedPaths.push(path);
    }
    button.textContent = "Submitting for review…";
    const yearText = $("yearCreated").value, priceText = $("artworkPrice").value;
    const payload = {
      title, category,
      description: $("artworkDescription").value.trim() || null,
      medium: $("artworkMedium").value.trim() || null,
      dimensions: $("artworkDimensions").value.trim() || null,
      year_created: yearText ? Number(yearText) : null,
      price_kes: priceText ? Number(priceText) : null,
      currency: $("artworkCurrency").value,
      image_paths: imagePaths,
      ownership_declaration: true,
    };
    const result = await apiRequest<ApiEnvelope<{ id: string; status: string }>>("/api/v1/artwork-submission", { method: "POST", body: JSON.stringify(payload) });
    status("artworkStatus", result.data?.status === "DRAFT" ? "Artwork draft saved. Return to the studio to retry submission." : "Artwork submitted successfully. It is awaiting ARTS KE moderation and is not public yet.", "ok");
    $("artworkForm").reset();
    await loadSubmissions();
  } catch (error) {
    if (uploadedPaths.length) {
      const { error: cleanupError } = await client.storage.from("artworks").remove(uploadedPaths);
      if (cleanupError) console.error("Artwork upload cleanup failed", cleanupError.message);
    }
    status("artworkStatus", error instanceof Error ? error.message : "Artwork could not be submitted. Please try again.", "error");
  } finally { button.disabled = false; button.textContent = "Submit artwork for review"; }
});
$("signout").addEventListener("click", async () => {
  if (!client) return;
  const button = $("signout"); button.disabled = true;
  const { error } = await client.auth.signOut();
  if (error) { button.disabled = false; status("studioStatus", error.message, "error"); return; }
  location.replace("/auth.html?mode=login");
});
void init();
