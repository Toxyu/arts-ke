import { getSupabase, apiRequest } from "./supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiEnvelope, PublicArtwork } from "../contracts/marketplace";
type DomControl = HTMLElement & { value: string; disabled: boolean; checked: boolean; files: FileList | null; max: string; reset(): void; };
const $ = (id: string): DomControl => {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing page element: " + id);
  return element as unknown as DomControl;
};
let client: SupabaseClient | null = null;
let artworkId = "";
async function init(): Promise<void> {
  try {
    client = await getSupabase();
    const { data: { user }, error } = await client.auth.getUser();
    if (error) throw error;
    if (!user) { location.replace("/auth.html?mode=login&next=" + encodeURIComponent(location.pathname + location.search)); return; }
    if (!user.email_confirmed_at) { $("enquiryStatus").textContent = "Confirm your email before sending an enquiry."; return; }
    $("senderEmail").textContent = user.email || "Verified account";
    artworkId = new URLSearchParams(location.search).get("artwork") || "";
    if (!/^[0-9a-f-]{36}$/i.test(artworkId)) throw new Error("The artwork reference is missing or invalid.");
    const response = await fetch("/api/artworks", { headers: { Accept: "application/json" }, cache: "no-store" });
    const catalogue = await response.json() as { items?: PublicArtwork[] };
    if (!response.ok || !Array.isArray(catalogue.items)) throw new Error("The artwork catalogue is unavailable.");
    const artwork = catalogue.items.find((item) => item.id === artworkId);
    if (!artwork) throw new Error("This artwork is no longer available for enquiry.");
    $("artworkTitle").textContent = artwork.title + " · by " + artwork.artist;
    $("enquiryTitle").value = "Artwork enquiry: " + artwork.title;
    $("enquiryStatus").textContent = "Your message will be saved to your ARTS KE account for follow-up.";
  } catch (error) { $("enquiryStatus").textContent = error instanceof Error ? error.message : "Enquiry service is unavailable."; $("sendEnquiry").disabled = true; }
}
$("enquiryForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("sendEnquiry");
  const topic = $("enquiryTitle").value.trim();
  const message = $("enquiryMessage").value.trim();
  if (!artworkId || message.length < 10) { $("enquiryStatus").textContent = "Write a message of at least 10 characters."; return; }
  button.disabled = true; button.textContent = "Sending…";
  try {
    const result = await apiRequest<ApiEnvelope<{ id: string }>>("/api/v1/enquiries", { method: "POST", body: JSON.stringify({ artwork_id: artworkId, topic, message }) });
    $("enquiryStatus").textContent = "Your enquiry has been saved successfully. Reference: " + result.data.id.slice(0, 8).toUpperCase() + ".";
    $("enquiryMessage").value = "";
  } catch (error) { $("enquiryStatus").textContent = error instanceof Error ? error.message : "Your enquiry could not be sent."; }
  finally { button.disabled = false; button.textContent = "Send enquiry"; }
});
void init();
