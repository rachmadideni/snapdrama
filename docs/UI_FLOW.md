# SnapDrama — UI Flow Reference

Quick reference: tombol apa → ngapain.

---

## Pipeline Flow (Studio)

```
Brief Input
    ↓ [Submit / Generate Story]
/studio/generating?jobId=XXX   ← live agent trace streaming
    ↓ [Approve Arc →]
/studio/review?jobId=XXX       ← lihat arc: title, theme, hook, twist, characters, beat sheets
    ↓ [Run Critic] atau [Continue to Media]
/studio/generating?jobId=XXX   ← critic/media job berjalan
    ↓ [View Results →]
/studio/production/[projectId]/refs   ← character ref panel
```

---

## Tombol per Screen

### Generating Screen (`/studio/generating`)
| Tombol | Action |
|--------|--------|
| ⟳ Regenerate | Re-run job yang sama dari awal |
| **Approve Arc →** | Redirect ke `/studio/review?jobId=XXX` untuk review arc |
| **View Results →** | Redirect ke `/studio/production/[projectId]/refs` (setelah media job) |

### Review Screen (`/studio/review`)
| Tombol | Action |
|--------|--------|
| Run Critic | Enqueue critic job, kembali ke generating screen |
| Continue to Media | Enqueue media job dengan projectId, ke generating screen |

### Character Refs Screen (`/studio/production/[projectId]/refs`)
| Tombol | Action |
|--------|--------|
| Generate All | Enqueue portrait-gen job untuk semua karakter |
| Generate Grids | Enqueue grid-gen job (9 angle per karakter) |
| Approve (per card) | PATCH `approved=true` untuk 1 karakter |
| Approve All | Set approved=true untuk semua karakter yang sudah punya portrait |
| Start Media → | Enqueue "media" job → ke generating screen |

**Per character card (ref photo strip):**
| Tombol | Action |
|--------|--------|
| ↑ Upload | Upload foto referensi baru ke R2, set sebagai I2I ref |
| Library | Buka picker foto dari ref-library lama (`/api/ref-library`) |
| **✦ Cast** | Buka character library modal → pilih karakter → copy `portrait_url` + `reference_image_url` + `appearance_prompt` dari `characters` table ke `character_ref_pack` via `POST /api/project/[id]/character-refs/[packId]/cast-from-library` |

**Cast flow:**
```
Refs Screen → [✦ Cast] per karakter
  → Modal: tampil grid character library (portrait + nama + trope)
  → Klik karakter → API copy semua visual data ke ref pack
  → Portrait langsung tampil di card → Approve button muncul
  → Proceed to Generate Grids / Start Media
```

**Catatan Cast:**
- Jika library character punya `portrait_url` → ref pack langsung ter-approved
- `appearance_prompt` yang ter-copy jauh lebih detail dari auto-generated (dari consistency sheet)
- Library character punya reference image → I2I mode aktif otomatis saat generate grid

---

## Character Library (`/characters`)

| Tombol | Action |
|--------|--------|
| **New Character** | Navigasi ke `/characters/new` |
| **Suggest Character** | POST `/api/characters/suggest` → BytePlus LLM auto-fill semua field |
| **Create Character** | POST `/api/characters` → simpan ke DB, redirect ke list |
| *Klik card* | Navigasi ke `/characters/[id]` (detail page) |

### Detail Page (`/characters/[id]`)
| Tombol | Action |
|--------|--------|
| **Generate Portrait** | POST `/api/characters/[id]/generate-portrait` → BytePlus Seedream-4 T2I/I2I, upload ke R2, update portrait_url |
| **Edit** | Navigasi ke `/characters/[id]/edit` |
| *Klik foto* | Buka lightbox full-screen |

### Edit Page (`/characters/[id]/edit`)
| Tombol | Action |
|--------|--------|
| **Re-suggest** | POST `/api/characters/suggest` → overwrite descriptive fields saja |
| **Save Changes** | PATCH `/api/characters/[id]` → update DB + recompile appearance_prompt |

---

## Model Settings (`/studio/settings/models`)

### Tab: Model Settings
| Tombol | Action |
|--------|--------|
| **Save Changes** | PUT `/api/settings/models` → batch update model_configs di DB |

### Tab: Model Catalog
| Tombol | Action |
|--------|--------|
| **Sync from BytePlus** | POST `/api/admin/sync-models` → fetch `/api/v3/models`, upsert ke provider_models |
| **Disable / Enable** | PATCH `/api/admin/provider-models/[id]` → toggle enabled field |
| Filter chips (All / Active / Retiring / Shutdown) | Filter tabel by bp_status |
| Search input | Global filter realtime |
| Columns dropdown | Toggle column visibility |

---

## Notes
- **Approve Arc** ≠ simpan data — data sudah tersimpan saat generate. Approve = operator konfirmasi arc layak untuk lanjut.
- **appearance_prompt** di karakter di-compile otomatis dari: `{ethnicity} {gender}, {face}, {hair}, {outfit}, {palette} color tone, {expression}`
- **Generate Portrait**: disabled jika `appearance_prompt` kosong (Visual Anchor belum diisi)
- Portrait generation: ada ref image → I2I mode (image array), tidak ada → T2I mode
- Model aktif untuk portrait: `seedream-4-0-250828`
