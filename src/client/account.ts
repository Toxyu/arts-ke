import { getSupabase, apiRequest } from "./supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiEnvelope, MemberProfile } from "../contracts/marketplace";
type DomControl = HTMLElement & { value: string; disabled: boolean; checked: boolean; files: FileList | null; max: string; reset(): void; };
const $ = (id: string): DomControl => {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing page element: " + id);
  return element as unknown as DomControl;
};
let client: SupabaseClient | null = null;
function safeDate(value: string | null | undefined, options: Intl.DateTimeFormatOptions): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, options).format(date);
}
function initials(name: string, email?: string): string {
  const source = (name || email || "AK").trim();
  const parts = source.includes("@") ? source.split("@")[0].split(/[._-]+/) : source.split(/\s+/);
  return parts.slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "AK";
}
function setStatus(value: string): void { $("status").textContent = value; }
function clock(): void {
  const now = new Date();
  const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(now);
  $("localTime").textContent = time;
  $("localDate").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(now);
  $("navTime").textContent = time;
  $("navDate").textContent = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(now);
  $("timezone").textContent = (Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time zone") + " · " + (Intl.DateTimeFormat().resolvedOptions().locale || "Browser locale");
}

async function loadProfileArtworkCategories(userId: string): Promise<void> {
  const target = $("profileArtworkCategories");
  try {
    const { data, error } = await client!.from("artworks")
      .select("category,status")
      .eq("artist_user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    const counts = new Map<string, number>();
    for (const item of data || []) {
      const category = String((item as { category?: string }).category || "").trim();
      if (category) counts.set(category, (counts.get(category) || 0) + 1);
    }
    if (!counts.size) {
      target.innerHTML = '<p class="hint">No artwork categories yet. Your submissions will appear here.</p>';
      return;
    }
    target.innerHTML = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([category, count]) => '<span class="profile-category"><span>' + category.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] || c)) + '</span><strong>' + count + '</strong></span>')
      .join("");
  } catch {
    target.textContent = "Your artwork categories are temporarily unavailable.";
  }
}

async function init(): Promise<void> {
  try {
    client = await getSupabase();
    const { data: { user }, error } = await client.auth.getUser();
    if (error) throw error;
    if (!user) { location.replace("/auth.html?mode=login&next=%2Faccount.html"); return; }
    const [profileResult, roleResult, artistResult] = await Promise.all([
      apiRequest<ApiEnvelope<MemberProfile>>("/api/v1/profile"),
      client.from("user_roles").select("role").eq("user_id", user.id),
      apiRequest<ApiEnvelope<{ verification_status: string } | null>>("/api/v1/artist-profile"),
    ]);
    if (roleResult.error) throw roleResult.error;
    const profile = profileResult.data;
    await loadProfileArtworkCategories(user.id);
    const roles = (roleResult.data || []).map((row: { role: string }) => row.role);
    const primaryRole = roles.includes("SUPER_ADMIN") ? "SUPER ADMIN" : roles.includes("ADMIN") ? "ADMIN" : roles.includes("ARTIST") ? "ARTIST" : roles.includes("ARTIST_REPRESENTATIVE") ? "ARTIST REPRESENTATIVE" : roles.includes("AUCTION_MANAGER") ? "AUCTION MANAGER" : "BUYER";
    const name = profile.display_name || user.user_metadata?.display_name || user.email?.split("@")[0] || "ARTS KE member";
    $("editDisplayName").value = profile.display_name || "";
    $("editPhone").value = profile.phone || "";
    $("editCountry").value = profile.country_code || "KE";
    $("displayName").textContent = name;
    $("avatar").textContent = initials(name, user.email);
    $("email").textContent = user.email || "Email unavailable";
    $("fullName").textContent = name;
    $("emailDetail").textContent = user.email || "—";
    const confirmed = !!user.email_confirmed_at;
    $("verifiedBadge").innerHTML = confirmed ? '<span class="dot"></span>Email verified' : '<span class="dot"></span>Email not verified';
    $("emailStatus").textContent = confirmed ? "Verified" : "Pending verification";
    $("emailStatus").className = "value " + (confirmed ? "verified" : "");
    $("roleBadge").textContent = primaryRole;
    $("roles").textContent = roles.length ? roles.join(" · ") : "BUYER";
    $("country").textContent = profile.country_code || "Not provided";
    $("interest").textContent = String(user.user_metadata?.onboarding_interest || "Creative community");
    $("memberSince").textContent = safeDate(profile.created_at || user.created_at, { year: "numeric", month: "short" });
    $("accountRef").textContent = user.id.slice(0, 8).toUpperCase() + " · " + user.id.slice(-4).toUpperCase();
    let started = sessionStorage.getItem("artske_session_started");
    if (!started) { started = new Date().toISOString(); sessionStorage.setItem("artske_session_started", started); }
    $("sessionStart").textContent = safeDate(started, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    const fields = [!!name, !!user.email, confirmed, !!profile.country_code, !!profile.created_at];
    const pct = Math.round(fields.filter(Boolean).length / fields.length * 100);
    $("completion").textContent = pct + "%";
    $("progressBar").style.width = pct + "%";
    $("completionHint").textContent = pct === 100 ? "Your core identity details are complete." : (fields.length - fields.filter(Boolean).length) + " detail(s) remain. Verify your email and complete missing profile details.";
    if (artistResult.data) $("nextStep").textContent = "Artist profile: " + artistResult.data.verification_status + ". Manage your portfolio and submit new works in the artist studio.";
    else if (user.user_metadata?.onboarding_interest === "Artist / creator") $("nextStep").textContent = "You registered as an artist. Create your artist profile and submit work for review in the artist studio.";
    setStatus("Profile loaded from ARTS KE services. Permissions are controlled by the database.");
  } catch (error) { setStatus(error instanceof Error ? error.message : "Unable to load your account profile."); }
}
$("profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client) return;
  const button = $("saveProfile");
  const status = $("profileStatus");
  const display_name = $("editDisplayName").value.trim();
  const phone = $("editPhone").value.trim();
  const country_code = $("editCountry").value;
  if (display_name.length < 2 || display_name.length > 100) { status.textContent = "Enter a name between 2 and 100 characters."; return; }
  if (phone && !/^\+?[0-9 ()-]{7,30}$/.test(phone)) { status.textContent = "Enter a valid phone number, including country code if possible."; return; }
  button.disabled = true; button.textContent = "Saving…"; status.textContent = "Saving your profile securely…";
  try {
    const result = await apiRequest<ApiEnvelope<MemberProfile>>("/api/v1/profile", { method: "PATCH", body: JSON.stringify({ display_name, phone: phone || null, country_code }) });
    $("displayName").textContent = result.data.display_name;
    $("fullName").textContent = result.data.display_name;
    $("avatar").textContent = initials(result.data.display_name, (await client.auth.getUser()).data.user?.email);
    $("country").textContent = result.data.country_code;
    status.textContent = "Your profile has been saved.";
    setStatus("Profile update confirmed by the ARTS KE backend.");
  } catch (error) { status.textContent = error instanceof Error ? error.message : "We could not save your profile."; }
  finally { button.disabled = false; button.textContent = "Save profile"; }
});
$("signout").addEventListener("click", async () => {
  if (!client) return;
  const button = $("signout"); button.disabled = true;
  try {
    const { error } = await client.auth.signOut();
    if (error) throw error;
    sessionStorage.removeItem("artske_session_started");
    location.replace("/auth.html?mode=login");
  } catch (error) { button.disabled = false; setStatus(error instanceof Error ? error.message : "Sign out failed. Please try again."); }
});
clock();
window.setInterval(clock, 1000);
void init();
