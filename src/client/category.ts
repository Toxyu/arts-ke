import type { PublicArtwork } from "../contracts/marketplace";
const categories = [
  { name: "Painting", slug: "painting", terms: ["painting", "paintings"] },
  { name: "Sculpture", slug: "sculpture", terms: ["sculpture", "sculptures"] },
  { name: "Photography", slug: "photography", terms: ["photography", "photo", "photograph"] },
  { name: "Craft & objects", slug: "craft", terms: ["craft", "craft & objects", "objects", "crafts"] },
  { name: "Digital art", slug: "digital-art", terms: ["digital art", "digital", "generative art"] },
];
const params = new URLSearchParams(location.search);
const selected = categories.find((category) => category.slug === params.get("category")) || categories[0];
document.title = selected.name + " | ARTS KE";
const title = document.getElementById("categoryTitle");
const description = document.getElementById("categoryDescription");
const nav = document.getElementById("categoryNav");
const grid = document.getElementById("artGrid");
if (!title || !description || !nav || !grid) throw new Error("Category page is missing required elements.");
title.textContent = selected.name;
description.textContent = "Explore " + selected.name.toLowerCase() + " by verified artists. Only approved, live listings appear here.";
nav.innerHTML = categories.map((category) => '<a ' + (category.slug === selected.slug ? 'class="active" aria-current="page"' : "") + ' href="/category.html?category=' + category.slug + '">' + category.name + "</a>").join("");
function esc(value: unknown): string { return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char); }
function money(work: PublicArtwork): string {
  if (work.price_kes === null || work.price_kes === undefined) return "Price on request";
  try { return new Intl.NumberFormat("en-KE", { style: "currency", currency: work.currency || "KES", maximumFractionDigits: 0 }).format(Number(work.price_kes)); }
  catch { return (work.currency || "KES") + " " + Number(work.price_kes).toLocaleString(); }
}
function matches(work: PublicArtwork): boolean {
  const value = String(work.category || "").trim().toLowerCase();
  return selected.terms.includes(value) || selected.terms.some((term) => value.includes(term));
}
async function load(): Promise<void> {
  grid!.innerHTML = '<div class="empty">Connecting to the live catalogue…</div>';
  try {
    const response = await fetch("/api/artworks", { headers: { Accept: "application/json" }, cache: "no-store" });
    const result = await response.json() as { items?: PublicArtwork[] };
    if (!response.ok || !Array.isArray(result.items)) throw new Error("Catalogue unavailable");
    const items = result.items.filter(matches);
    if (!items.length) {
      grid!.innerHTML = '<div class="empty"><div class="eyebrow">Live catalogue</div><h2>No approved ' + esc(selected.name.toLowerCase()) + " listed yet.</h2><p>This category is connected to the ARTS KE catalogue. Works appear after artist submission and moderation.</p><a class=\"button\" href=\"/studio.html\">Open artist studio ↗</a></div>";
      return;
    }
    grid!.innerHTML = items.map((work) => {
      const titleText = esc(work.title), artist = esc(work.artist), category = esc(work.category || selected.name);
      const image = work.image_urls.length ? '<img loading="lazy" src="' + esc(work.image_urls[0]) + '" alt="' + titleText + ' by ' + artist + '">' : '<div class="image-placeholder">Image unavailable</div>';
      return '<article class="card"><div class="image">' + image + '</div><div class="info"><div class="top"><div><div class="title">' + titleText + '</div><div class="artist">By ' + artist + '</div></div><div class="price">' + esc(money(work)) + '</div></div><div class="meta"><span>' + category + '</span><a href="/enquiry.html?artwork=' + encodeURIComponent(work.id) + '">Enquire ↗</a></div></div></article>';
    }).join("");
  } catch {
    grid!.innerHTML = '<div class="empty"><h2>We could not load this collection.</h2><p>The catalogue service did not respond. Please refresh shortly.</p><a class="button" href="/">Return home</a></div>';
  }
}
void load();
